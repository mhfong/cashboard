-- CashBoard Gmail Pending + Checking Automation
-- Run this once in the Supabase Dashboard SQL Editor (after 20261205_shortcut_inbox.sql).
-- Adds:
--   1. external_ref / check_status / matched_tx_id columns on public.pending_transactions
--   2. public.ingest_email_checks (RLS-protected idempotency & cross-check log)
--   3. public.ingest_email_transaction(...) RPC callable via HTTPS POST from Google Apps Script

alter table public.pending_transactions
  add column if not exists external_ref text,
  add column if not exists check_status text not null default 'unmatched'
    check (check_status in ('unmatched', 'matched')),
  add column if not exists matched_tx_id uuid;

create unique index if not exists pending_transactions_owner_external_ref_uidx
  on public.pending_transactions (owner_id, external_ref)
  where external_ref is not null;

create table if not exists public.ingest_email_checks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  external_ref text not null,
  source_provider text not null default 'gmail',
  check_status text not null check (check_status in ('matched_tx', 'matched_pending', 'created_pending')),
  matched_tx_id uuid,
  matched_pending_id uuid,
  type text not null check (type in ('expense', 'income')),
  trans_date date not null,
  amount numeric(12, 2) not null check (amount > 0),
  description text not null,
  payment_method text,
  checked_at timestamptz not null default now(),
  unique (owner_id, external_ref)
);

create index if not exists ingest_email_checks_owner_checked_idx
  on public.ingest_email_checks (owner_id, checked_at desc);

create index if not exists ingest_email_checks_owner_matched_tx_idx
  on public.ingest_email_checks (owner_id, matched_tx_id)
  where matched_tx_id is not null;

alter table public.ingest_email_checks enable row level security;

revoke all on table public.ingest_email_checks from anon;
grant select on table public.ingest_email_checks to authenticated;

drop policy if exists "ingest_email_checks_select_own" on public.ingest_email_checks;
create policy "ingest_email_checks_select_own"
  on public.ingest_email_checks
  for select
  to authenticated
  using (owner_id = auth.uid());

create or replace function public.ingest_email_transaction(
  p_token text,
  p_external_ref text,
  p_amount text,
  p_merchant text default '',
  p_payment_method text default null,
  p_date text default null,
  p_category text default null,
  p_type text default 'expense',
  p_source_provider text default 'gmail',
  p_raw_text text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token_hash text;
  v_owner_id uuid;
  v_token_id uuid;
  v_external_ref text;
  v_existing_check record;
  v_existing_pending_id uuid;
  v_clean_amount text;
  v_amount numeric(12, 2);
  v_type text;
  v_date date;
  v_created_at timestamptz;
  v_desc text;
  v_desc_like text;
  v_provider text;
  v_method_input text;
  v_method_known boolean;
  v_method_raw text;
  v_method text;
  v_category text;
  v_matched_tx_id uuid;
  v_matched_pending_id uuid;
  v_pending_count integer;
  v_new_id uuid;
begin
  if coalesce(trim(p_token), '') = '' then
    raise exception 'Missing ingest token' using errcode = '42501';
  end if;

  v_token_hash := encode(digest(trim(p_token), 'sha256'), 'hex');

  select id, owner_id
    into v_token_id, v_owner_id
  from public.ingest_tokens
  where token_hash = v_token_hash
    and is_active = true
  limit 1;

  if v_owner_id is null then
    raise exception 'Invalid ingest token' using errcode = '42501';
  end if;

  update public.ingest_tokens
    set last_used_at = now()
  where id = v_token_id;

  v_external_ref := nullif(left(trim(coalesce(p_external_ref, '')), 200), '');
  if v_external_ref is null then
    raise exception 'Missing external_ref' using errcode = '22023';
  end if;

  -- Strict idempotency: skip if this email was already synced/checked
  select check_status, matched_tx_id, matched_pending_id
    into v_existing_check
  from public.ingest_email_checks
  where owner_id = v_owner_id
    and external_ref = v_external_ref
  limit 1;

  if found then
    return jsonb_build_object(
      'status', 'already_synced',
      'check_status', v_existing_check.check_status,
      'matched_tx_id', v_existing_check.matched_tx_id,
      'matched_pending_id', v_existing_check.matched_pending_id
    );
  end if;

  select id
    into v_existing_pending_id
  from public.pending_transactions
  where owner_id = v_owner_id
    and external_ref = v_external_ref
  limit 1;

  if v_existing_pending_id is not null then
    return jsonb_build_object(
      'status', 'already_synced',
      'id', v_existing_pending_id
    );
  end if;

  -- Parse & validate amount
  v_clean_amount := regexp_replace(left(coalesce(p_amount, ''), 32), '[^0-9.]', '', 'g');
  if v_clean_amount = '' or v_clean_amount !~ '^[0-9]+(\.[0-9]+)?$' then
    raise exception 'Invalid amount: %', left(coalesce(p_amount, ''), 32) using errcode = '22023';
  end if;
  v_amount := round(v_clean_amount::numeric, 2);
  if v_amount <= 0 or v_amount > 999999999.99 then
    raise exception 'Amount out of range' using errcode = '22023';
  end if;

  v_type := case when lower(trim(coalesce(p_type, ''))) = 'income' then 'income' else 'expense' end;

  if coalesce(trim(p_date), '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}' then
    begin
      v_created_at := left(trim(p_date), 40)::timestamptz;
      v_date := (v_created_at at time zone 'Asia/Hong_Kong')::date;
    exception when others then
      raise exception 'Invalid date' using errcode = '22023';
    end;
  elsif coalesce(trim(p_date), '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' then
    begin
      v_date := substring(trim(p_date) from 1 for 10)::date;
      v_created_at := now();
    exception when others then
      raise exception 'Invalid date' using errcode = '22023';
    end;
  else
    v_date := (now() at time zone 'Asia/Hong_Kong')::date;
    v_created_at := now();
  end if;

  v_desc := nullif(left(trim(regexp_replace(coalesce(p_merchant, ''), '\s+', ' ', 'g')), 200), '');
  if v_desc is null then
    v_desc := 'Gmail Payment';
  end if;
  v_desc_like := replace(replace(replace(lower(v_desc), '\', '\\'), '%', '\%'), '_', '\_');

  v_provider := coalesce(nullif(lower(left(trim(coalesce(p_source_provider, '')), 40)), ''), 'gmail');

  v_method_input := left(trim(coalesce(p_payment_method, '')), 80);
  v_method_known := v_method_input <> '';
  v_method_raw := lower(v_method_input);
  v_method := case
    when not v_method_known then 'Cash'
    when v_method_raw like '%red%' then 'HSBC Red'
    when v_method_raw like '%sc%' or v_method_raw like '%standard chartered%' or v_method_raw like '%simply%' or v_method_raw like '%cathay%' then 'SC Mastercard'
    when v_method_raw like '%mox%' then 'MOX'
    when v_method_raw like '%dbs%' or v_method_raw like '%eminent%' then 'DBS Eminent'
    when v_method_raw like '%octopus%' or v_method_raw like '%八達通%' then 'Octopus'
    when v_method_raw like '%payme%' then 'PayMe'
    when v_method_raw like '%fps%' or v_method_raw like '%轉數快%' then 'FPS'
    when v_method_raw like '%alipay%' then 'AlipayHK'
    when v_method_raw like '%cash%' then 'Cash'
    else v_method_input
  end;

  -- Checking 1: cross-check against existing confirmed ledger transactions
  -- Avoid claiming a transaction already matched to another email so identical same-day payments stay distinct.
  select t.id
    into v_matched_tx_id
  from public.transactions t
  where t.owner_id = v_owner_id
    and lower(trim(coalesce(t.type, ''))) = v_type
    and abs(t.amount - v_amount) <= 0.01
    and t.trans_date between (v_date - 2) and (v_date + 2)
    and (
      not v_method_known
      or lower(trim(coalesce(t.payment_method, ''))) = lower(v_method)
    )
    and not exists (
      select 1
      from public.ingest_email_checks c
      where c.owner_id = v_owner_id
        and c.matched_tx_id = t.id
    )
  order by
    abs(t.trans_date - v_date) asc,
    case
      when lower(trim(coalesce(t.cleaned_description, t.original_description, ''))) = lower(v_desc) then 0
      else 1
    end asc,
    t.created_at desc
  limit 1;

  if v_matched_tx_id is not null then
    insert into public.ingest_email_checks (
      owner_id,
      external_ref,
      source_provider,
      check_status,
      matched_tx_id,
      type,
      trans_date,
      amount,
      description,
      payment_method
    )
    values (
      v_owner_id,
      v_external_ref,
      v_provider,
      'matched_tx',
      v_matched_tx_id,
      v_type,
      v_date,
      v_amount,
      v_desc,
      case when v_method_known then v_method else null end
    )
    on conflict (owner_id, external_ref) do nothing;

    return jsonb_build_object(
      'status', 'matched',
      'match_target', 'transaction',
      'matched_id', v_matched_tx_id,
      'amount', v_amount,
      'trans_date', v_date,
      'payment_method', v_method
    );
  end if;

  -- Checking 2: cross-check against unmatched non-Gmail pending items (e.g. iPhone Shortcut entries)
  select p.id
    into v_matched_pending_id
  from public.pending_transactions p
  where p.owner_id = v_owner_id
    and p.status = 'pending'
    and p.source_kind <> 'gmail'
    and p.check_status <> 'matched'
    and p.type = v_type
    and abs(p.amount - v_amount) <= 0.01
    and p.trans_date between (v_date - 2) and (v_date + 2)
    and (
      not v_method_known
      or lower(trim(coalesce(p.payment_method, ''))) = lower(v_method)
    )
  order by
    abs(p.trans_date - v_date) asc,
    p.created_at desc
  limit 1;

  if v_matched_pending_id is not null then
    update public.pending_transactions
      set check_status = 'matched'
    where id = v_matched_pending_id
      and owner_id = v_owner_id;

    insert into public.ingest_email_checks (
      owner_id,
      external_ref,
      source_provider,
      check_status,
      matched_pending_id,
      type,
      trans_date,
      amount,
      description,
      payment_method
    )
    values (
      v_owner_id,
      v_external_ref,
      v_provider,
      'matched_pending',
      v_matched_pending_id,
      v_type,
      v_date,
      v_amount,
      v_desc,
      case when v_method_known then v_method else null end
    )
    on conflict (owner_id, external_ref) do nothing;

    return jsonb_build_object(
      'status', 'matched',
      'match_target', 'pending',
      'matched_id', v_matched_pending_id,
      'amount', v_amount,
      'trans_date', v_date,
      'payment_method', v_method
    );
  end if;

  -- Unmatched: auto-infer category from historical transactions and insert into Pending to Confirm
  v_category := nullif(left(trim(coalesce(p_category, '')), 80), '');
  if v_category is null then
    select t.category
      into v_category
    from public.transactions t
    where t.owner_id = v_owner_id
      and coalesce(trim(t.category), '') <> ''
      and lower(trim(coalesce(t.cleaned_description, t.original_description, ''))) = lower(v_desc)
    order by t.trans_date desc, t.created_at desc
    limit 1;
  end if;

  if v_category is null and length(v_desc) >= 3 then
    select t.category
      into v_category
    from public.transactions t
    where t.owner_id = v_owner_id
      and coalesce(trim(t.category), '') <> ''
      and (
        lower(coalesce(t.cleaned_description, '')) like '%' || v_desc_like || '%' escape '\'
        or lower(v_desc) like '%' || replace(replace(replace(lower(nullif(trim(coalesce(t.cleaned_description, '')), '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
      )
    order by t.trans_date desc, t.created_at desc
    limit 1;
  end if;

  if v_category is null then
    v_category := case
      when v_type = 'income' and lower(v_desc) like '%salary%' then 'Salary'
      when v_provider = 'payme' or v_method = 'PayMe' then 'Food'
      else 'Others'
    end;
  end if;

  select count(*)
    into v_pending_count
  from public.pending_transactions
  where owner_id = v_owner_id
    and status = 'pending';

  if v_pending_count >= 500 then
    raise exception 'Pending inbox limit reached' using errcode = '54000';
  end if;

  insert into public.pending_transactions (
    owner_id,
    source_kind,
    status,
    type,
    trans_date,
    amount,
    description,
    category,
    payment_method,
    raw_text,
    external_ref,
    check_status,
    created_at
  )
  values (
    v_owner_id,
    'gmail',
    'pending',
    v_type,
    v_date,
    v_amount,
    v_desc,
    v_category,
    v_method,
    nullif(left(trim(coalesce(p_raw_text, '')), 2000), ''),
    v_external_ref,
    'unmatched',
    v_created_at
  )
  returning id into v_new_id;

  insert into public.ingest_email_checks (
    owner_id,
    external_ref,
    source_provider,
    check_status,
    matched_pending_id,
    type,
    trans_date,
    amount,
    description,
    payment_method
  )
  values (
    v_owner_id,
    v_external_ref,
    v_provider,
    'created_pending',
    v_new_id,
    v_type,
    v_date,
    v_amount,
    v_desc,
    case when v_method_known then v_method else null end
  )
  on conflict (owner_id, external_ref) do nothing;

  return jsonb_build_object(
    'id', v_new_id,
    'status', 'created',
    'category', v_category,
    'payment_method', v_method,
    'amount', v_amount,
    'trans_date', v_date
  );
end;
$$;

revoke all on function public.ingest_email_transaction(text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.ingest_email_transaction(text, text, text, text, text, text, text, text, text, text) to anon, authenticated;
