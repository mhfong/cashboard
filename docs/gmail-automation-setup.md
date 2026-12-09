# Gmail → CashBoard Pending + Checking Automation Setup

This guide connects your Gmail (**PayMe by HSBC**, **PayPal**, **Apple App Store / IAP**, and **McDonald's App**) directly to CashBoard's **Pending to Confirm** inbox using **Google Apps Script + Supabase Free** (zero extra servers, zero cost, zero secrets in GitHub).

## What It Does
- **Pending (auto-add missed Gmail payments):** Parses PayMe incoming P2P (`income`), outgoing P2P (`expense`), approved merchant payments (`expense`), RCHKD P2P/merchant transfers (1:1 HKD), PayPal HKD receipts, Apple App Store / IAP receipts, and McDonald's App card orders, infers the category from your past transactions, and inserts them into CashBoard's **Pending to Confirm** list with a cyan **`Gmail`** badge.
- **Checking (cross-check & deduplicate):** Before inserting a new Pending item, the Supabase RPC checks your existing `transactions` and non-Gmail `pending_transactions` (such as iPhone Shortcut entries) within `±2 days` and `±HK$0.01`.
  - If already recorded in `transactions`, it logs the verification in `public.ingest_email_checks` without creating a duplicate Pending item.
  - If matched against a pending Shortcut entry, it marks that Pending item with **`✓ Checked`** instead of duplicating it.
- **Manual label import (`CashBoard/Import`, zero AI / zero false positives):** For rare or one-off HKD receipt emails (e.g. Cinema.com.hk, 01 Space, MCL, Google Play, online bookings), apply the Gmail label **`CashBoard/Import`** to the email. Within 5 minutes the script extracts the HKD total, merchant, card/method, and payment date, sends it into CashBoard's **Pending to Confirm** inbox (with full cross-checking & dedup), removes `CashBoard/Import`, and tags it `CashBoard/Synced`.
- **Auto-ignored:** PayMe wallet top-ups, bank withdrawals, UnionPay card notices, RedCoin conversions/purchases, non-`APPROVED` merchant payments, PayPal OTP/password/payment-preference emails, Apple subscription confirmations/reminders, and PayMe-paid McDonald's orders (already covered by PayMe) are ignored automatically.

---

## Step 1 — Run the Gmail SQL Migration in Supabase

> Prerequisite: [`supabase/migrations/20261205_shortcut_inbox.sql`](../supabase/migrations/20261205_shortcut_inbox.sql) must already be applied.

1. Open **Supabase Dashboard → SQL Editor → New query**.
2. Paste and run the full contents of [`supabase/migrations/20261206_gmail_inbox.sql`](../supabase/migrations/20261206_gmail_inbox.sql).
3. This creates/updates:
   - `external_ref`, `check_status`, and `matched_tx_id` columns + unique partial index on `public.pending_transactions`
   - `public.ingest_email_checks` (RLS-protected idempotency & cross-check log)
   - `public.ingest_email_transaction(...)` HTTPS RPC endpoint

---

## Step 2 — Generate a Dedicated `Gmail` Ingest Token

Run this once in **Supabase SQL Editor** (replace `<YOUR_LOGIN_EMAIL>` with your Supabase Auth email):

```sql
with new_tok as (
  select encode(extensions.gen_random_bytes(24), 'hex') as raw_token
),
ins as (
  insert into public.ingest_tokens (owner_id, label, token_hash)
  select
    u.id,
    'Gmail',
    encode(extensions.digest(new_tok.raw_token, 'sha256'), 'hex')
  from auth.users u
  cross join new_tok
  where lower(u.email) = lower('<YOUR_LOGIN_EMAIL>')
  returning id
)
select raw_token as copy_this_into_apps_script from new_tok;
```

Copy the returned hex string and keep it private (paste it **only** into Google Apps Script **Script Properties** — never commit it to Git).

To revoke the Gmail token later without affecting iPhone Shortcuts:

```sql
update public.ingest_tokens set is_active = false where label = 'Gmail';
```

---

## Step 3 — Quick Test from Terminal (`curl`)

Replace `<SUPABASE_PROJECT_URL>`, `<SUPABASE_ANON_KEY>`, and `<YOUR_GMAIL_TOKEN>`:

```bash
curl -X POST "<SUPABASE_PROJECT_URL>/rest/v1/rpc/ingest_email_transaction" \
  -H "apikey: <SUPABASE_ANON_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "p_token": "<YOUR_GMAIL_TOKEN>",
    "p_external_ref": "gmail:test-msg-001",
    "p_amount": "58.00",
    "p_merchant": "Sample Coffee Shop",
    "p_payment_method": "PayMe",
    "p_date": "2026-12-05",
    "p_type": "expense",
    "p_source_provider": "payme"
  }'
```

Expected responses:
- First call (unmatched): `{"id":"...","status":"created","category":"...","payment_method":"PayMe","amount":58,"trans_date":"2026-12-05"}`
- Repeat call with same `p_external_ref`: `{"status":"already_synced",...}`
- Call matching an existing transaction/pending row: `{"status":"matched","match_target":"transaction"|"pending","matched_id":"...",...}`

---

## Step 4 — Set Up Google Apps Script

1. Open [script.google.com](https://script.google.com) signed into your Gmail account and click **New project** (name it e.g. `CashBoard Gmail Sync`).
2. Delete the default `myFunction` code and paste the full contents of [`scripts/gmail-sync.gs`](../scripts/gmail-sync.gs).
3. Click **Project Settings** (gear icon on the left) → **Script Properties** → **Add script property** and add these 3 keys:
   - `SUPABASE_URL`: `https://<YOUR_PROJECT_REF>.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY`: `<YOUR_SUPABASE_ANON_KEY>` (your public client key only)
   - `INGEST_TOKEN`: `<YOUR_GMAIL_TOKEN>` (from Step 2)
   - Optional overrides:
     - `LOOKBACK_DAYS`: `14` (default; increase to `30` temporarily if you want a wider initial scan)
     - `GMAIL_LABEL`: `CashBoard/Synced` (default)
     - `IMPORT_LABEL`: `CashBoard/Import` (default; apply this label to any rare receipt email to import it)
     - `CARD_LAST4_MAP`: JSON map from card last-4 digits to CashBoard payment method (e.g. `{"1234":"HSBC Red","5678":"SC Mastercard"}`) so PayPal, Apple, McDonald's, and `CashBoard/Import` receipts record the underlying card instead of generic provider labels
     - `IMPORT_DEFAULT_PAYMENT_METHOD`: optional fallback payment method when a `CashBoard/Import` receipt omits card last-4 (leave empty to cross-check against any payment method and pick the card in Pending)
4. Go back to the **Editor**, run **`setupLabels`** once if you want `CashBoard/Import` to appear in Gmail immediately, then select **`testDryRun`** in the top function dropdown, click **Run**, and grant Gmail permission when prompted.
5. Check the **Execution log** to confirm your recent PayMe, PayPal, Apple, McDonald's, and any `CashBoard/Import` emails parse cleanly (dry-run does **not** write to Supabase or modify labels).
6. Once satisfied, run **`syncGmailToCashBoard`** once to perform the first live sync, then run **`installTrigger`** once to schedule automatic syncing every **5 minutes**.

---

## Importing Rare / Unseen Receipt Emails (`CashBoard/Import` + Auto-Learn)

Whenever you receive a one-off receipt from a merchant that does not have a dedicated parser (e.g. **Cinema.com.hk**, **MCL**, **01 Space**, **Google Play**, event tickets, online stores):

1. Open the email in Gmail (iPhone or Web) and apply the label **`CashBoard/Import`** (no age limit — works even for older receipts).
2. On the next 5-minute sync (or immediately if you run `syncGmailToCashBoard`), the script:
   - Delegates known senders (`PayMe`, `PayPal`, `Apple`, `McDonald's`) to their dedicated parsers first.
   - Extracts the HKD total (`總金額` / `總值` / `總額` / `Total` / `Amount Paid`), merchant name, card last-4 (`CARD_LAST4_MAP`), and payment date (never picking future movie/event dates).
   - Cross-checks against existing transactions/pending items and inserts unmatched expenses into **Pending to Confirm**.
   - Removes `CashBoard/Import` and applies `CashBoard/Synced` once processed (if an email has no HKD total or is foreign-currency-only, `CashBoard/Import` remains on the thread so you can spot it).
   - **Auto-learns the sender:** Saves that sender's email address in `CASHBOARD_LEARNED_SENDERS` (up to 100 senders) so **future receipts from the same sender auto-sync every 5 minutes without labeling**, while promo/OTP/refund/unpaid emails from the same address are still ignored automatically.
3. **Managing learned senders:** Run `listLearnedSenders` in Apps Script to inspect saved senders, or `removeLearnedSender("sender@example.com")` (or edit `CASHBOARD_LEARNED_SENDERS` in Script Properties) to stop auto-scanning a sender.

---

## Extending Later (Mox / Standard Chartered / Receipts)

[`scripts/gmail-sync.gs`](../scripts/gmail-sync.gs) uses a modular `EMAIL_PARSERS` registry (`[{ name, query, parse }]`). Adding Mox Bank, Standard Chartered, or receipt checking later only requires appending another parser entry to `EMAIL_PARSERS` — the Supabase `ingest_email_transaction` RPC and CashBoard UI already support additional providers and cross-checking out of the box.
