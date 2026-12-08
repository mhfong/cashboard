-- CashBoard iPhone Shortcuts Inbox
-- Run this once in the Supabase Dashboard SQL Editor.
-- Creates:
--   1. public.ingest_tokens        (SHA-256 hashed personal shortcut tokens, locked from client access)
--   2. public.pending_transactions (RLS-protected pending inbox synced to CashBoard)
--   3. public.ingest_shortcut_transaction(...) RPC callable via HTTPS POST from iPhone Shortcuts

create extension if not exists pgcrypto;

create table if not exists public.ingest_tokens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  label text not null default 'iPhone Shortcuts',
  token_hash text not null unique,
  is_active boolean not null default true,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.ingest_tokens enable row level security;
revoke all on table public.ingest_tokens from anon, authenticated;

create table if not exists public.pending_transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  source_kind text not null default 'shortcut',
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'dismissed')),
  type text not null default 'expense' check (type in ('expense', 'income')),
  trans_date date not null default ((now() at time zone 'Asia/Hong_Kong')::date),
  amount numeric(12, 2) not null check (amount > 0),
  description text not null,
  category text not null default 'Others',
  payment_method text not null default 'Cash',
  raw_text text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists pending_transactions_owner_status_idx
  on public.pending_transactions (owner_id, status, created_at desc);

alter table public.pending_transactions enable row level security;

revoke all on table public.pending_transactions from anon;
grant select, update, delete on table public.pending_transactions to authenticated;

drop policy if exists "pending_transactions_select_own" on public.pending_transactions;
create policy "pending_transactions_select_own"
  on public.pending_transactions
  for select
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "pending_transactions_update_own" on public.pending_transactions;
create policy "pending_transactions_update_own"
  on public.pending_transactions
  for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "pending_transactions_delete_own" on public.pending_transactions;
create policy "pending_transactions_delete_own"
  on public.pending_transactions
  for delete
  to authenticated
  using (owner_id = auth.uid());

create or replace function public.ingest_shortcut_transaction(
  p_token text,
  p_amount text,
  p_merchant text default '',
  p_payment_method text default 'Cash',
  p_date text default null,
  p_category text default null,
  p_type text default 'expense',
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
  v_clean_amount text;
  v_amount numeric(12, 2);
  v_type text;
  v_date date;
  v_desc text;
  v_desc_like text;
  v_method_input text;
  v_method_raw text;
  v_method text;
  v_category text;
  v_pending_count integer;
  v_existing_id uuid;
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

  -- Accept numeric strings with currency symbols or commas (e.g. "HK$48.50", "$1,200")
  -- Silently ignore empty or $0 amounts (e.g. MTR entry gates) so iOS Shortcuts doesn't alert.
  v_clean_amount := regexp_replace(left(coalesce(p_amount, ''), 32), '[^0-9.]', '', 'g');
  if v_clean_amount = '' then
    return jsonb_build_object('status', 'ignored_zero');
  end if;
  if v_clean_amount !~ '^[0-9]+(\.[0-9]+)?$' then
    raise exception 'Invalid amount: %', left(coalesce(p_amount, ''), 32) using errcode = '22023';
  end if;
  v_amount := round(v_clean_amount::numeric, 2);
  if v_amount = 0 then
    return jsonb_build_object('status', 'ignored_zero');
  end if;
  if v_amount < 0 or v_amount > 999999999.99 then
    raise exception 'Amount out of range' using errcode = '22023';
  end if;

  v_type := case when lower(trim(coalesce(p_type, ''))) = 'income' then 'income' else 'expense' end;

  if coalesce(trim(p_date), '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' then
    begin
      v_date := substring(trim(p_date) from 1 for 10)::date;
    exception when others then
      raise exception 'Invalid date' using errcode = '22023';
    end;
  else
    v_date := (now() at time zone 'Asia/Hong_Kong')::date;
  end if;

  v_desc := nullif(left(trim(regexp_replace(coalesce(p_merchant, ''), '\s+', ' ', 'g')), 200), '');
  if v_desc is null then
    v_desc := 'Shortcut Payment';
  end if;

  -- Map common Apple Wallet / HK card & wallet labels to CashBoard payment methods
  v_method_input := left(trim(coalesce(p_payment_method, '')), 80);
  v_method_raw := lower(v_method_input);
  v_method := case
    when v_method_raw like '%red%' then 'HSBC Red'
    when v_method_raw like '%sc%' or v_method_raw like '%standard chartered%' or v_method_raw like '%simply%' or v_method_raw like '%cathay%' then 'SC Mastercard'
    when v_method_raw like '%mox%' then 'MOX'
    when v_method_raw like '%dbs%' or v_method_raw like '%eminent%' then 'DBS Eminent'
    when v_method_raw like '%octopus%' or v_method_raw like '%八達通%' then 'Octopus'
    when v_method_raw like '%payme%' then 'PayMe'
    when v_method_raw like '%fps%' or v_method_raw like '%轉數快%' then 'FPS'
    when v_method_raw like '%alipay%' then 'AlipayHK'
    when v_method_raw like '%cash%' or v_method_raw = '' then 'Cash'
    else v_method_input
  end;

  if v_method = 'Octopus' and v_desc = '鐵路' then
    v_desc := 'MTR';
  elsif v_method = 'Octopus' and v_desc = '巴士' then
    v_desc := 'Bus';
  end if;
  v_desc_like := replace(replace(replace(lower(v_desc), '\', '\\'), '%', '\%'), '_', '\_');

  -- Category: use explicit input if provided, else infer from user's past transactions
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
      when v_method = 'Octopus' and v_desc in ('MTR', 'Bus') then 'Transport'
      when v_method = 'PayMe' then 'Food'
      else 'Others'
    end;
  end if;

  update public.ingest_tokens
    set last_used_at = now()
  where id = v_token_id;

  -- Deduplicate accidental double-triggers within 2 minutes
  select id
    into v_existing_id
  from public.pending_transactions
  where owner_id = v_owner_id
    and status = 'pending'
    and amount = v_amount
    and lower(description) = lower(v_desc)
    and lower(payment_method) = lower(v_method)
    and created_at >= now() - interval '2 minutes'
  order by created_at desc
  limit 1;

  if v_existing_id is not null then
    return jsonb_build_object('id', v_existing_id, 'status', 'duplicate');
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
    raw_text
  )
  values (
    v_owner_id,
    'shortcut',
    'pending',
    v_type,
    v_date,
    v_amount,
    v_desc,
    v_category,
    v_method,
    nullif(left(trim(coalesce(p_raw_text, '')), 2000), '')
  )
  returning id into v_new_id;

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

revoke all on function public.ingest_shortcut_transaction(text, text, text, text, text, text, text, text) from public;
grant execute on function public.ingest_shortcut_transaction(text, text, text, text, text, text, text, text) to anon, authenticated;
