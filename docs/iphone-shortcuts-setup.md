# iPhone Shortcuts → CashBoard Pending to Confirm Setup

This guide connects your iPhone Shortcuts directly to CashBoard's **Pending to Confirm** inbox using your existing **Supabase Free** project (zero extra servers, zero secrets in GitHub).

---

## Step 1 — Run the SQL Migration in Supabase

1. Open your **Supabase Dashboard → SQL Editor → New query**.
2. Paste and run the full contents of [`supabase/migrations/20261205_shortcut_inbox.sql`](../supabase/migrations/20261205_shortcut_inbox.sql).
3. This creates:
   - `public.ingest_tokens` (locked from client/anon access via RLS; stores only SHA-256 hashes of tokens)
   - `public.pending_transactions` (RLS-protected so only your signed-in account can read/update)
   - `public.ingest_shortcut_transaction(...)` HTTPS RPC endpoint

---

## Step 2 — Generate & Register Your Personal Secret Token

Run this once in **Supabase SQL Editor** (replace `<YOUR_LOGIN_EMAIL>` with your Supabase Auth email):

```sql
with new_tok as (
  select encode(extensions.gen_random_bytes(24), 'hex') as raw_token
),
ins as (
  insert into public.ingest_tokens (owner_id, label, token_hash)
  select
    u.id,
    'iPhone Shortcuts',
    encode(extensions.digest(new_tok.raw_token, 'sha256'), 'hex')
  from auth.users u
  cross join new_tok
  where lower(u.email) = lower('<YOUR_LOGIN_EMAIL>')
  returning id
)
select raw_token as copy_this_into_iphone_shortcuts from new_tok;
```

Copy the returned `copy_this_into_iphone_shortcuts` hex string and keep it private (paste it **only** inside your iPhone Shortcut — never commit it to Git).

To revoke a lost phone later, run:

```sql
update public.ingest_tokens set is_active = false where label = 'iPhone Shortcuts';
```

---

## Step 3 — Quick Test from Terminal (`curl`)

Replace the 3 placeholders (`<SUPABASE_PROJECT_URL>`, `<SUPABASE_ANON_KEY>`, `<YOUR_SHORTCUT_TOKEN>`):

```bash
curl -X POST "<SUPABASE_PROJECT_URL>/rest/v1/rpc/ingest_shortcut_transaction" \
  -H "apikey: <SUPABASE_ANON_KEY>" \
  -H "Content-Type: application/json" \
  -d '{
    "p_token": "<YOUR_SHORTCUT_TOKEN>",
    "p_amount": "HK$48.50",
    "p_merchant": "mcdonald",
    "p_payment_method": "HSBC Red"
  }'
```

Expected response:

```json
{"id":"...","status":"created","category":"Food","payment_method":"HSBC Red","amount":48.5,"trans_date":"2026-12-05"}
```

Open CashBoard → **Transactions** (or tap the refresh button on **Pending to Confirm**): `mcdonald (-HK$ 48.50)` will appear with the purple **`iPhone Shortcut`** badge ready to **✓ Confirm** or **Edit**.

---

## Step 4 — Set Up Apple Pay & iPhone Octopus (100% Automatic)

On iPhone (iOS 17.2+):

1. Open **Shortcuts** → **Automation** → **`+`** → **Transaction** (`交易`).
2. Under **Cards**, select your Apple Pay credit cards (HSBC Red, SC Mastercard, MOX, DBS Eminent) and **Octopus**.
3. Select **Run Immediately** (`立即執行`) → **Next** → **New Blank Automation**.
4. Add action **Get Contents of URL** (`取得 URL 內容`):
   - **URL**: `https://<YOUR_PROJECT_REF>.supabase.co/rest/v1/rpc/ingest_shortcut_transaction`
   - **Method**: `POST`
   - **Headers**:
     - `apikey`: `<YOUR_SUPABASE_ANON_KEY>`
     - `Content-Type`: `application/json`
   - **Request Body** (`JSON`):
     - `p_token` (Text): `<YOUR_SHORTCUT_TOKEN>`
     - `p_amount` (Text): `Shortcut Input → Amount`
     - `p_merchant` (Text): `Shortcut Input → Merchant`
     - `p_payment_method` (Text): `Shortcut Input → Card or Pass`

> The RPC automatically strips currency symbols (e.g. `HK$`), normalizes card names (`Red` → `HSBC Red`, `Mox` → `MOX`, `Octopus` → `Octopus`, etc.), auto-guesses `category` from your past transactions, and deduplicates accidental double taps within 2 minutes.

---

## Step 5 — Set Up PayMe / FPS / Bank SMS

- **Bank Card / FPS SMS** (automatic):
  1. **Shortcuts → Automation → `+` → Message** (`訊息`), filter by sender or message containing `HKD` / `HK$`, choose **Run Immediately**.
  2. Use **Match Text** regex `(?:HK\$|HKD)\s*([0-9,]+\.?[0-9]*)` to extract the amount, then call the exact same **Get Contents of URL** action with `p_payment_method` set to `FPS` / `PayMe` / the bank card name and `p_raw_text` set to the SMS text.
- **PayMe / FPS Screenshot (1-tap via Back Tap or Action Button)**:
  1. Create a Shortcut named **"Log to CashBoard"**:
     - **Take Screenshot** → **Extract Text from Image**
     - **Match Text** for `HK$` amount + recipient name (or **Ask for Input** pre-filled with extracted text)
     - **Get Contents of URL** (`POST` to `ingest_shortcut_transaction` with `p_payment_method = "PayMe"` or `"FPS"`)
  2. Bind to **Settings → Accessibility → Touch → Back Tap → Double Tap** (or Action Button).
