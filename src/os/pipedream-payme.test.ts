import { describe, expect, it } from "vitest"
import { parsePayMeEmailEvent } from "../../scripts/pipedream-payme-sync.mjs"

describe("scripts/pipedream-payme-sync.mjs", () => {
  it("parses Gmail-forwarded PayMe incoming P2P emails with Fwd: prefix", () => {
    const res = parsePayMeEmailEvent({
      id: "pd-evt-1",
      from: { text: "Me <me@example.com>" },
      subject: "Fwd: Alex Chan 已過數給你",
      headers: { "message-id": "<msg-fwd-1@mail.gmail.com>" },
      html: `
        <div class="gmail_quote">
          <div>---------- Forwarded message ---------</div>
          <div>From: PayMe by HSBC &lt;no-reply-payme@notification.hsbc.com.hk&gt;</div>
          <table>
            <tr><td>Alex Chan</td></tr>
            <tr><td>已過數給你。</td></tr>
            <tr><td>+ 港幣 180.00</td></tr>
            <tr><td>19:20 05/12/2026</td></tr>
          </table>
        </div>
      `,
      date: "2026-12-05T11:20:05.000Z",
    })

    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "gmail:msg-fwd-1@mail.gmail.com",
        p_amount: "180.00",
        p_merchant: "Alex Chan",
        p_payment_method: "PayMe",
        p_date: "2026-12-05",
        p_type: "income",
        p_source_provider: "payme",
        p_raw_text: "PayMe | Alex Chan 已過數給你",
      },
    })
  })

  it("uses PayMe transaction reference for external_ref when present", () => {
    const res = parsePayMeEmailEvent({
      id: "pd-evt-2",
      from: "no-reply-payme@notification.hsbc.com.hk",
      subject: "Fwd: 你已付款給商店Sample Cafe",
      html: `
        <p>你已透過 PayMe 付款給商店</p>
        <p>Sample Cafe</p>
        <p>- 港幣 48.50</p>
        <p>交易編號</p><p>PM202612059999</p>
        <p>日期及時間</p><p>10:05 05/12/2026</p>
        <p>付款狀態</p><p>APPROVED</p>
      `,
    })

    expect(res).toEqual({
      action: "ingest",
      payload: {
        p_external_ref: "payme:PM202612059999",
        p_amount: "48.50",
        p_merchant: "Sample Cafe",
        p_payment_method: "PayMe",
        p_date: "2026-12-05",
        p_type: "expense",
        p_source_provider: "payme",
        p_raw_text: "PayMe | 你已付款給商店Sample Cafe | Ref: PM202612059999",
      },
    })
  })

  it("ignores PayMe top-ups and bank withdrawals even when forwarded", () => {
    const res = parsePayMeEmailEvent({
      id: "pd-evt-3",
      from: "me@example.com",
      subject: "Fwd: 你已增值你的PayMe錢包",
      text: "From: no-reply-payme@notification.hsbc.com.hk\n+ 港幣 500.00",
    })
    expect(res.action).toBe("ignore")
  })

  it("skips non-PayMe forwarded emails", () => {
    const res = parsePayMeEmailEvent({
      id: "pd-evt-4",
      from: "me@example.com",
      subject: "Fwd: Random newsletter",
      text: "Hello world - HK$50.00",
    })
    expect(res).toEqual({ action: "skip", reason: "not_payme" })
  })
})
