# Gmail → CashBoard Pending + Checking Automation Setup

This guide connects your Gmail (starting with **PayMe by HSBC**) directly to CashBoard's **Pending to Confirm** inbox using **Google Apps Script + Supabase Free** (zero extra servers, zero cost, zero secrets in GitHub).

## What It Does
- **Pending (auto-add missed PayMe payments):** Parses PayMe incoming P2P (`income`), outgoing P2P (`expense`), and approved merchant payments (`expense`), infers the category from your past transactions, and inserts them into CashBoard's **Pending to Confirm** list with a cyan **`Gmail`** badge.
- **Checking (cross-check & deduplicate):** Before inserting a new Pending item, the Supabase RPC checks your existing `transactions` and non-Gmail `pending_transactions` (such as iPhone Shortcut entries) within `±2 days` and `±HK$0.01`.
  - If already recorded in `transactions`, it logs the verification in `public.ingest_email_checks` without creating a duplicate Pending item.
  - If matched against a pending Shortcut entry, it marks that Pending item with **`✓ Checked`** instead of duplicating it.
- **Auto-ignored:** PayMe wallet top-ups, bank withdrawals, UnionPay card notices, RedCoin purchases, and non-`APPROVED` merchant payments are ignored automatically.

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

## Step 4 — Real-Time Trigger via Pipedream (1–3 Seconds)

1. Sign in to [pipedream.com](https://pipedream.com) (Free tier) and click **New Workflow**.
2. **Trigger:** Search for **Email** → select **New Email** (`Email` trigger). Pipedream gives you a private `@upload.pipedream.net` forwarding address.
3. **Gmail Auto-Forward Filter:**
   - Open Gmail **Settings → See all settings → Forwarding and POP/IMAP → Add a forwarding address** and paste your Pipedream email address.
   - Pipedream will receive Gmail's confirmation email — open that trigger event in Pipedream and click the verification link inside the email body.
   - Create a Gmail **Filter** (`From: no-reply-payme@notification.hsbc.com.hk`) → **Forward it to** your Pipedream address.
4. **Action (Node.js Code Step):**
   - Click **`+`** below the trigger → **Run Node code** (`Node.js 20+`).
   - Paste the full contents of [`scripts/pipedream-payme-sync.mjs`](../scripts/pipedream-payme-sync.mjs).
5. **Environment Variables** (Pipedream **Settings → Environment Variables**, never hardcode in code):
   - `SUPABASE_URL`: `https://<YOUR_PROJECT_REF>.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY`: `<YOUR_SUPABASE_ANON_KEY>` (public client key only)
   - `INGEST_TOKEN`: `<YOUR_GMAIL_TOKEN>` (from Step 2)
6. **Deploy** the workflow. Every new PayMe email is now forwarded to Pipedream and pushed to CashBoard within 1–3 seconds.

---

## Optional — One-Time Historical Backfill (Google Apps Script)

If you also want to scan the last 14–30 days of existing PayMe emails once:
1. Open [script.google.com](https://script.google.com) → paste [`scripts/gmail-sync.gs`](../scripts/gmail-sync.gs).
2. Add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `INGEST_TOKEN` in **Project Settings → Script Properties**.
3. Run **`testDryRun`** to preview, then run **`syncGmailToCashBoard`** once (no need to install the 10-minute trigger if Pipedream is handling real-time forwarding).

---

## Extending Later (Mox / Standard Chartered / Receipts)

Both [`scripts/pipedream-payme-sync.mjs`](../scripts/pipedream-payme-sync.mjs) and [`scripts/gmail-sync.gs`](../scripts/gmail-sync.gs) send normalized payloads to the same `public.ingest_email_transaction` RPC, so adding Mox Bank, Standard Chartered, or receipt checking later only requires adding a parser + updating your Gmail forwarding filter.
