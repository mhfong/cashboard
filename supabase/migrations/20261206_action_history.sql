-- CashBoard Persistent Undo/Redo Action History
-- Run this once in the Supabase Dashboard SQL Editor.
-- Stores user undo/redo actions per account so undo/redo survives page refreshes and works across browsers.

create table if not exists public.user_action_history (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  seq bigint generated always as identity,
  label text not null,
  action_type text not null,
  payload jsonb not null,
  status text not null default 'applied' check (status in ('applied', 'undone')),
  created_at timestamptz not null default now()
);

create index if not exists user_action_history_owner_seq_idx
  on public.user_action_history (owner_id, seq desc);

alter table public.user_action_history enable row level security;

revoke all on table public.user_action_history from anon;
grant select, insert, update, delete on table public.user_action_history to authenticated;

drop policy if exists "user_action_history_select_own" on public.user_action_history;
create policy "user_action_history_select_own"
  on public.user_action_history
  for select
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "user_action_history_insert_own" on public.user_action_history;
create policy "user_action_history_insert_own"
  on public.user_action_history
  for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "user_action_history_update_own" on public.user_action_history;
create policy "user_action_history_update_own"
  on public.user_action_history
  for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "user_action_history_delete_own" on public.user_action_history;
create policy "user_action_history_delete_own"
  on public.user_action_history
  for delete
  to authenticated
  using (owner_id = auth.uid());
