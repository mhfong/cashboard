-- CashBoard Credit Card Last Paid Metadata
-- Persists last_paid_date and last_paid_amount on credit_cards so cycle
-- reconciliation reliably resets paid_this_cycle after the next statement cut
-- even when older entries age out of user_action_history, and preserves the
-- exact paid badge on the Credit Timeline across reloads.

alter table public.credit_cards
  add column if not exists last_paid_date date,
  add column if not exists last_paid_amount numeric(14, 2);
