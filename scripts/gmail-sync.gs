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
 * - Mox Bank FPS Transfers (@mox.com)
 *   - Parses HKD FPS transfer confirmations (`轉數成功`) and ignores non-transfer alerts/marketing/statements.
 *   - Optionally treats transfers matching `MOX_SELF_RECIPIENTS` (comma-separated name/account fragments) as `income` (`Mox FPS Transfer`).
 * - Manual Label Import + Auto-Learn Senders (`CashBoard/Import`, zero AI)
 *   - Apply the `CashBoard/Import` label once to any rare/unseen HKD receipt email (e.g. Cinema.com.hk, 01 Space, MCL, Google Play, online bookings).
 *   - Uses dedicated parsers first for known senders, otherwise extracts HKD total, merchant, card/method, and payment date via generic rules.
 *   - After syncing, removes `CashBoard/Import`, applies `CashBoard/Synced`, and automatically remembers that sender in `CASHBOARD_LEARNED_SENDERS` so future receipts from the same sender auto-sync without manual labeling.
 * - Sends valid transactions to Supabase RPC `public.ingest_email_transaction` for cross-checking and Pending insert.
 * - Stores ZERO secrets in code; configure Script Properties in Apps Script Project Settings:
 *     SUPABASE_URL                  e.g. https://<your-project-ref>.supabase.co
 *     SUPABASE_PUBLISHABLE_KEY      your Supabase anon / publishable key (public client key only)
 *     INGEST_TOKEN                  your personal Gmail ingest token from public.ingest_tokens
 *   Optional Script Properties:
 *     LOOKBACK_DAYS                 default "14"
 *     GMAIL_LABEL                   default "CashBoard/Synced"
 *     IMPORT_LABEL                  default "CashBoard/Import"
 *     CARD_LAST4_MAP                JSON object mapping card last-4 to CashBoard method, e.g. {"1234":"HSBC Red"}
 *     MOX_SELF_RECIPIENTS           optional comma-separated substrings matching your own name/account for self-transfers (classified as FPS income)
 *     IMPORT_DEFAULT_PAYMENT_METHOD optional fallback payment method for CashBoard/Import receipts without card last-4 (leave empty to cross-check any method)
 */

var DEFAULT_LOOKBACK_DAYS = 14;
var DEFAULT_GMAIL_LABEL = "CashBoard/Synced";
var DEFAULT_IMPORT_LABEL = "CashBoard/Import";
var MAX_THREADS_PER_PARSER = 50;
var MAX_IMPORT_THREADS = 25;
var MAX_LEARNED_THREADS = 30;
var MAX_LEARNED_SENDERS = 100;
var LEARNED_QUERY_BATCH_SIZE = 15;
var MAX_SYNCED_ID_CACHE = 400;
var SYNCED_IDS_PROP = "CASHBOARD_SYNCED_MSG_IDS";
var LEARNED_SENDERS_PROP = "CASHBOARD_LEARNED_SENDERS";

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

var MOX_SENDER_REGEX = /@(?:[a-z0-9-]+\.)*mox\.com(?:>|\s|$)/i;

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
  {
    name: "mox",
    query: "from:mox.com",
    parse: parseMoxEmail,
  },
];

/**
 * Main entrypoint for the time-driven trigger (every 5 minutes).
 */
function syncGmailToCashBoard() {
  runGmailSync_(false);
}

/**
 * Dry-run helper: inspects matching recent emails and CashBoard/Import threads
 * and logs parsed payloads without calling Supabase or modifying Gmail labels.
 */
function testDryRun() {
  runGmailSync_(true);
}

/**
 * Creates the CashBoard/Synced and CashBoard/Import Gmail labels immediately
 * so CashBoard/Import is visible in Gmail before the first live sync.
 */
function setupLabels() {
  var props = PropertiesService.getScriptProperties();
  var syncedName = (props.getProperty("GMAIL_LABEL") || DEFAULT_GMAIL_LABEL).trim();
  var importName = (props.getProperty("IMPORT_LABEL") || DEFAULT_IMPORT_LABEL).trim();
  if (syncedName) getOrCreateLabel_(syncedName);
  if (importName) getOrCreateLabel_(importName);
  Logger.log("Ensured Gmail labels: " + syncedName + ", " + importName);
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
  setupLabels();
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
  var importLabelName = (props.getProperty("IMPORT_LABEL") || DEFAULT_IMPORT_LABEL).trim();
  var cardLast4Map = parseJsonMap_(props.getProperty("CARD_LAST4_MAP"));
  var moxSelfRecipients = parseCsvList_(props.getProperty("MOX_SELF_RECIPIENTS"));
  var importDefaultPaymentMethod = (props.getProperty("IMPORT_DEFAULT_PAYMENT_METHOD") || "").trim();
  var parseOptions = {
    cardLast4Map: cardLast4Map,
    moxSelfRecipients: moxSelfRecipients,
  };
  var importOptions = {
    cardLast4Map: cardLast4Map,
    moxSelfRecipients: moxSelfRecipients,
    defaultPaymentMethod: importDefaultPaymentMethod,
  };
  var label = dryRun || !labelName ? null : getOrCreateLabel_(labelName);
  var importLabel = dryRun || !importLabelName ? null : getOrCreateLabel_(importLabelName);

  var syncedIds = loadSyncedIds_(props);
  var syncedSet = {};
  for (var s = 0; s < syncedIds.length; s++) {
    syncedSet[syncedIds[s]] = true;
  }

  var learnedSenders = loadIdCache_(props, LEARNED_SENDERS_PROP);
  var learnedSet = buildIdSet_(learnedSenders);

  var stats = {
    scanned: 0,
    created: 0,
    matched: 0,
    alreadySynced: 0,
    ignored: 0,
    skipped: 0,
    errors: 0,
    manualImported: 0,
    learnedCount: learnedSenders.length,
    learnedAdded: 0,
    learnedAutoSynced: 0,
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

  if (importLabelName) {
    runManualImportSync_({
      dryRun: dryRun,
      supabaseUrl: supabaseUrl,
      apiKey: apiKey,
      ingestToken: ingestToken,
      label: label,
      importLabelName: importLabelName,
      importLabel: importLabel,
      importOptions: importOptions,
      syncedIds: syncedIds,
      syncedSet: syncedSet,
      learnedSenders: learnedSenders,
      learnedSet: learnedSet,
      stats: stats,
    });
  }

  if (learnedSenders.length > 0) {
    runLearnedSendersSync_({
      dryRun: dryRun,
      lookbackDays: lookbackDays,
      supabaseUrl: supabaseUrl,
      apiKey: apiKey,
      ingestToken: ingestToken,
      label: label,
      importOptions: importOptions,
      syncedIds: syncedIds,
      syncedSet: syncedSet,
      learnedSenders: learnedSenders,
      stats: stats,
    });
  }

  if (!dryRun) {
    saveSyncedIds_(props, syncedIds);
    if (stats.learnedAdded > 0) {
      saveLearnedSenders_(props, learnedSenders);
    }
  }
  stats.learnedCount = learnedSenders.length;
  Logger.log("CashBoard Gmail sync summary: " + JSON.stringify(stats));
}

function runManualImportSync_(ctx) {
  var query = 'label:"' + String(ctx.importLabelName || "").replace(/"/g, "") + '"';
  var threads = GmailApp.search(query, 0, MAX_IMPORT_THREADS);

  for (var t = 0; t < threads.length; t++) {
    var thread = threads[t];
    var messages = thread.getMessages();
    var allHandledInThread = true;

    for (var m = 0; m < messages.length; m++) {
      var msg = messages[m];
      var msgId = msg.getId();
      if (!ctx.dryRun && ctx.syncedSet[msgId]) {
        continue;
      }

      ctx.stats.scanned++;
      var fromRaw = msg.getFrom() || "";
      var result = parseManualImportEmail(
        {
          id: msgId,
          from: fromRaw,
          subject: msg.getSubject() || "",
          htmlBody: msg.getBody() || "",
          plainBody: msg.getPlainBody() || "",
          dateIso: formatDateHk_(msg.getDate()),
        },
        ctx.importOptions
      );

      if (result.action === "ignore") {
        ctx.stats.ignored++;
        if (!ctx.dryRun) {
          rememberSyncedId_(ctx.syncedIds, ctx.syncedSet, msgId);
        }
        continue;
      }

      if (result.action !== "ingest") {
        ctx.stats.skipped++;
        allHandledInThread = false;
        Logger.log("[import-skip:" + result.reason + "] " + msg.getSubject());
        continue;
      }

      if (ctx.dryRun) {
        Logger.log("[dry-run:import] " + JSON.stringify(result.payload));
        continue;
      }

      try {
        var response = postEmailTransaction_(
          ctx.supabaseUrl,
          ctx.apiKey,
          ctx.ingestToken,
          result.payload
        );
        if (response.status === "created") {
          ctx.stats.created++;
          ctx.stats.manualImported++;
        } else if (response.status === "matched") {
          ctx.stats.matched++;
          ctx.stats.manualImported++;
        } else if (response.status === "already_synced") {
          ctx.stats.alreadySynced++;
        }
        rememberSyncedId_(ctx.syncedIds, ctx.syncedSet, msgId);
        if (rememberLearnedSender_(ctx.learnedSenders, ctx.learnedSet, fromRaw)) {
          ctx.stats.learnedAdded++;
          Logger.log("[learned-sender] " + extractSenderEmail_(fromRaw));
        }
        Logger.log(
          "[import:" + response.status + "] " + result.payload.p_merchant + " HK$" + result.payload.p_amount
        );
      } catch (err) {
        ctx.stats.errors++;
        allHandledInThread = false;
        Logger.log("[import-error] msg=" + msgId + " " + String(err));
      }
    }

    if (!ctx.dryRun && allHandledInThread) {
      if (ctx.label) {
        thread.addLabel(ctx.label);
      }
      if (ctx.importLabel) {
        thread.removeLabel(ctx.importLabel);
      }
    }
  }
}

function runLearnedSendersSync_(ctx) {
  var batches = buildLearnedSenderQueries_(ctx.learnedSenders, ctx.lookbackDays, LEARNED_QUERY_BATCH_SIZE);
  for (var b = 0; b < batches.length; b++) {
    var threads = GmailApp.search(batches[b], 0, MAX_LEARNED_THREADS);

    for (var t = 0; t < threads.length; t++) {
      var thread = threads[t];
      var messages = thread.getMessages();
      var allHandledInThread = true;

      for (var m = 0; m < messages.length; m++) {
        var msg = messages[m];
        var msgId = msg.getId();
        if (!ctx.dryRun && ctx.syncedSet[msgId]) {
          continue;
        }

        ctx.stats.scanned++;
        var result = parseLearnedSenderEmail(
          {
            id: msgId,
            from: msg.getFrom() || "",
            subject: msg.getSubject() || "",
            htmlBody: msg.getBody() || "",
            plainBody: msg.getPlainBody() || "",
            dateIso: formatDateHk_(msg.getDate()),
          },
          ctx.importOptions
        );

        if (result.action === "ignore") {
          ctx.stats.ignored++;
          if (!ctx.dryRun) {
            rememberSyncedId_(ctx.syncedIds, ctx.syncedSet, msgId);
          }
          continue;
        }

        if (result.action !== "ingest") {
          ctx.stats.skipped++;
          allHandledInThread = false;
          Logger.log("[learned-skip:" + result.reason + "] " + msg.getSubject());
          continue;
        }

        if (ctx.dryRun) {
          Logger.log("[dry-run:learned] " + JSON.stringify(result.payload));
          continue;
        }

        try {
          var response = postEmailTransaction_(
            ctx.supabaseUrl,
            ctx.apiKey,
            ctx.ingestToken,
            result.payload
          );
          if (response.status === "created") {
            ctx.stats.created++;
            ctx.stats.learnedAutoSynced++;
          } else if (response.status === "matched") {
            ctx.stats.matched++;
            ctx.stats.learnedAutoSynced++;
          } else if (response.status === "already_synced") {
            ctx.stats.alreadySynced++;
          }
          rememberSyncedId_(ctx.syncedIds, ctx.syncedSet, msgId);
          Logger.log(
            "[learned:" + response.status + "] " + result.payload.p_merchant + " HK$" + result.payload.p_amount
          );
        } catch (err) {
          ctx.stats.errors++;
          allHandledInThread = false;
          Logger.log("[learned-error] msg=" + msgId + " " + String(err));
        }
      }

      if (!ctx.dryRun && ctx.label && allHandledInThread) {
        thread.addLabel(ctx.label);
      }
    }
  }
}

/**
 * Logs all auto-learned receipt senders stored in CASHBOARD_LEARNED_SENDERS.
 */
function listLearnedSenders() {
  var props = PropertiesService.getScriptProperties();
  var list = loadIdCache_(props, LEARNED_SENDERS_PROP);
  Logger.log("Learned senders (" + list.length + "): " + JSON.stringify(list));
  return list;
}

/**
 * Removes a sender email from CASHBOARD_LEARNED_SENDERS so it stops auto-syncing.
 */
function removeLearnedSender(emailToRemove) {
  var target = extractSenderEmail_(emailToRemove);
  var props = PropertiesService.getScriptProperties();
  var list = loadIdCache_(props, LEARNED_SENDERS_PROP);
  var next = [];
  for (var i = 0; i < list.length; i++) {
    if (list[i] !== target) next.push(list[i]);
  }
  saveLearnedSenders_(props, next);
  Logger.log("Updated learned senders (" + next.length + "): " + JSON.stringify(next));
  return next;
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

/**
 * Pure Mox Bank FPS transfer email parser.
 * Input: { id, from, subject, htmlBody, plainBody, dateIso }, optional { moxSelfRecipients }
 */
function parseMoxEmail(msg, options) {
  var from = String(msg.from || "").toLowerCase();
  if (!MOX_SENDER_REGEX.test(from)) {
    return { action: "skip", reason: "sender" };
  }

  var subject = collapseSpaces_(String(msg.subject || ""));
  var lines = msg.htmlBody
    ? htmlToLines(msg.htmlBody)
    : splitPlainLines_(String(msg.plainBody || ""));
  var joined = subject + "\n" + lines.join("\n");

  var isTransfer =
    /轉數成功|「轉數快」參考號碼|FPS\s+reference/i.test(joined) ||
    /向.+?付款\s*(?:HK\$|HKD)/i.test(joined) ||
    /收到(?:\s*來自)?.+?(?:HK\$|HKD)/i.test(joined);
  if (!isTransfer) {
    return { action: "ignore", reason: "excluded_mox_event" };
  }

  var outgoingMatch = joined.match(
    /向\s*(.+?)(?:\s*[\(（]([^\)）]*)[\)）])?\s*付款\s*(?:HK\$|HKD)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i
  );
  var incomingMatch = outgoingMatch
    ? null
    : joined.match(
        /收到(?:\s*來自)?\s*(.+?)(?:\s*[\(（]([^\)）]*)[\)）])?\s*(?:轉賬|轉帳|過數|付款|的)?\s*(?:HK\$|HKD)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i
      );
  var match = outgoingMatch || incomingMatch;
  if (!match) {
    if (/付款\s*(?:USD|EUR|GBP|JPY|TWD|CNY|RMB|AUD|CAD|SGD)/i.test(joined)) {
      return { action: "skip", reason: "non_hkd_currency" };
    }
    return { action: "skip", reason: "missing_amount" };
  }

  var recipient = cleanMerchant_(match[1]);
  var acctMask = collapseSpaces_(match[2] || "");
  var amount = match[3].replace(/,/g, "");
  if (parseFloat(amount) <= 0) {
    return { action: "ignore", reason: "zero_amount" };
  }
  if (!recipient) {
    return { action: "skip", reason: "missing_merchant" };
  }

  var selfRecipients = (options && options.moxSelfRecipients) || [];
  var isSelf = Boolean(outgoingMatch && isMoxSelfRecipient_(recipient, acctMask, selfRecipients));
  var type = incomingMatch || isSelf ? "income" : "expense";
  var merchant = isSelf ? "Mox FPS Transfer" : recipient;
  var transDate = parseMoxDateTime_(joined) || String(msg.dateIso || "");
  var refMatch = joined.match(/(?:「轉數快」參考號碼|參考號碼|FPS\s+Ref(?:erence)?)[:：\s]*([A-Z0-9-]+)/i);

  var rawParts = ["Mox", subject || "轉數成功"];
  rawParts.push(acctMask ? recipient + " (" + acctMask + ")" : recipient);
  if (refMatch && refMatch[1]) {
    rawParts.push("Ref: " + refMatch[1]);
  }

  return {
    action: "ingest",
    payload: {
      p_external_ref: "gmail:" + String(msg.id || ""),
      p_amount: amount,
      p_merchant: merchant,
      p_payment_method: "FPS",
      p_date: transDate || null,
      p_type: type,
      p_source_provider: "mox",
      p_raw_text: rawParts.join(" | ").slice(0, 500),
    },
  };
}

function parseMoxDateTime_(text) {
  var m = String(text || "").match(
    /(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:HKT)?/i
  );
  if (!m) return "";
  var months = {
    jan: 1,
    feb: 2,
    mar: 3,
    apr: 4,
    may: 5,
    jun: 6,
    jul: 7,
    aug: 8,
    sep: 9,
    oct: 10,
    nov: 11,
    dec: 12,
  };
  var day = parseInt(m[1], 10);
  var month = months[m[2].toLowerCase().slice(0, 3)];
  var year = parseInt(m[3], 10);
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

function isMoxSelfRecipient_(recipient, acctMask, selfList) {
  if (!selfList || !selfList.length) return false;
  var hay = (String(recipient || "") + " " + String(acctMask || "")).toLowerCase();
  for (var i = 0; i < selfList.length; i++) {
    var token = String(selfList[i] || "").trim().toLowerCase();
    if (token && hay.indexOf(token) !== -1) return true;
  }
  return false;
}

function parseCsvList_(raw) {
  var text = String(raw || "").trim();
  if (!text) return [];
  var parts = text.split(",");
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var item = parts[i].trim();
    if (item) out.push(item);
  }
  return out;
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

var IMPORT_TOTAL_LABEL_REGEX =
  /^(?:已扣除信用卡金額|已扣款金額|實際付款金額|實際付款|實付金額|實付總額|實付|付款總額|支付總額|付款金額|交易金額|訂單總額|訂單總計|總金額|總額|總計|總值|合計金額|合計|應付總額|應付金額|Grand\s+Total|Order\s+Total|Total\s+Paid|Amount\s+Paid|Total\s+Charged|Charged\s+Amount|Total\s+Amount|Payment\s+Amount|Total\s+Due|Total)(?:\s*\((?:HKD|HK\$)\))?(?:\s*[:：]|\s+|(?=[$0-9]|HK\$|HKD)|$)/i;
var IMPORT_AMOUNT_LABEL_REGEX =
  /^(?:金額|費用|票價|收費|Amount|Price|Charged|Paid)(?:\s*\((?:HKD|HK\$)\))?(?:\s*[:：]|\s+|(?=[$0-9]|HK\$|HKD)|$)/i;
var IMPORT_SUBTOTAL_OR_FEE_REGEX =
  /^(?:小計|sub\s*-?\s*total|tax|稅|手續費|服務費|行政費|運費|discount|折扣|優惠|回贈|cashback|handling\s*fee|service\s*fee)/i;
var IMPORT_PAYMENT_LABEL_REGEX =
  /^(?:付款方式|支付方式|付款方法|付款|信用卡|戶口\/卡號碼|Payment\s+method|Paid\s+(?:with|by|using)|Billed\s+to|Card)(?:\s*[:：]|\s+|$)/i;
var IMPORT_ORDER_DATE_LABEL_REGEX =
  /^(?:下單時間|下單日期|交易日期|交易時間|付款日期|付款時間|訂購日期|訂單日期|落單時間|Order\s+date|Payment\s+date|Transaction\s+date|Purchase\s+date|Invoice\s+date)(?:\s*[:：]|\s+|$)/i;
var IMPORT_REF_LABEL_REGEX =
  /^(?:交易編號|訂單編號|訂票號碼|參考編號|交易\s*ID|訂單\s*ID|Order\s*(?:number|ID|#)|Transaction\s*ID|Booking\s*(?:ID|Reference)|Reference(?:\s*No\.?)?)(?:\s*[:：]|\s+|$)/i;
var IMPORT_EXPLICIT_FOREIGN_CURRENCY_REGEX =
  /(?:US\$|NT\$|S\$|A\$|C\$|NZ\$|JP¥|€|£|₩|฿)\s*[0-9,]+(?:\.[0-9]{1,2})?|\b(?:USD|EUR|GBP|JPY|CNY|RMB|TWD|SGD|AUD|CAD|NZD|KRW|THB|MYR|MOP)\s*\$?\s*[0-9,]+(?:\.[0-9]{1,2})?|[0-9,]+(?:\.[0-9]{1,2})?\s*(?:USD|EUR|GBP|JPY|CNY|RMB|TWD|SGD|AUD|CAD|NZD|KRW|THB|MYR|MOP)\b/i;
var IMPORT_FOREIGN_CONTEXT_REGEX =
  /\b(?:USD|US\$|EUR|GBP|JPY|CNY|RMB|TWD|NT\$|SGD|AUD|CAD|NZD|KRW|THB|MYR|MOP)\b|[€£₩฿]/i;
var IMPORT_GENERIC_SENDER_NAMES =
  /^(?:info|mail|email|noreply|no[\s-]*reply|donotreply|do[\s-]*not[\s-]*reply|service|services|support|customer\s*(?:service|support)|billing|order|orders|booking|bookings|receipt|receipts|ticket|tickets|notification|notifications|admin|sales|hello|contact|team|system|客戶服務|客服|系統通知|通知|收據)$/i;
var IMPORT_NOISE_SUFFIX_REGEX =
  /(?:\s*[-|·]\s*|\s+)(?:電子收據|收據|系統通知|通知|客戶服務部|客戶服務|客服|網上購票|Customer\s+Service|Customer\s+Support|Account\s+Services|Order\s+Confirmation|Receipts?|Billing|Notifications?|Support|No[\s-]*Reply|Team)\s*$/i;

/**
 * Manual-label import dispatcher for emails tagged with `CashBoard/Import`.
 * Uses dedicated parsers first for known senders (so even older PayMe/PayPal/Apple/McDonald's
 * receipts outside LOOKBACK_DAYS get exact parsing), then falls back to generic rule-based parsing.
 */
function parseManualImportEmail(msg, options) {
  var from = String(msg.from || "").toLowerCase();
  var dedicated = null;

  if (from.indexOf(PAYME_SENDER) !== -1) {
    dedicated = parsePayMeEmail(msg);
  } else if (PAYPAL_SENDER_REGEX.test(from)) {
    dedicated = parsePayPalEmail(msg, options);
  } else if (APPLE_SENDER_REGEX.test(from)) {
    dedicated = parseAppleReceiptEmail(msg, options);
  } else if (MCDONALDS_SENDER_REGEX.test(from)) {
    dedicated = parseMcDonaldsEmail(msg, options);
  } else if (MOX_SENDER_REGEX.test(from)) {
    dedicated = parseMoxEmail(msg, options);
  }

  if (dedicated && (dedicated.action === "ingest" || dedicated.action === "ignore")) {
    return dedicated;
  }

  return parseGenericReceiptEmail(msg, options);
}

/**
 * Pure rule-based generic HKD receipt parser for manually labeled `CashBoard/Import` emails.
 * Input: { id, from, subject, htmlBody, plainBody, dateIso }
 * Options: { cardLast4Map?, defaultPaymentMethod? }
 */
function parseGenericReceiptEmail(msg, options) {
  var opts = options || {};
  var subject = collapseSpaces_(String(msg.subject || ""));
  var lines = msg.htmlBody
    ? htmlToLines(msg.htmlBody)
    : splitPlainLines_(String(msg.plainBody || ""));

  var amountResult = extractGenericAmount_(lines);
  if (amountResult.status === "zero") {
    return { action: "ignore", reason: "zero_amount" };
  }
  if (amountResult.status === "foreign") {
    return { action: "skip", reason: "non_hkd_currency" };
  }
  if (amountResult.status !== "ok") {
    return { action: "skip", reason: "missing_amount" };
  }

  var merchant = extractGenericMerchant_(msg.from, subject);
  var paymentInfo = extractGenericPaymentInfo_(lines, opts.cardLast4Map, opts.defaultPaymentMethod);
  var transDate = extractGenericDate_(lines, String(msg.dateIso || ""));
  var ref = findGenericLabelValue_(lines, IMPORT_REF_LABEL_REGEX);

  var rawParts = ["Import", subject || merchant];
  if (paymentInfo.hint) {
    rawParts.push("Pay: " + paymentInfo.hint);
  }
  if (ref && ref.length <= 60) {
    rawParts.push("Ref: " + ref);
  }

  return {
    action: "ingest",
    payload: {
      p_external_ref: "gmail:" + String(msg.id || ""),
      p_amount: amountResult.amount,
      p_merchant: merchant,
      p_payment_method: paymentInfo.method,
      p_date: transDate || null,
      p_type: "expense",
      p_source_provider: "gmail_import",
      p_raw_text: rawParts.join(" | ").slice(0, 500),
    },
  };
}

function extractGenericAmount_(lines) {
  var joined = lines.join("\n");
  var hasExplicitHkdAnywhere = hasExplicitHkdInText_(joined);
  var hasForeignContext = IMPORT_FOREIGN_CONTEXT_REGEX.test(joined);
  var allowBareDollar = hasExplicitHkdAnywhere || !hasForeignContext;
  var sawZero = false;
  var sawForeign = false;

  // Priority 1: Explicit total / paid labels (e.g. 總金額, 已扣除信用卡金額, 總值, 總額, Total, Amount Paid)
  var p1 = findGenericAmountByLabel_(lines, IMPORT_TOTAL_LABEL_REGEX, allowBareDollar);
  if (p1.status === "ok") return p1;
  if (p1.status === "zero") sawZero = true;
  if (p1.status === "foreign") sawForeign = true;

  // Priority 2: Generic amount labels (e.g. 金額, Amount, Price)
  var p2 = findGenericAmountByLabel_(lines, IMPORT_AMOUNT_LABEL_REGEX, allowBareDollar);
  if (p2.status === "ok") return p2;
  if (p2.status === "zero") sawZero = true;
  if (p2.status === "foreign") sawForeign = true;

  // Priority 3: Fallback scan for explicit HKD amounts in body
  var bestVerbHkd = "";
  var bestFallbackHkd = 0;
  var bestFallbackHkdStr = "";
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (IMPORT_SUBTOTAL_OR_FEE_REGEX.test(line)) continue;
    var parsed = extractCurrencyFromLine_(line, false, false);
    if (parsed && parsed.kind === "hkd") {
      var n = parseFloat(parsed.amount);
      if (n <= 0) {
        sawZero = true;
        continue;
      }
      if (!bestVerbHkd && /paid|charged|payment|已付款|已支付|已扣除|扣款|總|合計/i.test(line)) {
        bestVerbHkd = parsed.amount;
      }
      if (!/高達|滿\s*\$|回贈|cashback|save\s+up\s+to|up\s+to/i.test(line) && n > bestFallbackHkd) {
        bestFallbackHkd = n;
        bestFallbackHkdStr = parsed.amount;
      }
    } else if (parsed && parsed.kind === "foreign") {
      sawForeign = true;
    }
  }
  if (bestVerbHkd) return { status: "ok", amount: bestVerbHkd };
  if (bestFallbackHkdStr) return { status: "ok", amount: bestFallbackHkdStr };

  if (sawForeign || (!hasExplicitHkdAnywhere && hasForeignContext)) {
    return { status: "foreign" };
  }

  // Priority 4: Bare "$" fallback on explicit payment-verb line when no foreign currency exists
  if (allowBareDollar) {
    for (var j = 0; j < lines.length; j++) {
      var payLine = lines[j];
      if (!/paid|charged|已付款|已支付|已扣除|扣款/i.test(payLine)) continue;
      var bare = extractCurrencyFromLine_(payLine, true, false);
      if (bare && bare.kind === "hkd") {
        if (parseFloat(bare.amount) > 0) {
          return { status: "ok", amount: bare.amount };
        }
        sawZero = true;
      }
    }
  }

  if (sawZero) return { status: "zero" };
  return { status: "missing" };
}

function findGenericAmountByLabel_(lines, labelRegex, allowBareDollar) {
  var explicitMatches = [];
  var bareMatches = [];
  var sawZero = false;
  var sawForeign = false;

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (IMPORT_SUBTOTAL_OR_FEE_REGEX.test(line)) continue;
    var labelMatch = line.match(labelRegex);
    if (!labelMatch) continue;

    var labelHeader = labelMatch[0];
    var labelImpliesHkd = /\bHKD\b|HK\$|港幣/i.test(labelHeader);
    var rest = collapseSpaces_(line.slice(labelHeader.length));
    var candidate = null;

    if (rest) {
      candidate = extractCurrencyFromLine_(rest, allowBareDollar || labelImpliesHkd, labelImpliesHkd);
    }

    if (!candidate && i + 1 < lines.length) {
      var next1 = lines[i + 1];
      if (/^(?:HKD|HK\$|港幣)$/i.test(next1) && i + 2 < lines.length) {
        candidate = extractCurrencyFromLine_(next1 + " " + lines[i + 2], true, true);
      } else if (/^(?:USD|EUR|GBP|JPY|CNY|RMB|TWD|SGD|AUD|CAD|NZD|KRW|THB|MYR|MOP)$/i.test(next1)) {
        candidate = { kind: "foreign" };
      } else if (!rest || /^(?:HKD|HK\$|港幣)$/i.test(rest)) {
        candidate = extractCurrencyFromLine_(
          next1,
          allowBareDollar || labelImpliesHkd,
          labelImpliesHkd || /^(?:HKD|HK\$|港幣)$/i.test(rest)
        );
      }
    }

    if (!candidate) continue;
    if (candidate.kind === "foreign") {
      sawForeign = true;
      continue;
    }

    var num = parseFloat(candidate.amount);
    if (!isFinite(num) || num <= 0) {
      sawZero = true;
      continue;
    }

    if (candidate.explicitHkd) {
      explicitMatches.push(candidate.amount);
    } else {
      bareMatches.push(candidate.amount);
    }
  }

  if (explicitMatches.length > 0) {
    return { status: "ok", amount: explicitMatches[0] };
  }
  if (bareMatches.length > 0) {
    return { status: "ok", amount: bareMatches[0] };
  }
  if (sawForeign) {
    return { status: "foreign" };
  }
  if (sawZero) {
    return { status: "zero" };
  }
  return { status: "missing" };
}

function hasExplicitHkdInText_(text) {
  var s = String(text || "");
  return (
    /(?:HK\$|HKD\s*\$?|港幣\s*\$?)\s*[0-9,]+(?:\.[0-9]{1,2})?/i.test(s) ||
    /[0-9,]+(?:\.[0-9]{1,2})?\s*(?:HKD|港元|港幣)\b/i.test(s) ||
    /\$\s*[0-9,]+(?:\.[0-9]{1,2})?\s*HKD\b/i.test(s)
  );
}

function extractCurrencyFromLine_(text, allowBareDollar, allowPlainNumber) {
  var s = collapseSpaces_(String(text || ""));
  if (!s) return null;

  // 1. Explicit HKD
  var hkdMatch =
    s.match(/(?:HK\$|HKD\s*\$?|港幣\s*\$?)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i) ||
    s.match(/\$\s*([0-9,]+(?:\.[0-9]{1,2})?)\s*HKD\b/i) ||
    s.match(/([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:HKD|港元|港幣)\b/i);
  if (hkdMatch) {
    var hkdNum = parseFloat(hkdMatch[1].replace(/,/g, ""));
    if (isFinite(hkdNum)) {
      return { kind: "hkd", explicitHkd: true, amount: hkdNum.toFixed(2) };
    }
  }

  // 2. Explicit foreign currency
  if (IMPORT_EXPLICIT_FOREIGN_CURRENCY_REGEX.test(s)) {
    return { kind: "foreign" };
  }

  // 3. Bare "$" or "元" (only when not preceded by another currency code like US$/NT$)
  if (allowBareDollar) {
    var bareMatch =
      s.match(/(?:^|[^A-Za-z])\$\s*([0-9,]+(?:\.[0-9]{1,2})?)(?!\s*(?:USD|EUR|GBP|JPY|CNY|RMB|TWD|SGD|AUD|CAD|NZD|KRW|THB|MYR|MOP)\b)/i) ||
      s.match(/([0-9,]+(?:\.[0-9]{1,2})?)\s*元\b/);
    if (bareMatch) {
      var bareNum = parseFloat(bareMatch[1].replace(/,/g, ""));
      if (isFinite(bareNum)) {
        return { kind: "hkd", explicitHkd: false, amount: bareNum.toFixed(2) };
      }
    }
  }

  // 4. Plain number when currency header already specified HKD
  if (allowPlainNumber) {
    var plainMatch = s.match(/^([0-9,]+(?:\.[0-9]{1,2})?)$/);
    if (plainMatch) {
      var plainNum = parseFloat(plainMatch[1].replace(/,/g, ""));
      if (isFinite(plainNum)) {
        return { kind: "hkd", explicitHkd: true, amount: plainNum.toFixed(2) };
      }
    }
  }

  return null;
}

function extractGenericMerchant_(fromRaw, subjectRaw) {
  var from = collapseSpaces_(String(fromRaw || ""));
  var subject = collapseSpaces_(String(subjectRaw || ""))
    .replace(/^(?:(?:Fwd|Fw|Re)\s*[:：]\s*|轉寄\s*[:：]\s*|回覆\s*[:：]\s*)+/i, "")
    .trim();

  // 1. Clean From display name (e.g. "01 空間", "Google Play", "Uber 收據" -> "Uber", "MCL Customer Service" -> "MCL")
  var angleIdx = from.indexOf("<");
  if (angleIdx > 0) {
    var displayName = from
      .slice(0, angleIdx)
      .trim()
      .replace(/^["'「『]+|["'」』]+$/g, "")
      .trim();
    if (displayName && displayName.indexOf("@") === -1) {
      var cleanedName = cleanImportDisplayName_(displayName);
      if (cleanedName && !IMPORT_GENERIC_SENDER_NAMES.test(cleanedName)) {
        return cleanedName.slice(0, 100);
      }
    }
  }

  // 2. Subject bracket prefix (e.g. 【01空間】..., [HKTVmall] ...)
  var bracketMatch = subject.match(/^[【\[]([^】\]]{2,40})[】\]]/);
  if (bracketMatch) {
    var bracketName = cleanImportDisplayName_(bracketMatch[1]);
    if (bracketName && !IMPORT_GENERIC_SENDER_NAMES.test(bracketName)) {
      return bracketName.slice(0, 100);
    }
  }

  // 3. Subject separator prefix (e.g. "Cinema.com.hk - 網上購票交易成功")
  var sepMatch = subject.match(/^([^|—–\-:：]{2,40}?)\s*(?:\s[-—–|]\s|[:：]\s)/);
  if (sepMatch) {
    var prefixName = cleanImportDisplayName_(sepMatch[1]);
    if (
      prefixName &&
      !IMPORT_GENERIC_SENDER_NAMES.test(prefixName) &&
      !/^(?:your|order|receipt|invoice|payment|confirmation|thank\s+you|booking|您的|你的|訂單|收據|付款|確認)$/i.test(
        prefixName
      )
    ) {
      return prefixName.slice(0, 100);
    }
  }

  // 4. Clean domain from sender email address
  var emailMatch = from.match(/@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/);
  if (emailMatch) {
    var domain = emailMatch[1]
      .toLowerCase()
      .replace(
        /^(?:(?:mail|email|em|e|m|mg|info|notify|notification|notifications|noreply|no-reply|receipt|receipts|billing|order|orders|ticket|tickets|cs|msg|bounce|news|www)\.)+/,
        ""
      );
    if (domain) {
      return (domain.charAt(0).toUpperCase() + domain.slice(1)).slice(0, 100);
    }
  }

  return "Gmail Receipt";
}

function cleanImportDisplayName_(raw) {
  var name = cleanMerchant_(raw);
  for (var i = 0; i < 2; i++) {
    var next = name.replace(IMPORT_NOISE_SUFFIX_REGEX, "").trim();
    if (next === name) break;
    name = next;
  }
  return cleanMerchant_(name);
}

function extractGenericPaymentInfo_(lines, cardLast4Map, defaultPaymentMethod) {
  var paymentValue = findGenericLabelValue_(lines, IMPORT_PAYMENT_LABEL_REGEX);
  var hint = paymentValue && paymentValue.length <= 60 ? paymentValue : "";

  var fromLabelCard = resolveCardPaymentMethod_(paymentValue, cardLast4Map, "");
  if (fromLabelCard) {
    return { method: fromLabelCard, hint: hint };
  }

  // Scan body lines for card mask + last-4 mapped in cardLast4Map
  if (cardLast4Map) {
    var cardPattern =
      /(?:Visa|Master(?:card)?|UnionPay|AMEX|American\s*Express|JCB|Card|信用卡|萬事達卡?|••••|\*{4}|[xX]{4})\s*[-•*xX\s]*(\d{4})\b/i;
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(cardPattern);
      if (m && cardLast4Map[m[1]]) {
        return {
          method: String(cardLast4Map[m[1]]).trim(),
          hint: hint || collapseSpaces_(lines[i]).slice(0, 60),
        };
      }
    }
  }

  if (paymentValue) {
    if (/payme/i.test(paymentValue)) return { method: "PayMe", hint: hint };
    if (/octopus|八達通/i.test(paymentValue)) return { method: "Octopus", hint: hint };
    if (/alipay|支付寶/i.test(paymentValue)) return { method: "AlipayHK", hint: hint };
    if (/fps|轉數快/i.test(paymentValue)) return { method: "FPS", hint: hint };
  }

  var fallback = String(defaultPaymentMethod || "").trim();
  return { method: fallback || "", hint: hint };
}

function extractGenericDate_(lines, fallbackDateIso) {
  var fallback = String(fallbackDateIso || "").trim();
  var fallbackYmd = /^\d{4}-\d{2}-\d{2}/.test(fallback) ? fallback.slice(0, 10) : "";

  var dateField = findGenericLabelValue_(lines, IMPORT_ORDER_DATE_LABEL_REGEX);
  var parsedYmd = parseGenericDateYmd_(dateField);

  if (parsedYmd) {
    // Never accept a future showtime/event date after the email receipt date.
    if (fallbackYmd && parsedYmd > fallbackYmd) {
      return fallback;
    }
    if (fallbackYmd && parsedYmd === fallbackYmd) {
      return fallback;
    }
    return parsedYmd;
  }

  return fallback;
}

function parseGenericDateYmd_(text) {
  var s = collapseSpaces_(text || "");
  if (!s) return "";

  var iso = s.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (iso) {
    return formatYmd_(parseInt(iso[1], 10), parseInt(iso[2], 10), parseInt(iso[3], 10));
  }

  var bodyDate = parsePayPalBodyDate_(s);
  if (bodyDate) return bodyDate;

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
  var mdyNoComma = s.match(/\b([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})\b/);
  if (mdyNoComma && months[mdyNoComma[1].toLowerCase()]) {
    return formatYmd_(
      parseInt(mdyNoComma[3], 10),
      months[mdyNoComma[1].toLowerCase()],
      parseInt(mdyNoComma[2], 10)
    );
  }

  var dmy = s.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  if (dmy) {
    var year = dmy[3].length === 2 ? 2000 + parseInt(dmy[3], 10) : parseInt(dmy[3], 10);
    return formatYmd_(year, parseInt(dmy[2], 10), parseInt(dmy[1], 10));
  }

  return "";
}

function findGenericLabelValue_(lines, labelRegex) {
  for (var i = 0; i < lines.length; i++) {
    var m = lines[i].match(labelRegex);
    if (!m) continue;
    var inline = collapseSpaces_(lines[i].slice(m[0].length));
    if (inline) return inline;
    if (i + 1 < lines.length) {
      return collapseSpaces_(lines[i + 1]);
    }
  }
  return "";
}

var LEARNED_IGNORE_SUBJECT_REGEX =
  /月結單|eStatement|繳款提示|Payment\s+Reminder|驗證碼|認證碼|認證代碼|verification\s*code|重設.*密碼|建立新密碼|密碼變更|Security\s+alert|has\s+been\s+canceled|Refund\s+notification|refund\s+has\s+been\s+approved|已取消交易|已退款|商品已經完成派送|誠邀你評價|條款修訂通知|系統維護|系統檢查|新登入|未識別裝置|訂閱項目即將到期|訂閱已確認|專屬優惠|限時優惠|promo\b|newsletter|save\s+up\s+to|cashback|回贈|禮券|抽獎|只差最後一步|正等候你為你的訂單付款/i;

var LEARNED_RECEIPT_SIGNAL_REGEX =
  /總金額|總值|總額|總計|已扣除信用卡金額|實際付款|實付|付款總額|支付總額|交易編號|訂單編號|訂票號碼|下單時間|Order\s*(?:number|ID|#)|Amount\s+Paid|Grand\s+Total|Total\s+Paid|Order\s+Total|Payment\s+method|Receipt|Invoice|收據|購票交易成功|付款成功|報名成功|你已成功報名/i;

/**
 * Auto-scan parser for senders previously learned from manual `CashBoard/Import` labels.
 * Applies strict guardrails so marketing/OTP/refund/unpaid emails from the same sender are ignored.
 */
function parseLearnedSenderEmail(msg, options) {
  var from = String(msg.from || "").toLowerCase();
  if (isBuiltInParserSender_(from)) {
    return parseManualImportEmail(msg, options);
  }

  var subject = collapseSpaces_(String(msg.subject || ""));
  if (LEARNED_IGNORE_SUBJECT_REGEX.test(subject)) {
    return { action: "ignore", reason: "excluded_learned_subject" };
  }

  var lines = msg.htmlBody
    ? htmlToLines(msg.htmlBody)
    : splitPlainLines_(String(msg.plainBody || ""));
  var joined = subject + "\n" + lines.join("\n");

  if (/(?:付款方式|支付方式|Payment\s*Method)\s*[:：]?\s*PayMe\b/i.test(joined)) {
    return { action: "ignore", reason: "handled_by_payme" };
  }

  if (/正等候你為你的訂單付款|awaiting\s+payment|complete\s+your\s+payment/i.test(joined)) {
    return { action: "ignore", reason: "unpaid_pending_checkout" };
  }

  if (!LEARNED_RECEIPT_SIGNAL_REGEX.test(joined)) {
    return { action: "ignore", reason: "missing_receipt_signal" };
  }

  var res = parseGenericReceiptEmail(msg, options);
  if (res.action === "skip" && res.reason === "missing_amount") {
    return { action: "ignore", reason: "missing_amount" };
  }
  return res;
}

function extractSenderEmail_(fromRaw) {
  var s = String(fromRaw || "").trim();
  var angle = s.match(/<([^<>\s]+@[^<>\s]+)>/);
  if (angle) return angle[1].toLowerCase();
  var plain = s.match(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/);
  return plain ? plain[1].toLowerCase() : "";
}

function isBuiltInParserSender_(fromOrEmail) {
  var s = String(fromOrEmail || "").toLowerCase();
  return (
    s.indexOf(PAYME_SENDER) !== -1 ||
    PAYPAL_SENDER_REGEX.test(s) ||
    APPLE_SENDER_REGEX.test(s) ||
    MCDONALDS_SENDER_REGEX.test(s) ||
    MOX_SENDER_REGEX.test(s)
  );
}

function rememberLearnedSender_(list, set, fromRaw) {
  var email = extractSenderEmail_(fromRaw);
  if (!email || isBuiltInParserSender_(email) || set[email]) {
    return false;
  }
  set[email] = true;
  list.push(email);
  if (list.length > MAX_LEARNED_SENDERS) {
    var removed = list.shift();
    if (removed) delete set[removed];
  }
  return true;
}

function buildLearnedSenderQueries_(senders, lookbackDays, batchSize) {
  var size = batchSize && batchSize > 0 ? batchSize : LEARNED_QUERY_BATCH_SIZE;
  var queries = [];
  for (var i = 0; i < senders.length; i += size) {
    var slice = senders.slice(i, i + size);
    var fromTerms = [];
    for (var j = 0; j < slice.length; j++) {
      var email = String(slice[j] || "").replace(/"/g, "").trim();
      if (email) fromTerms.push("from:" + email);
    }
    if (fromTerms.length > 0) {
      queries.push(
        "(" + fromTerms.join(" OR ") + ") newer_than:" + lookbackDays + "d -in:sent -in:drafts"
      );
    }
  }
  return queries;
}

function formatDateHk_(dateObj) {
  if (!dateObj) return "";
  return Utilities.formatDate(dateObj, "Asia/Hong_Kong", "yyyy-MM-dd'T'HH:mm:ss'+08:00'");
}

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function loadSyncedIds_(props) {
  return loadIdCache_(props, SYNCED_IDS_PROP);
}

function loadIdCache_(props, propName) {
  try {
    var raw = props.getProperty(propName);
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function buildIdSet_(list) {
  var set = {};
  for (var i = 0; i < list.length; i++) {
    set[list[i]] = true;
  }
  return set;
}

function rememberSyncedId_(list, set, id) {
  if (set[id]) return;
  set[id] = true;
  list.push(id);
}

function saveSyncedIds_(props, list) {
  saveIdCache_(props, SYNCED_IDS_PROP, list, MAX_SYNCED_ID_CACHE);
}

function saveLearnedSenders_(props, list) {
  saveIdCache_(props, LEARNED_SENDERS_PROP, list, MAX_LEARNED_SENDERS);
}

function saveIdCache_(props, propName, list, maxItems) {
  var limit = maxItems || MAX_SYNCED_ID_CACHE;
  var trimmed = list.length > limit ? list.slice(list.length - limit) : list;
  props.setProperty(propName, JSON.stringify(trimmed));
}
