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
  htmlToLines: (html: string) => string[]
}

function loadGmailScript(): GmailScriptExports {
  const loader = new Function(
    `${gmailScriptSource}\nreturn { parsePayMeEmail, htmlToLines };`
  ) as () => GmailScriptExports
  return loader()
}

const { parsePayMeEmail, htmlToLines } = loadGmailScript()
const PAYME_FROM = "PayMe by HSBC <no-reply-payme@notification.hsbc.com.hk>"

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
