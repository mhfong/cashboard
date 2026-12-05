/**
 * CashBoard Real-Time Gmail PayMe Sync (Pipedream Email Trigger -> Supabase RPC)
 *
 * Trigger: Pipedream "Email" (New Email) trigger + Gmail auto-forward filter for
 *          `from:no-reply-payme@notification.hsbc.com.hk`
 *
 * Configure Pipedream Environment Variables (Settings -> Environment Variables):
 *   SUPABASE_URL              e.g. https://<your-project-ref>.supabase.co
 *   SUPABASE_PUBLISHABLE_KEY  your Supabase anon / publishable key (public client key only)
 *   INGEST_TOKEN              your personal Gmail ingest token from public.ingest_tokens
 */

const PAYME_SENDER = "no-reply-payme@notification.hsbc.com.hk"
const PAYME_IGNORE_PATTERNS = [
  /增值你的\s*payme/i,
  /轉賬至銀行戶口/,
  /銀聯卡已加入/,
  /redcoin/i,
]

export function collapseSpaces(text) {
  return String(text || "")
    .replace(/[\u00A0\u200B-\u200D\uFEFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function decodeHtmlEntities(text) {
  return String(text || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
}

export function splitPlainLines(text) {
  return String(text || "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map(collapseSpaces)
    .filter(Boolean)
}

export function htmlToLines(html) {
  const stripped = String(html || "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(style|script|head)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(?:br|hr)\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|tr|li|td|th|h[1-6]|section|article|table)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
  return splitPlainLines(decodeHtmlEntities(stripped))
}

function cleanMerchant(text) {
  return collapseSpaces(text).replace(/[。]+$/, "").trim()
}

function stripForwardPrefix(subject) {
  return collapseSpaces(String(subject || "").replace(/^(?:fwd?|fw|轉寄)\s*[:：]\s*/i, ""))
}

function findLabelValue(lines, labelRegex) {
  for (let i = 0; i < lines.length; i += 1) {
    if (!labelRegex.test(lines[i])) continue
    const inline = collapseSpaces(lines[i].replace(labelRegex, "").replace(/^[:：\s]+/, ""))
    if (inline) return inline
    if (i + 1 < lines.length) return collapseSpaces(lines[i + 1])
  }
  return ""
}

function parseDmyDate(text) {
  const m = String(text || "").match(/(?:\b\d{1,2}:\d{2}\s+)?(\d{2})\/(\d{2})\/(\d{4})\b/)
  if (!m) return ""
  const day = parseInt(m[1], 10)
  const month = parseInt(m[2], 10)
  const year = parseInt(m[3], 10)
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) return ""
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function extractPayMeMerchant(subject, lines, type) {
  let m
  if (type === "income") {
    m = subject.match(/^(.+?)\s*已過數給你/)
    if (m && cleanMerchant(m[1])) return cleanMerchant(m[1])
    for (let i = 1; i < lines.length; i += 1) {
      if (/^已過數給你/.test(lines[i])) {
        const prev = cleanMerchant(lines[i - 1])
        if (prev) return prev
      }
    }
    return ""
  }

  m = subject.match(/你已付款給(?:商店)?\s*(.+)$/)
  if (m && cleanMerchant(m[1])) return cleanMerchant(m[1])
  for (let j = 0; j < lines.length - 1; j += 1) {
    if (/透過\s*PayMe\s*付款給商店|付款給商店/.test(lines[j])) {
      const nextMerchant = cleanMerchant(lines[j + 1])
      if (nextMerchant) return nextMerchant
    }
  }

  m = subject.match(/你已向\s*(.+?)\s*過數/)
  if (m && cleanMerchant(m[1])) return cleanMerchant(m[1])
  for (let k = 0; k < lines.length - 2; k += 1) {
    if (lines[k] === "你已向" && /^過數/.test(lines[k + 2])) {
      const peer = cleanMerchant(lines[k + 1])
      if (peer) return peer
    }
  }

  return ""
}

function extractPayMeDate(lines) {
  const dateField = findLabelValue(lines, /日期及時間/)
  if (dateField) {
    const parsed = parseDmyDate(dateField)
    if (parsed) return parsed
  }
  for (const line of lines) {
    const parsed = parseDmyDate(line)
    if (parsed) return parsed
  }
  return ""
}

function formatDateHk(rawDate) {
  if (!rawDate) return ""
  const dt = new Date(rawDate)
  if (Number.isNaN(dt.getTime())) return ""
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(dt)
}

function headerText(headers, key) {
  if (!headers || typeof headers !== "object") return ""
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === key.toLowerCase()) {
      return Array.isArray(v) ? String(v[0] ?? "") : String(v ?? "")
    }
  }
  return ""
}

function extractSenderText(event) {
  const from = event?.from
  if (typeof from === "string") return from
  if (from && typeof from === "object") {
    if (typeof from.text === "string") return from.text
    if (Array.isArray(from.value) && from.value[0]?.address) return String(from.value[0].address)
  }
  return headerText(event?.headers, "from")
}

function extractExternalRef(event) {
  const txLines = event?.html ? htmlToLines(event.html) : splitPlainLines(event?.text || "")
  const txRef = findLabelValue(txLines, /交易編號/)
  if (txRef) return `payme:${txRef}`
  const msgId = headerText(event?.headers, "message-id").replace(/[<>]/g, "").trim()
  if (msgId) return `gmail:${msgId}`
  if (event?.id) return `pipedream:${String(event.id).trim()}`
  return ""
}

/**
 * Parses either a direct PayMe notification email or a Gmail-forwarded PayMe email
 * from Pipedream's Email trigger (`steps.trigger.event`).
 */
export function parsePayMeEmailEvent(event) {
  const subject = stripForwardPrefix(event?.subject || "")
  const htmlLines = event?.html ? htmlToLines(event.html) : []
  const textLines = event?.text ? splitPlainLines(event.text) : []
  const lines = htmlLines.length ? htmlLines : textLines
  const sender = extractSenderText(event).toLowerCase()
  const joined = `${subject}\n${lines.join("\n")}`

  const isPayMeSource =
    sender.includes(PAYME_SENDER) ||
    joined.toLowerCase().includes(PAYME_SENDER) ||
    /payme by hsbc|透過\s*payme\s*付款|已過數給你|你已向.+過數|增值你的\s*payme|轉賬至銀行戶口/i.test(
      joined
    )

  if (!isPayMeSource) {
    return { action: "skip", reason: "not_payme" }
  }

  for (const pattern of PAYME_IGNORE_PATTERNS) {
    if (pattern.test(joined)) {
      return { action: "ignore", reason: "excluded_payme_event" }
    }
  }

  const statusValue = findLabelValue(lines, /付款狀態/)
  if (statusValue && !/approved/i.test(statusValue)) {
    return { action: "ignore", reason: "status_not_approved" }
  }

  const amountMatch = joined.match(/([+-])\s*(?:港幣|HK\$|HKD)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i)
  if (!amountMatch) {
    return { action: "skip", reason: "missing_amount" }
  }

  const sign = amountMatch[1]
  const amount = amountMatch[2].replace(/,/g, "")
  const type = sign === "+" ? "income" : "expense"
  const merchant = extractPayMeMerchant(subject, lines, type)
  if (!merchant) {
    return { action: "skip", reason: "missing_merchant" }
  }

  const transDate = extractPayMeDate(lines) || formatDateHk(event?.date)
  const txRef = findLabelValue(lines, /交易編號/)
  const rawParts = ["PayMe", subject]
  if (txRef) rawParts.push(`Ref: ${txRef}`)

  return {
    action: "ingest",
    payload: {
      p_external_ref: extractExternalRef(event),
      p_amount: amount,
      p_merchant: merchant,
      p_payment_method: "PayMe",
      p_date: transDate || null,
      p_type: type,
      p_source_provider: "payme",
      p_raw_text: rawParts.join(" | ").slice(0, 500),
    },
  }
}

/**
 * Pipedream Node.js workflow step entrypoint.
 */
export default {
  name: "CashBoard PayMe Email Sync",
  version: "0.1.0",
  async run({ steps }) {
    const supabaseUrl = String(process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "")
    const apiKey = String(process.env.SUPABASE_PUBLISHABLE_KEY || "").trim()
    const ingestToken = String(process.env.INGEST_TOKEN || "").trim()

    if (!supabaseUrl || !apiKey || !ingestToken) {
      throw new Error(
        "Missing environment variables: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, INGEST_TOKEN"
      )
    }

    const parsed = parsePayMeEmailEvent(steps?.trigger?.event || {})
    if (parsed.action !== "ingest") {
      return parsed
    }

    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/ingest_email_transaction`, {
      method: "POST",
      headers: {
        apikey: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...parsed.payload,
        p_token: ingestToken,
      }),
    })

    const text = await res.text()
    if (!res.ok) {
      throw new Error(`Supabase RPC HTTP ${res.status}: ${text.slice(0, 300)}`)
    }

    return {
      action: "ingested",
      payload: parsed.payload,
      supabase: text ? JSON.parse(text) : {},
    }
  },
}
