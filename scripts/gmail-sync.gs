/**
 * CashBoard Gmail Pending + Checking Automation (Google Apps Script)
 *
 * Scope:
 * - PayMe by HSBC (no-reply-payme@notification.hsbc.com.hk)
 *   - Ignores top-ups, bank withdrawals, UnionPay card notices, RedCoin purchases, and non-APPROVED payments.
 *   - Parses RCHKD (RedCoin P2P/merchant) amounts 1:1 as PayMe HKD.
 * - PayPal (service@paypal.com.hk / service@paypal.com / service@intl.paypal.com)
 *   - Ignores OTP/password/payment-preference emails and non-HKD-only receipts.
 *   - Maps card last-4 digits to CashBoard payment methods via optional Script Property `CARD_LAST4_MAP`.
 * - Apple App Store / IAP Receipts (no_reply@email.apple.com)
 *   - Ignores subscription confirmations/reminders and $0 receipts.
 *   - Maps billed card last-4 digits via `CARD_LAST4_MAP`.
 * - McDonald's App Mobile Orders (DoNotReply@mcdonalds.com)
 *   - Ignores PayMe-funded orders (already handled by PayMe parser) and maps card last-4 via `CARD_LAST4_MAP`.
 * - Sends valid transactions to Supabase RPC `public.ingest_email_transaction` for cross-checking and Pending insert.
 * - Stores ZERO secrets in code; configure Script Properties in Apps Script Project Settings:
 *     SUPABASE_URL              e.g. https://<your-project-ref>.supabase.co
 *     SUPABASE_PUBLISHABLE_KEY  your Supabase anon / publishable key (public client key only)
 *     INGEST_TOKEN              your personal Gmail ingest token from public.ingest_tokens
 *   Optional Script Properties:
 *     LOOKBACK_DAYS             default "14"
 *     GMAIL_LABEL               default "CashBoard/Synced"
 *     CARD_LAST4_MAP            JSON object mapping card last-4 to CashBoard method, e.g. {"1234":"HSBC Red"}
 */

var DEFAULT_LOOKBACK_DAYS = 14;
var DEFAULT_GMAIL_LABEL = "CashBoard/Synced";
var MAX_THREADS_PER_PARSER = 50;
var MAX_SYNCED_ID_CACHE = 400;
var SYNCED_IDS_PROP = "CASHBOARD_SYNCED_MSG_IDS";

var PAYME_SENDER = "no-reply-payme@notification.hsbc.com.hk";
var PAYME_IGNORE_PATTERNS = [
  /增值你的\s*payme/i,
  /轉賬至銀行戶口/,
  /銀聯卡已加入/,
  /redcoin/i,
];

var PAYPAL_SENDER_REGEX = /service@(?:intl\.)?paypal\.com(?:\.hk)?\b/i;
var PAYPAL_IGNORE_PATTERNS = [
  /認證碼|認證代碼|verification\s*code/i,
  /重設.*密碼|建立新密碼|reset\s+your\s+password/i,
  /已設定透過\s*PayPal\s*付款的方式|首選付款方式|preferred\s+payment\s+method|set\s+up\s+your\s+payment\s+method/i,
  /More\s+details\s+on\s+your\s+postage/i,
];

var APPLE_SENDER_REGEX = /no_reply@email\.apple\.com\b/i;
var APPLE_RECEIPT_SUBJECT_REGEX =
  /你的\s*Apple\s*收據|您的\s*Apple\s*收據|Your\s+(?:invoice|receipt)\s+from\s+Apple|你最近使用\s*Apple\s*ID\s*購買的項目/i;
var APPLE_IGNORE_SUBJECT_REGEX =
  /訂閱已確認|訂閱確認|訂閱項目即將到期|訂閱即將到期|訂閱項目續期|Subscription\s+Confirmation/i;

var MCDONALDS_SENDER_REGEX = /donotreply@mcdonalds\.com\b/i;

var EMAIL_PARSERS = [
  {
    name: "payme",
    query: "from:" + PAYME_SENDER,
    parse: parsePayMeEmail,
  },
  {
    name: "paypal",
    query: "(from:service@paypal.com.hk OR from:service@paypal.com OR from:service@intl.paypal.com)",
    parse: parsePayPalEmail,
  },
  {
    name: "apple",
    query: "from:no_reply@email.apple.com",
    parse: parseAppleReceiptEmail,
  },
  {
    name: "mcdonalds",
    query: "from:DoNotReply@mcdonalds.com",
    parse: parseMcDonaldsEmail,
  },
];

/**
 * Main entrypoint for the time-driven trigger (every 5 minutes).
 */
function syncGmailToCashBoard() {
  runGmailSync_(false);
}

/**
 * Dry-run helper: inspects matching recent emails and logs parsed payloads
 * without calling Supabase or modifying Gmail labels.
 */
function testDryRun() {
  runGmailSync_(true);
}

/**
 * Installs a 5-minute time-driven trigger for syncGmailToCashBoard().
 * Safe to re-run: clears older triggers for the same handler first.
 */
function installTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "syncGmailToCashBoard") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger("syncGmailToCashBoard")
    .timeBased()
    .everyMinutes(5)
    .create();
  Logger.log("Installed 5-minute trigger for syncGmailToCashBoard.");
}

function runGmailSync_(dryRun) {
  var props = PropertiesService.getScriptProperties();
  var supabaseUrl = trimTrailingSlash_(props.getProperty("SUPABASE_URL") || "");
  var apiKey = (props.getProperty("SUPABASE_PUBLISHABLE_KEY") || "").trim();
  var ingestToken = (props.getProperty("INGEST_TOKEN") || "").trim();

  if (!dryRun && (!supabaseUrl || !apiKey || !ingestToken)) {
    throw new Error(
      "Missing Script Properties. Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and INGEST_TOKEN."
    );
  }

  var lookbackDays = parsePositiveInt_(props.getProperty("LOOKBACK_DAYS"), DEFAULT_LOOKBACK_DAYS);
  var labelName = (props.getProperty("GMAIL_LABEL") || DEFAULT_GMAIL_LABEL).trim();
  var cardLast4Map = parseJsonMap_(props.getProperty("CARD_LAST4_MAP"));
  var parseOptions = { cardLast4Map: cardLast4Map };
  var label = dryRun ? null : getOrCreateLabel_(labelName);

  var syncedIds = loadSyncedIds_(props);
  var syncedSet = {};
  for (var s = 0; s < syncedIds.length; s++) {
    syncedSet[syncedIds[s]] = true;
  }

  var stats = {
    scanned: 0,
    created: 0,
    matched: 0,
    alreadySynced: 0,
    ignored: 0,
    skipped: 0,
    errors: 0,
  };

  for (var p = 0; p < EMAIL_PARSERS.length; p++) {
    var parser = EMAIL_PARSERS[p];
    var query = parser.query + " newer_than:" + lookbackDays + "d";
    var threads = GmailApp.search(query, 0, MAX_THREADS_PER_PARSER);

    for (var t = 0; t < threads.length; t++) {
      var thread = threads[t];
      var messages = thread.getMessages();
      var allHandledInThread = true;

      for (var m = 0; m < messages.length; m++) {
        var msg = messages[m];
        var msgId = msg.getId();
        if (!dryRun && syncedSet[msgId]) {
          continue;
        }

        stats.scanned++;
        var result = parser.parse(
          {
            id: msgId,
            from: msg.getFrom() || "",
            subject: msg.getSubject() || "",
            htmlBody: msg.getBody() || "",
            plainBody: msg.getPlainBody() || "",
            dateIso: formatDateHk_(msg.getDate()),
          },
          parseOptions
        );

        if (result.action === "ignore") {
          stats.ignored++;
          if (!dryRun) {
            rememberSyncedId_(syncedIds, syncedSet, msgId);
          }
          continue;
        }

        if (result.action !== "ingest") {
          stats.skipped++;
          allHandledInThread = false;
          Logger.log("[skip:" + result.reason + "] " + msg.getSubject());
          continue;
        }

        if (dryRun) {
          Logger.log("[dry-run] " + JSON.stringify(result.payload));
          continue;
        }

        try {
          var response = postEmailTransaction_(supabaseUrl, apiKey, ingestToken, result.payload);
          if (response.status === "created") {
            stats.created++;
          } else if (response.status === "matched") {
            stats.matched++;
          } else if (response.status === "already_synced") {
            stats.alreadySynced++;
          }
          rememberSyncedId_(syncedIds, syncedSet, msgId);
          Logger.log("[" + response.status + "] " + result.payload.p_merchant + " HK$" + result.payload.p_amount);
        } catch (err) {
          stats.errors++;
          allHandledInThread = false;
          Logger.log("[error] msg=" + msgId + " " + String(err));
        }
      }

      if (!dryRun && label && allHandledInThread) {
        thread.addLabel(label);
      }
    }
  }

  if (!dryRun) {
    saveSyncedIds_(props, syncedIds);
  }
  Logger.log("CashBoard Gmail sync summary: " + JSON.stringify(stats));
}

function postEmailTransaction_(supabaseUrl, apiKey, ingestToken, payload) {
  var body = {};
  for (var key in payload) {
    if (Object.prototype.hasOwnProperty.call(payload, key)) {
      body[key] = payload[key];
    }
  }
  body.p_token = ingestToken;

  var res = UrlFetchApp.fetch(supabaseUrl + "/rest/v1/rpc/ingest_email_transaction", {
    method: "post",
    contentType: "application/json",
    headers: {
      apikey: apiKey,
    },
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });

  var code = res.getResponseCode();
  var text = res.getContentText() || "";
  if (code < 200 || code >= 300) {
    throw new Error("HTTP " + code + ": " + text.slice(0, 300));
  }
  return text ? JSON.parse(text) : {};
}

/**
 * Pure PayMe email parser.
 * Input: { id, from, subject, htmlBody, plainBody, dateIso }
 * Output:
 *   { action: "ingest", payload: {...} }
 *   { action: "ignore", reason: string }
 *   { action: "skip",   reason: string }
 */
function parsePayMeEmail(msg) {
  var from = String(msg.from || "").toLowerCase();
  if (from.indexOf(PAYME_SENDER) === -1) {
    return { action: "skip", reason: "sender" };
  }

  var subject = collapseSpaces_(String(msg.subject || ""));
  var lines = msg.htmlBody
    ? htmlToLines(msg.htmlBody)
    : splitPlainLines_(String(msg.plainBody || ""));
  var joined = subject + "\n" + lines.join("\n");

  for (var i = 0; i < PAYME_IGNORE_PATTERNS.length; i++) {
    if (PAYME_IGNORE_PATTERNS[i].test(joined)) {
      return { action: "ignore", reason: "excluded_payme_event" };
    }
  }

  // If a merchant payment explicitly reports a status, require APPROVED.
  var statusValue = findLabelValue_(lines, /付款狀態/);
  if (statusValue && !/approved/i.test(statusValue)) {
    return { action: "ignore", reason: "status_not_approved" };
  }

  var amountMatch = joined.match(/([+-])\s*(?:港幣|HK\$|HKD|RCHKD)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
  if (!amountMatch) {
    return { action: "skip", reason: "missing_amount" };
  }

  var sign = amountMatch[1];
  var amount = amountMatch[2].replace(/,/g, "");
  var type = sign === "+" ? "income" : "expense";

  var merchant = extractPayMeMerchant_(subject, lines, type);
  if (!merchant) {
    return { action: "skip", reason: "missing_merchant" };
  }

  var transDate = extractPayMeDate_(lines) || String(msg.dateIso || "");
  var txRef = findLabelValue_(lines, /交易編號/);
  var rawParts = ["PayMe", subject];
  if (txRef) {
    rawParts.push("Ref: " + txRef);
  }

  return {
    action: "ingest",
    payload: {
      p_external_ref: "gmail:" + String(msg.id || ""),
      p_amount: amount,
      p_merchant: merchant,
      p_payment_method: "PayMe",
      p_date: transDate || null,
      p_type: type,
      p_source_provider: "payme",
      p_raw_text: rawParts.join(" | ").slice(0, 500),
    },
  };
}

/**
 * Pure PayPal email parser.
 * Input: { id, from, subject, htmlBody, plainBody, dateIso }, optional { cardLast4Map }
 */
function parsePayPalEmail(msg, options) {
  var from = String(msg.from || "").toLowerCase();
  if (!PAYPAL_SENDER_REGEX.test(from)) {
    return { action: "skip", reason: "sender" };
  }

  var subject = collapseSpaces_(String(msg.subject || ""));
  var lines = msg.htmlBody
    ? htmlToLines(msg.htmlBody)
    : splitPlainLines_(String(msg.plainBody || ""));
  var joined = subject + "\n" + lines.join("\n");

  for (var i = 0; i < PAYPAL_IGNORE_PATTERNS.length; i++) {
    if (PAYPAL_IGNORE_PATTERNS[i].test(joined)) {
      return { action: "ignore", reason: "excluded_paypal_event" };
    }
  }

  var isOutgoingReceipt =
    /你付款給\s+.+?\s+的收據/.test(subject) ||
    /^Your PayPal receipt$/i.test(subject) ||
    /你已支付\s+.*?\s+給\s+/.test(joined) ||
    /You paid\s+.*?\s+to\s+/i.test(joined);
  if (!isOutgoingReceipt) {
    return { action: "skip", reason: "unrecognized_paypal_format" };
  }

  var fundingLabel = extractPayPalFundingLabel_(lines);
  var amount = extractPayPalHkdAmount_(lines, joined);
  if (!amount) {
    if (hasNonHkdCurrencyAmount_(joined)) {
      return { action: "skip", reason: "non_hkd_currency" };
    }
    return { action: "skip", reason: "missing_amount" };
  }

  var merchant = extractPayPalMerchant_(subject, lines);
  if (!merchant) {
    return { action: "skip", reason: "missing_merchant" };
  }

  var transDate = extractPayPalDate_(lines, String(msg.dateIso || ""));
  var txRef =
    findLabelValue_(lines, /^交易\s*ID[:：]?$/i) ||
    findLabelValue_(lines, /^Your Transaction ID[:：]?$/i);
  var paymentMethod = resolvePayPalPaymentMethod_(fundingLabel, options && options.cardLast4Map);

  var rawParts = ["PayPal", subject];
  if (fundingLabel) {
    rawParts.push(fundingLabel);
  }
  if (txRef) {
    rawParts.push("Ref: " + txRef);
  }

  return {
    action: "ingest",
    payload: {
      p_external_ref: "gmail:" + String(msg.id || ""),
      p_amount: amount,
      p_merchant: merchant,
      p_payment_method: paymentMethod,
      p_date: transDate || null,
      p_type: "expense",
      p_source_provider: "paypal",
      p_raw_text: rawParts.join(" | ").slice(0, 500),
    },
  };
}

function extractPayPalFundingLabel_(lines) {
  for (var i = 0; i < lines.length; i++) {
    if (/的付款方式為[:：]?$/.test(lines[i]) && i + 1 < lines.length) {
      var nextLine = collapseSpaces_(lines[i + 1]);
      if (nextLine && !matchHkdAmount_(nextLine)) {
        return nextLine;
      }
    }
    var enMatch = lines[i].match(/^You paid using[:：]\s*(.+)$/i);
    if (enMatch && collapseSpaces_(enMatch[1])) {
      return collapseSpaces_(enMatch[1]);
    }
  }
  return "";
}

function resolvePayPalPaymentMethod_(fundingLabel, cardLast4Map) {
  var label = collapseSpaces_(fundingLabel || "");
  if (label && cardLast4Map) {
    var digitsMatch = label.match(/(\d{4})\b/);
    if (digitsMatch && cardLast4Map[digitsMatch[1]]) {
      return String(cardLast4Map[digitsMatch[1]]).trim();
    }
  }
  return "PayPal";
}

function extractPayPalHkdAmount_(lines, joined) {
  for (var i = 0; i < lines.length; i++) {
    if (/的付款方式為[:：]?$/.test(lines[i])) {
      for (var k = i + 1; k <= i + 2 && k < lines.length; k++) {
        var fromFunding = matchHkdAmount_(lines[k]);
        if (fromFunding) return fromFunding;
      }
    }
  }

  var totalVal =
    findLabelValue_(lines, /^總計[:：]?$/i) ||
    findLabelValue_(lines, /^Total[:：]?$/i) ||
    findLabelValue_(lines, /^付款[:：]?$/i);
  var fromTotal = matchHkdAmount_(totalVal);
  if (fromTotal) return fromTotal;

  return matchHkdAmount_(joined);
}

function matchHkdAmount_(text) {
  var s = String(text || "");
  var m =
    s.match(/(?:HK\$|HKD|港幣)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) ||
    s.match(/\$\s*([0-9,]+(?:\.[0-9]{1,2})?)\s*HKD\b/i);
  if (!m) return "";
  return m[1].replace(/,/g, "");
}

function hasNonHkdCurrencyAmount_(text) {
  var s = String(text || "");
  return (
    /\$\s*[0-9,]+(?:\.[0-9]{1,2})?\s*(?:USD|EUR|GBP|JPY|AUD|CAD|SGD|TWD|CNY|RMB)\b/i.test(s) ||
    /\b(?:USD|EUR|GBP|JPY|AUD|CAD|SGD|TWD|CNY|RMB)\s*[0-9,]+(?:\.[0-9]{1,2})?/i.test(s)
  );
}

function extractPayPalMerchant_(subject, lines) {
  var m;
  var labelMerchant =
    findLabelValue_(lines, /^商家[:：]?$/) ||
    findLabelValue_(lines, /^Payment to[:：]?$/i);
  if (labelMerchant && cleanMerchant_(labelMerchant)) {
    return cleanMerchant_(labelMerchant);
  }

  for (var i = 0; i < lines.length; i++) {
    m = lines[i].match(/你已支付\s+.+?\s+給\s+(.+)$/);
    if (m && cleanMerchant_(m[1])) return cleanMerchant_(m[1]);
    m = lines[i].match(/You paid\s+.+?\s+to\s+(.+)$/i);
    if (m && cleanMerchant_(m[1])) return cleanMerchant_(m[1]);
  }

  m = subject.match(/你付款給\s*(.+?)\s*的收據/);
  if (m && cleanMerchant_(m[1])) return cleanMerchant_(m[1]);

  return "";
}

function extractPayPalDate_(lines, fallbackDateIso) {
  var dateField =
    findLabelValue_(lines, /^交易日期[:：]?$/) ||
    findLabelValue_(lines, /^Purchase Date[:：]?$/i);
  var bodyDate = parsePayPalBodyDate_(dateField);
  if (bodyDate) {
    if (fallbackDateIso && fallbackDateIso.slice(0, 10) === bodyDate) {
      return fallbackDateIso;
    }
    return bodyDate;
  }
  return fallbackDateIso || "";
}

function parsePayPalBodyDate_(text) {
  var s = collapseSpaces_(text || "");
  if (!s) return "";

  var zh = s.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (zh) {
    return formatYmd_(parseInt(zh[1], 10), parseInt(zh[2], 10), parseInt(zh[3], 10));
  }

  var months = {
    jan: 1, january: 1,
    feb: 2, february: 2,
    mar: 3, march: 3,
    apr: 4, april: 4,
    may: 5,
    jun: 6, june: 6,
    jul: 7, july: 7,
    aug: 8, august: 8,
    sep: 9, sept: 9, september: 9,
    oct: 10, october: 10,
    nov: 11, november: 11,
    dec: 12, december: 12,
  };
  var dmy = s.match(/\b(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\b/);
  if (dmy && months[dmy[2].toLowerCase()]) {
    return formatYmd_(parseInt(dmy[3], 10), months[dmy[2].toLowerCase()], parseInt(dmy[1], 10));
  }
  var mdy = s.match(/\b([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})\b/);
  if (mdy && months[mdy[1].toLowerCase()]) {
    return formatYmd_(parseInt(mdy[3], 10), months[mdy[1].toLowerCase()], parseInt(mdy[2], 10));
  }
  return "";
}

function formatYmd_(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) {
    return "";
  }
  return (
    String(year) +
    "-" +
    (month < 10 ? "0" + month : String(month)) +
    "-" +
    (day < 10 ? "0" + day : String(day))
  );
}

var APPLE_CARD_LINE_REGEX =
  /^(?:Mastercard|MasterCard|Visa|UnionPay|AMEX|American Express)\s*[•.*-]+\s*(\d{4})(?:\s*\([^)]*\))?$/i;

/**
 * Pure Apple App Store / IAP receipt parser.
 * Input: { id, from, subject, htmlBody, plainBody, dateIso }, optional { cardLast4Map }
 */
function parseAppleReceiptEmail(msg, options) {
  var from = String(msg.from || "").toLowerCase();
  if (!APPLE_SENDER_REGEX.test(from)) {
    return { action: "skip", reason: "sender" };
  }

  var subject = collapseSpaces_(String(msg.subject || ""));
  if (APPLE_IGNORE_SUBJECT_REGEX.test(subject)) {
    return { action: "ignore", reason: "excluded_apple_event" };
  }
  if (!APPLE_RECEIPT_SUBJECT_REGEX.test(subject)) {
    return { action: "skip", reason: "unrecognized_apple_format" };
  }

  var lines = msg.htmlBody
    ? htmlToLines(msg.htmlBody)
    : splitPlainLines_(String(msg.plainBody || ""));
  var joined = subject + "\n" + lines.join("\n");

  var cardLine = extractAppleCardLine_(lines);
  var amount = extractAppleHkdAmount_(lines);
  if (!amount) {
    if (hasNonHkdCurrencyAmount_(joined)) {
      return { action: "skip", reason: "non_hkd_currency" };
    }
    return { action: "skip", reason: "missing_amount" };
  }
  if (parseFloat(amount) <= 0) {
    return { action: "ignore", reason: "zero_amount" };
  }

  var merchant = extractAppleMerchant_(lines);
  var transDate = extractAppleDate_(lines, String(msg.dateIso || ""));
  var orderId = findLabelValue_(lines, /^(?:訂單\s*ID|訂單編號|ORDER\s*ID)[:：]?$/i);
  var paymentMethod = resolveCardPaymentMethod_(
    cardLine,
    options && options.cardLast4Map,
    "App Store"
  );

  var rawParts = ["Apple", merchant];
  if (cardLine) rawParts.push(cardLine);
  if (orderId) rawParts.push("Ref: " + orderId);

  return {
    action: "ingest",
    payload: {
      p_external_ref: "gmail:" + String(msg.id || ""),
      p_amount: amount,
      p_merchant: merchant,
      p_payment_method: paymentMethod,
      p_date: transDate || null,
      p_type: "expense",
      p_source_provider: "apple",
      p_raw_text: rawParts.join(" | ").slice(0, 500),
    },
  };
}

function extractAppleCardLine_(lines) {
  for (var i = 0; i < lines.length; i++) {
    if (APPLE_CARD_LINE_REGEX.test(lines[i])) {
      return collapseSpaces_(lines[i]);
    }
  }
  return "";
}

function extractAppleHkdAmount_(lines) {
  for (var i = 0; i < lines.length - 1; i++) {
    if (APPLE_CARD_LINE_REGEX.test(lines[i])) {
      var fromCardNext = matchHkdAmount_(lines[i + 1]);
      if (fromCardNext) return fromCardNext;
    }
  }

  var totalVal = findLabelValue_(lines, /^(?:總計|TOTAL)[:：]?$/i);
  var fromTotal = matchHkdAmount_(totalVal);
  if (fromTotal) return fromTotal;

  var subTotalVal = findLabelValue_(lines, /^(?:小計|SUBTOTAL)[:：]?$/i);
  return matchHkdAmount_(subTotalVal);
}

function extractAppleMerchant_(lines) {
  // 1. 2023-2024 layout: line immediately after standalone "App Store"
  for (var k = 0; k < lines.length - 1; k++) {
    if (/^App\s*Store$/i.test(lines[k])) {
      return normalizeAppleMerchant_(lines[k + 1]);
    }
  }

  // 2. Modern 2025-2026 layout: line after Apple Account email, before Billing section
  for (var i = 0; i < lines.length; i++) {
    if (/^(?:Apple\s*帳[户號]|Apple\s*ID)[:：]?$/i.test(lines[i])) {
      for (var j = i + 1; j < lines.length; j++) {
        var line = lines[j];
        if (/^(?:帳單與付款|帳單與付款資訊|帳單付款資料|帳單寄給|BILLED TO)/i.test(line)) break;
        if (/@/.test(line) || /^[-=_]{3,}$/.test(line)) continue;
        if (/^(?:訂單|文件|日期|APPLE\s*帳|帳單付款人|Mastercard|Visa|UnionPay)/i.test(line)) continue;
        if (/^[A-Z0-9]{8,14}$/.test(line) || /^\d{10,}$/.test(line)) continue;
        if (matchHkdAmount_(line)) continue;
        return normalizeAppleMerchant_(line);
      }
    }
  }

  // 3. Legacy 2020-2022 plain-text layout: section header before "----"
  for (var m = 1; m < lines.length; m++) {
    if (/^-{5,}$/.test(lines[m]) && lines[m - 1] && !/Apple\s*(?:收據|Receipt)/i.test(lines[m - 1])) {
      return normalizeAppleMerchant_(lines[m - 1]);
    }
  }

  return "App Store";
}

function normalizeAppleMerchant_(raw) {
  var name = cleanMerchant_(raw);
  if (!name) return "App Store";
  if (/^iCloud\+?$/i.test(name)) return "iCloud";
  if (/^(?:Premium|Pro|Plus|Basic|Standard)$/i.test(name)) return "Apple · " + name;
  return name;
}

function extractAppleDate_(lines, fallbackDateIso) {
  var dateField =
    findLabelValue_(lines, /^(?:日期|INVOICE\s*DATE)[:：]?$/i) || "";
  var bodyDate = parsePayPalBodyDate_(dateField);
  if (!bodyDate) {
    for (var i = 0; i < Math.min(lines.length, 15); i++) {
      var candidate = parsePayPalBodyDate_(lines[i]);
      if (candidate) {
        bodyDate = candidate;
        break;
      }
    }
  }
  if (bodyDate) {
    if (fallbackDateIso && fallbackDateIso.slice(0, 10) === bodyDate) {
      return fallbackDateIso;
    }
    return bodyDate;
  }
  return fallbackDateIso || "";
}

/**
 * Pure McDonald's HK Mobile Order confirmation parser.
 * Input: { id, from, subject, htmlBody, plainBody, dateIso }, optional { cardLast4Map }
 */
function parseMcDonaldsEmail(msg, options) {
  var from = String(msg.from || "").toLowerCase();
  if (!MCDONALDS_SENDER_REGEX.test(from)) {
    return { action: "skip", reason: "sender" };
  }

  var subject = collapseSpaces_(String(msg.subject || ""));
  var lines = msg.htmlBody
    ? htmlToLines(msg.htmlBody)
    : splitPlainLines_(String(msg.plainBody || ""));
  var joined = subject + "\n" + lines.join("\n");

  if (!/手機訂單確認/.test(subject) && !/落單時間/.test(joined)) {
    return { action: "ignore", reason: "excluded_mcdonalds_event" };
  }

  var issuer = findLabelValue_(lines, /^發卡行[:：]?$/);
  if (/payme/i.test(issuer)) {
    return { action: "ignore", reason: "handled_by_payme" };
  }

  var amountText =
    findLabelValue_(lines, /^授權金額[:：]?$/) ||
    findLabelValue_(lines, /^總計[:：]?$/);
  var amount = matchHkdAmount_(amountText);
  if (!amount) {
    return { action: "skip", reason: "missing_amount" };
  }
  if (parseFloat(amount) <= 0) {
    return { action: "ignore", reason: "zero_amount" };
  }

  var cardMask = findLabelValue_(lines, /^戶口\/卡號碼[:：]?$/);
  var paymentMethod = resolveMcDonaldsPaymentMethod_(
    issuer,
    cardMask,
    options && options.cardLast4Map
  );
  var branch = findLabelValue_(lines, /^餐廳名稱[:：]?$/);
  var orderTime = findLabelValue_(lines, /^落單時間[:：]?$/);
  var transDate = parseShortDmyTime_(orderTime) || String(msg.dateIso || "");
  var ref = findLabelValue_(lines, /^參考編號[:：]?$/);

  var rawParts = ["McDonald's App"];
  if (branch) rawParts.push(branch);
  if (cardMask) rawParts.push(cardMask);
  else if (issuer) rawParts.push(issuer);
  if (ref) rawParts.push("Ref: " + ref);

  return {
    action: "ingest",
    payload: {
      p_external_ref: "gmail:" + String(msg.id || ""),
      p_amount: amount,
      p_merchant: "McDonald's",
      p_payment_method: paymentMethod,
      p_date: transDate || null,
      p_type: "expense",
      p_source_provider: "mcdonalds",
      p_raw_text: rawParts.join(" | ").slice(0, 500),
    },
  };
}

function resolveMcDonaldsPaymentMethod_(issuer, cardMask, cardLast4Map) {
  var fromCard = resolveCardPaymentMethod_(cardMask, cardLast4Map, "");
  if (fromCard) return fromCard;
  var rawIssuer = collapseSpaces_(issuer || "");
  if (/octopus|八達通/i.test(rawIssuer)) return "Octopus";
  if (/alipay/i.test(rawIssuer)) return "AlipayHK";
  if (/payme/i.test(rawIssuer)) return "PayMe";
  return "McDonald's App";
}

function resolveCardPaymentMethod_(label, cardLast4Map, fallback) {
  var text = collapseSpaces_(label || "");
  if (text && cardLast4Map) {
    var digitsMatch = text.match(/(\d{4})\b/);
    if (digitsMatch && cardLast4Map[digitsMatch[1]]) {
      return String(cardLast4Map[digitsMatch[1]]).trim();
    }
  }
  return fallback;
}

function parseShortDmyTime_(text) {
  var m = String(text || "").match(/(\d{2})\/(\d{2})\/(\d{2,4})\s+(\d{1,2}):(\d{2})/);
  if (!m) return "";
  var day = parseInt(m[1], 10);
  var month = parseInt(m[2], 10);
  var rawYear = parseInt(m[3], 10);
  var year = m[3].length === 2 ? 2000 + rawYear : rawYear;
  var hour = parseInt(m[4], 10);
  var minute = parseInt(m[5], 10);
  var datePart = formatYmd_(year, month, day);
  if (!datePart || hour < 0 || hour > 23 || minute < 0 || minute > 59) return "";
  return (
    datePart +
    "T" +
    (hour < 10 ? "0" + hour : String(hour)) +
    ":" +
    (minute < 10 ? "0" + minute : String(minute)) +
    ":00+08:00"
  );
}

function extractPayMeMerchant_(subject, lines, type) {
  var m;
  if (type === "income") {
    m = subject.match(/^(.+?)\s*已過數給你/);
    if (m && cleanMerchant_(m[1])) return cleanMerchant_(m[1]);
    for (var i = 1; i < lines.length; i++) {
      if (/^已過數給你/.test(lines[i])) {
        var prev = cleanMerchant_(lines[i - 1]);
        if (prev) return prev;
      }
    }
    return "";
  }

  // Outgoing merchant payment
  m = subject.match(/你已付款給(?:商店)?\s*(.+)$/);
  if (m && cleanMerchant_(m[1])) return cleanMerchant_(m[1]);
  for (var j = 0; j < lines.length - 1; j++) {
    if (/透過\s*PayMe\s*付款給商店|付款給商店/.test(lines[j])) {
      var nextMerchant = cleanMerchant_(lines[j + 1]);
      if (nextMerchant) return nextMerchant;
    }
  }

  // Outgoing P2P transfer
  m = subject.match(/你已向\s*(.+?)\s*過數/);
  if (m && cleanMerchant_(m[1])) return cleanMerchant_(m[1]);
  for (var k = 0; k < lines.length - 2; k++) {
    if (lines[k] === "你已向" && /^過數/.test(lines[k + 2])) {
      var peer = cleanMerchant_(lines[k + 1]);
      if (peer) return peer;
    }
  }

  return "";
}

function extractPayMeDate_(lines) {
  var dateField = findLabelValue_(lines, /日期及時間/);
  if (dateField) {
    var fromField = parseDmyDate_(dateField);
    if (fromField) return fromField;
  }
  for (var i = 0; i < lines.length; i++) {
    var parsed = parseDmyDate_(lines[i]);
    if (parsed) return parsed;
  }
  return "";
}

function parseDmyDate_(text) {
  var m = String(text || "").match(/(?:\b(\d{1,2}):(\d{2})\s+)?(\d{2})\/(\d{2})\/(\d{4})\b/);
  if (!m) return "";
  var hour = m[1] != null ? parseInt(m[1], 10) : -1;
  var minute = m[2] != null ? parseInt(m[2], 10) : -1;
  var day = parseInt(m[3], 10);
  var month = parseInt(m[4], 10);
  var year = parseInt(m[5], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) {
    return "";
  }
  var datePart =
    String(year) +
    "-" +
    (month < 10 ? "0" + month : String(month)) +
    "-" +
    (day < 10 ? "0" + day : String(day));
  if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
    return (
      datePart +
      "T" +
      (hour < 10 ? "0" + hour : String(hour)) +
      ":" +
      (minute < 10 ? "0" + minute : String(minute)) +
      ":00+08:00"
    );
  }
  return datePart;
}

function findLabelValue_(lines, labelRegex) {
  for (var i = 0; i < lines.length; i++) {
    if (!labelRegex.test(lines[i])) continue;
    var inline = collapseSpaces_(lines[i].replace(labelRegex, "").replace(/^[:：\s]+/, ""));
    if (inline) return inline;
    if (i + 1 < lines.length) {
      return collapseSpaces_(lines[i + 1]);
    }
  }
  return "";
}

function htmlToLines(html) {
  var stripped = String(html || "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(style|script|head)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(?:br|hr)\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|tr|li|td|th|h[1-6]|section|article|table)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return splitPlainLines_(decodeHtmlEntities_(stripped));
}

function splitPlainLines_(text) {
  var rawLines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  var out = [];
  for (var i = 0; i < rawLines.length; i++) {
    var line = collapseSpaces_(rawLines[i]);
    if (line) out.push(line);
  }
  return out;
}

function decodeHtmlEntities_(text) {
  return String(text || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, function (_, hex) {
      return String.fromCharCode(parseInt(hex, 16));
    })
    .replace(/&#(\d+);/g, function (_, dec) {
      return String.fromCharCode(parseInt(dec, 10));
    });
}

function collapseSpaces_(text) {
  return String(text || "")
    .replace(/[\u00A0\u200B-\u200D\uFEFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanMerchant_(text) {
  return collapseSpaces_(text).replace(/[。]+$/, "").trim();
}

function trimTrailingSlash_(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

function parsePositiveInt_(raw, fallback) {
  var n = parseInt(String(raw || "").trim(), 10);
  return isFinite(n) && n > 0 ? n : fallback;
}

function parseJsonMap_(raw) {
  try {
    var trimmed = String(raw || "").trim();
    if (!trimmed) return {};
    var parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (e) {
    return {};
  }
}

function formatDateHk_(dateObj) {
  if (!dateObj) return "";
  return Utilities.formatDate(dateObj, "Asia/Hong_Kong", "yyyy-MM-dd'T'HH:mm:ss'+08:00'");
}

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function loadSyncedIds_(props) {
  try {
    var raw = props.getProperty(SYNCED_IDS_PROP);
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function rememberSyncedId_(list, set, id) {
  if (set[id]) return;
  set[id] = true;
  list.push(id);
}

function saveSyncedIds_(props, list) {
  var trimmed =
    list.length > MAX_SYNCED_ID_CACHE
      ? list.slice(list.length - MAX_SYNCED_ID_CACHE)
      : list;
  props.setProperty(SYNCED_IDS_PROP, JSON.stringify(trimmed));
}
