-- CashBoard Credit Card Display Order
-- Persists user-defined sort_order on public.credit_cards so interchanged
-- card positions sync across reloads and devices (Billing, Timeline, Calendar).

alter table public.credit_cards
  add column if not exists sort_order integer;
