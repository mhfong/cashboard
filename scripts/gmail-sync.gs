/**
 * CashBoard Gmail Pending + Checking Automation (Google Apps Script)
 *
 * Scope: PayMe by HSBC (no-reply-payme@notification.hsbc.com.hk)
 * - Ignores top-ups, bank withdrawals, UnionPay card notices, RedCoin purchases, and non-APPROVED payments.
 * - Sends valid transactions to Supabase RPC `public.ingest_email_transaction` for cross-checking and Pending insert.
 * - Stores ZERO secrets in code; configure Script Properties in Apps Script Project Settings:
 *     SUPABASE_URL              e.g. https://<your-project-ref>.supabase.co
 *     SUPABASE_PUBLISHABLE_KEY  your Supabase anon / publishable key (public client key only)
 *     INGEST_TOKEN              your personal Gmail ingest token from public.ingest_tokens
 *   Optional Script Properties:
 *     LOOKBACK_DAYS             default "14"
 *     GMAIL_LABEL               default "CashBoard/Synced"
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

var EMAIL_PARSERS = [
  {
    name: "payme",
    query: "from:" + PAYME_SENDER,
    parse: parsePayMeEmail,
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
        var result = parser.parse({
          id: msgId,
          from: msg.getFrom() || "",
          subject: msg.getSubject() || "",
          htmlBody: msg.getBody() || "",
          plainBody: msg.getPlainBody() || "",
          dateIso: formatDateHk_(msg.getDate()),
        });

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

  var amountMatch = joined.match(/([+-])\s*(?:港幣|HK\$|HKD)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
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
