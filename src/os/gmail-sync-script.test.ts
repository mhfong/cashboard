import { describe, expect, it } from "vitest"
import gmailScriptSource from "../../scripts/gmail-sync.gs?raw"

type ParsedEmailResult =
  | {
      action: "ingest"
      payload: {
        p_external_ref: string
        p_amount: string
        p_merchant: string
        p_payment_method: string
        p_date: string | null
        p_type: "income" | "expense"
        p_source_provider: string
        p_raw_text: string
      }
    }
  | { action: "ignore" | "skip"; reason: string }

type GmailScriptExports = {
  parsePayMeEmail: (msg: {
    id: string
    from: string
    subject: string
    htmlBody?: string
    plainBody?: string
    dateIso?: string
  }) => ParsedEmailResult
  parsePayPalEmail: (
    msg: {
      id: string
      from: string
      subject: string
      htmlBody?: string
      plainBody?: string
      dateIso?: string
    },
    options?: { cardLast4Map?: Record<string, string> }
  ) => ParsedEmailResult
  parseAppleReceiptEmail: (
    msg: {
      id: string
      from: string
      subject: string
      htmlBody?: string
      plainBody?: string
      dateIso?: string
    },
    options?: { cardLast4Map?: Record<string, string> }
  ) => ParsedEmailResult
  parseMcDonaldsEmail: (
    msg: {
      id: string
      from: string
      subject: string
      htmlBody?: string
      plainBody?: string
      dateIso?: string
    },
    options?: { cardLast4Map?: Record<string, string> }
  ) => ParsedEmailResult
  parseMoxEmail: (
    msg: {
      id: string
      from: string
      subject: string
      htmlBody?: string
      plainBody?: string
      dateIso?: string
    },
    options?: { moxSelfRecipients?: string[] }
  ) => ParsedEmailResult
  parseManualImportEmail: (
    msg: {
      id: string
      from: string
      subject: string
      htmlBody?: string
      plainBody?: string
      dateIso?: string
    },
    options?: { cardLast4Map?: Record<string, string>; moxSelfRecipients?: string[]; defaultPaymentMethod?: string }
  ) => ParsedEmailResult
  parseGenericReceiptEmail: (
    msg: {
      id: string
      from: string
      subject: string
      htmlBody?: string
      plainBody?: string
      dateIso?: string
    },
    options?: { cardLast4Map?: Record<string, string>; defaultPaymentMethod?: string }
  ) => ParsedEmailResult
  parseLearnedSenderEmail: (
    msg: {
      id: string
      from: string
      subject: string
      htmlBody?: string
      plainBody?: string
      dateIso?: string
    },
    options?: { cardLast4Map?: Record<string, string>; defaultPaymentMethod?: string }
  ) => ParsedEmailResult
  extractSenderEmail_: (fromRaw: string) => string
  rememberLearnedSender_: (list: string[], set: Record<string, boolean>, fromRaw: string) => boolean
  buildLearnedSenderQueries_: (senders: string[], lookbackDays: number, batchSize?: number) => string[]
  htmlToLines: (html: string) => string[]
}

function loadGmailScript(): GmailScriptExports {
  const loader = new Function(
    `${gmailScriptSource}\nreturn { parsePayMeEmail, parsePayPalEmail, parseAppleReceiptEmail, parseMcDonaldsEmail, parseMoxEmail, parseManualImportEmail, parseGenericReceiptEmail, parseLearnedSenderEmail, extractSenderEmail_, rememberLearnedSender_, buildLearnedSenderQueries_, htmlToLines };`
  ) as () => GmailScriptExports
  return loader()
}

const {
  parsePayMeEmail,
  parsePayPalEmail,
  parseAppleReceiptEmail,
  parseMcDonaldsEmail,
  parseMoxEmail,
  parseManualImportEmail,
  parseGenericReceiptEmail,
  parseLearnedSenderEmail,
  extractSenderEmail_,
  rememberLearnedSender_,
  buildLearnedSenderQueries_,
  htmlToLines,
} = loadGmailScript()
const PAYME_FROM = "PayMe by HSBC <no-reply-payme@notification.hsbc.com.hk>"
const PAYPAL_FROM = "PayPal <service@paypal.com.hk>"
const APPLE_FROM = "Apple <no_reply@email.apple.com>"
const MCDONALDS_FROM = '"McDonald\'s Account Services" <DoNotReply@mcdonalds.com>'

describe("scripts/gmail-sync.gs PayMe parser", () => {
  it("strips style/script tags and decodes HTML entities into clean lines", () => {
    const html = `
      <html><head><style>.x{color:red}</style></head>
      <body><div>Cafe &amp; Co.</div><p>-&nbsp;港幣 42.50</p></body></html>
    `
    expect(htmlToLines(html)).toEqual(["Cafe & Co.", "- 港幣 42.50"])
  })

  it("parses PayMe incoming P2P transfers as income", () => {
    const res = parsePayMeEmail({
      id: "msg-in-1",
      from: PAYME_FROM,
      subject: "Alex Chan 已過數給你",
      htmlBody: `
        <table>
          <tr><td>Alex Chan</td></tr>
          <tr><td>已過數給你。</td></tr>
          <tr><td>+ 港幣 120.00</td></tr>
          <tr><td>14:35 04/12/2026</td></tr>
        </table>
      `,
      dateIso: "2026-12-05",
    })
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:msg-in-1",
        p_amount: "120.00",
        p_merchant: "Alex Chan",
        p_payment_method: "PayMe",
        p_date: "2026-12-04T14:35:00+08:00",
        p_type: "income",
        p_source_provider: "payme",
        p_raw_text: "PayMe | Alex Chan 已過數給你",
      },
    })
  })

  it("parses RCHKD P2P transfers 1:1 as PayMe HKD while still ignoring RedCoin purchases", () => {
    const res = parsePayMeEmail({
      id: "msg-rchkd-1",
      from: PAYME_FROM,
      subject: "Edward C 已過數給你",
      htmlBody: `
        <div>Edward C 已過數給你。</div>
        <div>+ RCHKD 88.00</div>
        <div>Lunch</div>
        <div>14:28 01/12/2026</div>
      `,
      dateIso: "2026-12-01",
    })
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:msg-rchkd-1",
        p_amount: "88.00",
        p_merchant: "Edward C",
        p_payment_method: "PayMe",
        p_date: "2026-12-01T14:28:00+08:00",
        p_type: "income",
        p_source_provider: "payme",
        p_raw_text: "PayMe | Edward C 已過數給你",
      },
    })
  })

  it("parses PayMe outgoing P2P transfers as expense with comma-formatted amounts", () => {
    const res = parsePayMeEmail({
      id: "msg-out-1",
      from: PAYME_FROM,
      subject: "你已向Jamie過數",
      htmlBody: `
        <div>你已向</div>
        <div>Jamie</div>
        <div>過數</div>
        <div>- 港幣 1,250.50</div>
        <div>21:10 03/12/2026</div>
      `,
      dateIso: "2026-12-03",
    })
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:msg-out-1",
        p_amount: "1250.50",
        p_merchant: "Jamie",
        p_payment_method: "PayMe",
        p_date: "2026-12-03T21:10:00+08:00",
        p_type: "expense",
        p_source_provider: "payme",
        p_raw_text: "PayMe | 你已向Jamie過數",
      },
    })
  })

  it("parses approved PayMe merchant payments and includes reference ID", () => {
    const res = parsePayMeEmail({
      id: "msg-merch-1",
      from: PAYME_FROM,
      subject: "你已付款給商店Sample Bakery Ltd.",
      htmlBody: `
        <p>你已透過 PayMe 付款給商店</p>
        <p>Sample Bakery Ltd.</p>
        <p>- 港幣 58.00</p>
        <p>手續費</p><p>港幣 0.00</p>
        <p>交易編號</p><p>PM202612050001</p>
        <p>日期及時間</p><p>09:15 05/12/2026</p>
        <p>付款狀態</p><p>APPROVED</p>
      `,
      dateIso: "2026-12-05",
    })
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:msg-merch-1",
        p_amount: "58.00",
        p_merchant: "Sample Bakery Ltd.",
        p_payment_method: "PayMe",
        p_date: "2026-12-05T09:15:00+08:00",
        p_type: "expense",
        p_source_provider: "payme",
        p_raw_text: "PayMe | 你已付款給商店Sample Bakery Ltd. | Ref: PM202612050001",
      },
    })
  })

  it("ignores PayMe top-ups, bank withdrawals, UnionPay notices, RedCoin, and non-APPROVED payments", () => {
    const ignoredCases = [
      { subject: "你已增值你的PayMe錢包", htmlBody: "<p>+ 港幣 500.00</p>" },
      { subject: "你已成功轉賬至銀行戶口", htmlBody: "<p>- 港幣 1,000.00</p>" },
      { subject: "你的PayMe銀聯卡已加入 Apple Pay", htmlBody: "<p>已成功加入</p>" },
      { subject: "你已購買滙豐RedCoin", htmlBody: "<p>- 港幣 50.00</p>" },
      {
        subject: "你已付款給 Sample Shop",
        htmlBody: "<p>- 港幣 99.00</p><p>付款狀態</p><p>DECLINED</p>",
      },
    ]

    for (const [idx, item] of ignoredCases.entries()) {
      const res = parsePayMeEmail({
        id: `msg-ign-${idx}`,
        from: PAYME_FROM,
        subject: item.subject,
        htmlBody: item.htmlBody,
        dateIso: "2026-12-05",
      })
      expect(res.action).toBe("ignore")
    }
  })

  it("skips marketing emails from non-notification HSBC senders", () => {
    const res = parsePayMeEmail({
      id: "msg-mkt-1",
      from: "PayMe <no-reply@mail.hsbc.com.hk>",
      subject: "你已付款給商店 Promo",
      htmlBody: "<p>- 港幣 10.00</p>",
      dateIso: "2026-12-05",
    })
    expect(res).toEqual({ action: "skip", reason: "sender" })
  })
})

describe("scripts/gmail-sync.gs PayPal parser", () => {
  it("parses Chinese PayPal receipt and maps card last-4 via cardLast4Map", () => {
    const res = parsePayPalEmail(
      {
        id: "pp-zh-1",
        from: PAYPAL_FROM,
        subject: "你付款給 Sample Airlines... 的收據",
        htmlBody: `
          <p>你已支付 $1,236.00 HKD 給 Sample Airlines...</p>
          <p>交易 ID</p><p>TX1234567890</p>
          <p>交易日期</p><p>2026年10月29日</p>
          <p>商家</p><p>Sample Airlines...</p>
          <p>總計</p><p>$1,236.00 HKD</p>
          <p>付款給 Sample Airlines... 的付款方式為</p>
          <p>Mastercard-1234</p>
          <p>$1,236.00 HKD</p>
        `,
        dateIso: "2026-10-29T10:43:20+08:00",
      },
      { cardLast4Map: { "1234": "HSBC Red" } }
    )
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:pp-zh-1",
        p_amount: "1236.00",
        p_merchant: "Sample Airlines...",
        p_payment_method: "HSBC Red",
        p_date: "2026-10-29T10:43:20+08:00",
        p_type: "expense",
        p_source_provider: "paypal",
        p_raw_text: "PayPal | 你付款給 Sample Airlines... 的收據 | Mastercard-1234 | Ref: TX1234567890",
      },
    })
  })

  it("parses English PayPal receipt and falls back to PayPal when card is unmapped", () => {
    const res = parsePayPalEmail({
      id: "pp-en-1",
      from: '"service@paypal.com.hk" <service@paypal.com.hk>',
      subject: "Your PayPal receipt",
      htmlBody: `
        <p>You paid $730.00 HKD to Sample Merch Ltd</p>
        <p>Your Transaction ID:</p><p>7YF46602T21536445</p>
        <p>Purchase Date:</p><p>26 August 2022</p>
        <p>Payment to:</p><p>Sample Merch Ltd</p>
        <p>Total</p><p>$730.00 HKD</p>
        <p>You paid using: Visa x-0412</p>
      `,
      dateIso: "2022-08-26T09:51:15+08:00",
    })
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:pp-en-1",
        p_amount: "730.00",
        p_merchant: "Sample Merch Ltd",
        p_payment_method: "PayPal",
        p_date: "2022-08-26T09:51:15+08:00",
        p_type: "expense",
        p_source_provider: "paypal",
        p_raw_text: "PayPal | Your PayPal receipt | Visa x-0412 | Ref: 7YF46602T21536445",
      },
    })
  })

  it("ignores PayPal OTP, password reset, and payment preference notices", () => {
    const ignoredCases = [
      { subject: "重設 PayPal 密碼所需的認證碼", htmlBody: "<p>191668</p>" },
      { subject: "請建立新密碼", htmlBody: "<p>重設密碼</p>" },
      {
        subject: "你已設定透過 PayPal 付款的方式",
        htmlBody: "<p>你已選擇 MASTERCARD X-1234 作為首選付款方式。</p>",
      },
    ]

    for (const [idx, item] of ignoredCases.entries()) {
      const res = parsePayPalEmail({
        id: `pp-ign-${idx}`,
        from: PAYPAL_FROM,
        subject: item.subject,
        htmlBody: item.htmlBody,
        dateIso: "2026-11-16",
      })
      expect(res.action).toBe("ignore")
    }
  })

  it("skips non-HKD-only PayPal receipts without misrecording foreign currency as HKD", () => {
    const res = parsePayPalEmail({
      id: "pp-usd-1",
      from: PAYPAL_FROM,
      subject: "Your PayPal receipt",
      htmlBody: `
        <p>You paid $15.00 USD to Example SaaS</p>
        <p>Purchase Date:</p><p>2026-12-01</p>
        <p>Payment to:</p><p>Example SaaS</p>
        <p>Total</p><p>$15.00 USD</p>
      `,
      dateIso: "2026-12-01",
    })
    expect(res).toEqual({ action: "skip", reason: "non_hkd_currency" })
  })
})

describe("scripts/gmail-sync.gs Apple receipt parser", () => {
  it("parses multi-item App Store IAP receipt using billed card total and cardLast4Map", () => {
    const res = parseAppleReceiptEmail(
      {
        id: "ap-iap-1",
        from: APPLE_FROM,
        subject: "你的 Apple 收據",
        htmlBody: `
          <p>收據</p>
          <p>2026年12月4日</p>
          <p>訂單 ID：</p><p>MN41SAMPLE1</p>
          <p>文件：</p><p>668229076794</p>
          <p>Apple 帳户：</p><p>user@example.com</p>
          <p>Sample Game</p><p>Battle Pass</p><p>App 內購買項目</p><p>HK$78.00</p>
          <p>Sample Game</p><p>Starter Pack</p><p>App 內購買項目</p><p>HK$31.00</p>
          <p>帳單與付款</p>
          <p>Mastercard •••• 1234</p>
          <p>HK$109.00</p>
        `,
        dateIso: "2026-12-05T06:28:56+08:00",
      },
      { cardLast4Map: { "1234": "HSBC Red" } }
    )
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:ap-iap-1",
        p_amount: "109.00",
        p_merchant: "Sample Game",
        p_payment_method: "HSBC Red",
        p_date: "2026-12-04",
        p_type: "expense",
        p_source_provider: "apple",
        p_raw_text: "Apple | Sample Game | Mastercard •••• 1234 | Ref: MN41SAMPLE1",
      },
    })
  })

  it("normalizes generic Premium label and falls back to App Store when unmapped", () => {
    const res = parseAppleReceiptEmail({
      id: "ap-sub-1",
      from: APPLE_FROM,
      subject: "你的 Apple 收據",
      htmlBody: `
        <p>收據</p>
        <p>2026年11月29日</p>
        <p>訂單 ID：</p><p>MN41SAMPLE2</p>
        <p>Apple 帳户：</p><p>user@example.com</p>
        <p>Premium</p><p>按月</p>
        <p>帳單與付款</p>
        <p>Mastercard •••• 9999</p>
        <p>HK$240.00</p>
      `,
      dateIso: "2026-11-29T22:09:35+08:00",
    })
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:ap-sub-1",
        p_amount: "240.00",
        p_merchant: "Apple · Premium",
        p_payment_method: "App Store",
        p_date: "2026-11-29T22:09:35+08:00",
        p_type: "expense",
        p_source_provider: "apple",
        p_raw_text: "Apple | Apple · Premium | Mastercard •••• 9999 | Ref: MN41SAMPLE2",
      },
    })
  })

  it("ignores Apple subscription confirmations and expiry reminders", () => {
    for (const subject of ["訂閱已確認", "訂閱確認", "訂閱項目即將到期", "Subscription Confirmation"]) {
      const res = parseAppleReceiptEmail({
        id: `ap-ign-${subject}`,
        from: APPLE_FROM,
        subject,
        htmlBody: "<p>HK$240.00/月</p>",
        dateIso: "2026-11-29",
      })
      expect(res.action).toBe("ignore")
    }
  })
})

describe("scripts/gmail-sync.gs McDonald's App parser", () => {
  it("parses McDonald's mobile order paid by stored Mastercard and maps card last-4", () => {
    const res = parseMcDonaldsEmail(
      {
        id: "mc-card-1",
        from: MCDONALDS_FROM,
        subject: "麥當勞® - 手機訂單確認",
        htmlBody: `
          <p>落單時間：</p><p>29/11/26 23:42</p>
          <p>餐廳名稱：</p><p>Sample Branch</p>
          <p>總計：</p><p>HKD88.00</p>
          <p>發卡行：</p><p>MasterCard</p>
          <p>戶口/卡號碼：</p><p>************1234</p>
          <p>授權金額：</p><p>HKD88.00</p>
          <p>參考編號:</p><p>MCDREF001</p>
        `,
        dateIso: "2026-11-29T23:42:33+08:00",
      },
      { cardLast4Map: { "1234": "HSBC Red" } }
    )
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:mc-card-1",
        p_amount: "88.00",
        p_merchant: "McDonald's",
        p_payment_method: "HSBC Red",
        p_date: "2026-11-29T23:42:00+08:00",
        p_type: "expense",
        p_source_provider: "mcdonalds",
        p_raw_text: "McDonald's App | Sample Branch | ************1234 | Ref: MCDREF001",
      },
    })
  })

  it("ignores PayMe-funded McDonald's orders so PayMe parser remains single source of truth", () => {
    const res = parseMcDonaldsEmail({
      id: "mc-payme-1",
      from: MCDONALDS_FROM,
      subject: "麥當勞® - 手機訂單確認",
      htmlBody: `
        <p>落單時間：</p><p>30/10/26 22:24</p>
        <p>總計：</p><p>HKD63.00</p>
        <p>發卡行：</p><p>PayMe</p>
        <p>授權金額：</p><p>HKD63.00</p>
      `,
      dateIso: "2026-10-30T22:24:43+08:00",
    })
    expect(res).toEqual({ action: "ignore", reason: "handled_by_payme" })
  })
})

describe("scripts/gmail-sync.gs CashBoard/Import manual label parser", () => {
  it("parses rare cinema ticket receipt with bare $ total and ignores future showtime date", () => {
    const res = parseManualImportEmail({
      id: "imp-cinema-1",
      from: "info@mail.samplecinema.com.hk",
      subject: "SampleCinema.com.hk - 網上購票交易成功",
      htmlBody: `
        <table>
          <tr><th>交易編號：</th><td>TX20261208-0001</td></tr>
          <tr><th>戲院：</th><td>Sample Cinema</td></tr>
          <tr><th>放映時間：</th><td>Dec 19 2026 12:10 AM</td></tr>
          <tr><th>座位：</th><td>G9 $145 + $10 手續費<br/>G10 $145 + $10 手續費</td></tr>
          <tr><th>付款方式：</th><td>master</td></tr>
          <tr><th>總金額：</th><td>$310</td></tr>
        </table>
      `,
      dateIso: "2026-12-08T20:12:07+08:00",
    })
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:imp-cinema-1",
        p_amount: "310.00",
        p_merchant: "SampleCinema.com.hk",
        p_payment_method: "",
        p_date: "2026-12-08T20:12:07+08:00",
        p_type: "expense",
        p_source_provider: "gmail_import",
        p_raw_text: "Import | SampleCinema.com.hk - 網上購票交易成功 | Pay: master | Ref: TX20261208-0001",
      },
    })
  })

  it("parses event ticket receipt with 總金額 over column header 金額 and applies defaultPaymentMethod", () => {
    const res = parseGenericReceiptEmail(
      {
        id: "imp-event-1",
        from: '"Sample Space" <ticket@example.hk>',
        subject: "【Sample Space】你已成功報名 - Demo Expo",
        htmlBody: `
          <p>訂單編號：</p><p>EV20261205001</p>
          <p>下單時間：</p><p>2026年12月5日</p>
          <p>票類</p><p>金額</p>
          <p>Regular Pass</p><p>$30.00</p>
          <p>總金額</p><p>$30.00</p>
          <p>付款後不可退款。</p>
        `,
        dateIso: "2026-12-05T01:22:11+08:00",
      },
      { defaultPaymentMethod: "HSBC Red" }
    )
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:imp-event-1",
        p_amount: "30.00",
        p_merchant: "Sample Space",
        p_payment_method: "HSBC Red",
        p_date: "2026-12-05T01:22:11+08:00",
        p_type: "expense",
        p_source_provider: "gmail_import",
        p_raw_text: "Import | 【Sample Space】你已成功報名 - Demo Expo | Ref: EV20261205001",
      },
    })
  })

  it("maps card last-4 via cardLast4Map and cleans sender noise suffixes", () => {
    const playRes = parseManualImportEmail(
      {
        id: "imp-play-1",
        from: "Sample Play <noreply@example.com>",
        subject: "Your Order Receipt",
        htmlBody: `
          <p>Order number: ORD-1001</p>
          <p>Order date: 21 Nov 2026 15:38:19 GMT+8</p>
          <p>Tax: HK$0.00</p>
          <p>Total :</p><p>HK$788.00</p>
          <p>Payment method:</p><p>Mastercard-1234</p>
        `,
        dateIso: "2026-11-21T15:38:22+08:00",
      },
      { cardLast4Map: { "1234": "HSBC Red" } }
    )
    expect(playRes).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:imp-play-1",
        p_amount: "788.00",
        p_merchant: "Sample Play",
        p_payment_method: "HSBC Red",
        p_date: "2026-11-21T15:38:22+08:00",
        p_type: "expense",
        p_source_provider: "gmail_import",
        p_raw_text: "Import | Your Order Receipt | Pay: Mastercard-1234 | Ref: ORD-1001",
      },
    })

    const rideRes = parseManualImportEmail(
      {
        id: "imp-ride-1",
        from: '"Sample Ride 收據" <noreply@ride.example.com>',
        subject: "行程收據",
        htmlBody: `
          <p>總額</p><p>HK$105.30</p>
          <p>付款</p><p>Apple Pay Mastercard ••••5678</p>
        `,
        dateIso: "2026-11-22T05:52:46+08:00",
      },
      { cardLast4Map: { "5678": "SC Mastercard" } }
    )
    expect(rideRes).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:imp-ride-1",
        p_amount: "105.30",
        p_merchant: "Sample Ride",
        p_payment_method: "SC Mastercard",
        p_date: "2026-11-22T05:52:46+08:00",
        p_type: "expense",
        p_source_provider: "gmail_import",
        p_raw_text: "Import | 行程收據 | Pay: Apple Pay Mastercard ••••5678",
      },
    })
  })

  it("picks 總值 over 手續費 and strips Customer Service suffix from sender", () => {
    const res = parseManualImportEmail({
      id: "imp-mcl-1",
      from: "Sample Cinema Customer Service <cs@cinema.example.hk>",
      subject: "QR Code 電子戲票",
      htmlBody: `
        <p>日期:</p><p>2026年04月16日 星期四</p>
        <p>手續費 :</p><p>HK$ 20.00</p>
        <p>總值 :</p><p>HK$ 362.00</p>
        <p>付款方式 :</p><p>萬事達卡</p>
        <p>訂票號碼:</p><p>BK000123</p>
      `,
      dateIso: "2026-04-13T20:26:36+08:00",
    })
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:imp-mcl-1",
        p_amount: "362.00",
        p_merchant: "Sample Cinema",
        p_payment_method: "",
        p_date: "2026-04-13T20:26:36+08:00",
        p_type: "expense",
        p_source_provider: "gmail_import",
        p_raw_text: "Import | QR Code 電子戲票 | Pay: 萬事達卡 | Ref: BK000123",
      },
    })
  })

  it("skips non-HKD-only receipts and ignores zero-amount receipts", () => {
    const usdRes = parseManualImportEmail({
      id: "imp-usd-1",
      from: "Example Cloud <billing@example.com>",
      subject: "Your invoice is paid",
      htmlBody: "<p>Amount paid</p><p>US$20.00</p>",
      dateIso: "2026-12-08T10:00:00+08:00",
    })
    expect(usdRes).toEqual({ action: "skip", reason: "non_hkd_currency" })

    const bareUsdContextRes = parseManualImportEmail({
      id: "imp-usd-2",
      from: "Example Cloud <billing@example.com>",
      subject: "Your invoice is paid",
      htmlBody: "<p>All amounts in USD.</p><p>Total: $20.00</p>",
      dateIso: "2026-12-08T10:00:00+08:00",
    })
    expect(bareUsdContextRes).toEqual({ action: "skip", reason: "non_hkd_currency" })

    const zeroRes = parseManualImportEmail({
      id: "imp-zero-1",
      from: "Example Shop <orders@example.hk>",
      subject: "Order confirmation",
      htmlBody: "<p>Total: HK$0.00</p>",
      dateIso: "2026-12-08T10:00:00+08:00",
    })
    expect(zeroRes).toEqual({ action: "ignore", reason: "zero_amount" })
  })

  it("delegates manually labeled known-provider emails to their dedicated parser", () => {
    const res = parseManualImportEmail({
      id: "imp-payme-old-1",
      from: PAYME_FROM,
      subject: "你已向Jamie過數",
      htmlBody: `
        <div>你已向</div><div>Jamie</div><div>過數</div>
        <div>- 港幣 95.00</div>
        <div>18:20 01/11/2026</div>
      `,
      dateIso: "2026-11-01T18:20:00+08:00",
    })
    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:imp-payme-old-1",
        p_amount: "95.00",
        p_merchant: "Jamie",
        p_payment_method: "PayMe",
        p_date: "2026-11-01T18:20:00+08:00",
        p_type: "expense",
        p_source_provider: "payme",
        p_raw_text: "PayMe | 你已向Jamie過數",
      },
    })
  })
})

describe("scripts/gmail-sync.gs auto-learn senders", () => {
  it("learns unique non-built-in sender emails and skips built-in providers", () => {
    const list: string[] = []
    const set: Record<string, boolean> = {}

    expect(extractSenderEmail_('"Sample Cinema" <info@mail.samplecinema.com.hk>')).toBe(
      "info@mail.samplecinema.com.hk"
    )
    expect(rememberLearnedSender_(list, set, '"Sample Cinema" <info@mail.samplecinema.com.hk>')).toBe(true)
    expect(rememberLearnedSender_(list, set, "INFO@MAIL.SAMPLECINEMA.COM.HK")).toBe(false)
    expect(rememberLearnedSender_(list, set, PAYME_FROM)).toBe(false)
    expect(rememberLearnedSender_(list, set, PAYPAL_FROM)).toBe(false)
    expect(rememberLearnedSender_(list, set, APPLE_FROM)).toBe(false)
    expect(rememberLearnedSender_(list, set, MCDONALDS_FROM)).toBe(false)
    expect(list).toEqual(["info@mail.samplecinema.com.hk"])
  })

  it("batches learned senders into compact Gmail search queries", () => {
    const queries = buildLearnedSenderQueries_(
      ["a@example.com", "b@example.com", "c@example.com"],
      14,
      2
    )
    expect(queries).toEqual([
      "(from:a@example.com OR from:b@example.com) newer_than:14d -in:sent -in:drafts",
      "(from:c@example.com) newer_than:14d -in:sent -in:drafts",
    ])
  })

  it("auto-ingests valid receipts from learned senders while ignoring promos, unpaid carts, and OTPs", () => {
    const receipt = parseLearnedSenderEmail({
      id: "lrn-1",
      from: "info@mail.samplecinema.com.hk",
      subject: "SampleCinema.com.hk - 網上購票交易成功",
      htmlBody: `
        <p>交易編號：TX20261209-001</p>
        <p>總金額：$155</p>
      `,
      dateIso: "2026-12-09T19:00:00+08:00",
    })
    expect(receipt).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:lrn-1",
        p_amount: "155.00",
        p_merchant: "SampleCinema.com.hk",
        p_payment_method: "",
        p_date: "2026-12-09T19:00:00+08:00",
        p_type: "expense",
        p_source_provider: "gmail_import",
        p_raw_text: "Import | SampleCinema.com.hk - 網上購票交易成功 | Ref: TX20261209-001",
      },
    })

    const promo = parseLearnedSenderEmail({
      id: "lrn-promo-1",
      from: "info@mail.samplecinema.com.hk",
      subject: "限時優惠！買戲票 Save up to $50",
      htmlBody: "<p>即刻購票享 $50 折扣優惠！</p>",
      dateIso: "2026-12-09T12:00:00+08:00",
    })
    expect(promo.action).toBe("ignore")

    const unpaid = parseLearnedSenderEmail({
      id: "lrn-unpaid-1",
      from: "booking@example-travel.com",
      subject: "預訂完成，只差最後一步！",
      htmlBody: "<p>正等候你為你的訂單付款</p><p>金額：HK$962.0</p>",
      dateIso: "2026-12-09T12:00:00+08:00",
    })
    expect(unpaid).toEqual({ action: "ignore", reason: "excluded_learned_subject" })

    const newsletterNoReceiptSignal = parseLearnedSenderEmail({
      id: "lrn-news-1",
      from: "info@mail.samplecinema.com.hk",
      subject: "本週新戲推介",
      htmlBody: "<p>正價戲票 $120 起，快啲嚟睇戲啦！</p>",
      dateIso: "2026-12-09T12:00:00+08:00",
    })
    expect(newsletterNoReceiptSignal).toEqual({ action: "ignore", reason: "missing_receipt_signal" })
  })
})

describe("parseMoxEmail", () => {
  it("parses outgoing HKD FPS transfer emails with HKT timestamp and reference", () => {
    const result = parseMoxEmail({
      id: "mox-out-1",
      from: "Mox <no-reply@mox.com>",
      subject: "轉數成功",
      htmlBody:
        "<p>轉數成功 💸 你已成功在 02 Jan 2027 16:42HKT 向 Alex Chan (004-123*********) 付款 HKD143.71。「轉數快」參考號碼：FRN20270102SAMPLE0001 如你沒有授權此交易...</p>",
      dateIso: "2027-01-02T16:45:00+08:00",
    })
    expect(result).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:mox-out-1",
        p_amount: "143.71",
        p_merchant: "Alex Chan",
        p_payment_method: "FPS",
        p_date: "2027-01-02T16:42:00+08:00",
        p_type: "expense",
        p_source_provider: "mox",
        p_raw_text: "Mox | 轉數成功 | Alex Chan (004-123*********) | Ref: FRN20270102SAMPLE0001",
      },
    })
  })

  it("classifies outgoing self-transfers matching MOX_SELF_RECIPIENTS as income", () => {
    const result = parseMoxEmail(
      {
        id: "mox-self-1",
        from: "no-reply@mail.mox.com",
        subject: "轉數成功",
        plainBody:
          "你已成功在 02 Jan 2027 16:42HKT 向 Alex Chan (004-123*********) 付款 HKD1,250.50。「轉數快」參考號碼：FRN20270102SELF0002",
        dateIso: "2027-01-02",
      },
      { moxSelfRecipients: ["alex chan", "004-123"] }
    )
    expect(result).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:mox-self-1",
        p_amount: "1250.50",
        p_merchant: "Mox FPS Transfer",
        p_payment_method: "FPS",
        p_date: "2027-01-02T16:42:00+08:00",
        p_type: "income",
        p_source_provider: "mox",
        p_raw_text: "Mox | 轉數成功 | Alex Chan (004-123*********) | Ref: FRN20270102SELF0002",
      },
    })
  })

  it("parses incoming HKD FPS transfers", () => {
    const result = parseMoxEmail({
      id: "mox-in-1",
      from: "no-reply@mox.com",
      subject: "轉數成功",
      plainBody:
        "你已收到來自 Sam Lee 的 HKD500.00。03 Jan 2027 09:15 HKT。「轉數快」參考號碼：FRN20270103IN0003",
      dateIso: "2027-01-03",
    })
    expect(result).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:mox-in-1",
        p_amount: "500.00",
        p_merchant: "Sam Lee",
        p_payment_method: "FPS",
        p_date: "2027-01-03T09:15:00+08:00",
        p_type: "income",
        p_source_provider: "mox",
        p_raw_text: "Mox | 轉數成功 | Sam Lee | Ref: FRN20270103IN0003",
      },
    })
  })

  it("ignores non-transfer Mox alerts and skips spoofed senders", () => {
    expect(
      parseMoxEmail({
        id: "mox-promo-1",
        from: "care@mox.com",
        subject: "最新迎新優惠及定期存款利率",
        plainBody: "立即開立定期存款賺取高息！",
      })
    ).toEqual({ action: "ignore", reason: "excluded_mox_event" })

    expect(
      parseMoxEmail({
        id: "mox-spoof-1",
        from: "no-reply@mox.com.evil.com",
        subject: "轉數成功",
        plainBody: "你已成功在 02 Jan 2027 16:42HKT 向 Alex Chan 付款 HKD100.00。",
      })
    ).toEqual({ action: "skip", reason: "sender" })

    expect(
      parseMoxEmail({
        id: "mox-spoof-2",
        from: "no-reply@fake-mox.com",
        subject: "轉數成功",
        plainBody: "你已成功在 02 Jan 2027 16:42HKT 向 Alex Chan 付款 HKD100.00。",
      })
    ).toEqual({ action: "skip", reason: "sender" })
  })

  it("routes Mox emails through parseManualImportEmail and excludes them from learned senders", () => {
    const manual = parseManualImportEmail(
      {
        id: "mox-manual-1",
        from: "Mox Bank <no-reply@mox.com>",
        subject: "轉數成功",
        plainBody: "你已成功在 02 Jan 2027 16:42HKT 向 Alex Chan (004-123***) 付款 HKD88.00。",
      },
      { moxSelfRecipients: ["004-123"] }
    )
    expect(manual.action).toBe("ingest")
    if (manual.action === "ingest") {
      expect(manual.payload.p_source_provider).toBe("mox")
      expect(manual.payload.p_type).toBe("income")
    }

    const learned: string[] = []
    const set: Record<string, boolean> = {}
    expect(rememberLearnedSender_(learned, set, "no-reply@mox.com")).toBe(false)
    expect(learned).toEqual([])
  })
})
