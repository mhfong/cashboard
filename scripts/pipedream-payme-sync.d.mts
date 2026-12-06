export type PipedreamEmailEvent = {
  id?: string
  from?: string | { text?: string; value?: Array<{ address?: string }> }
  subject?: string
  headers?: Record<string, string | string[]>
  html?: string
  text?: string
  date?: string
}

export type PipedreamParsedResult =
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

export function parsePayMeEmailEvent(event: PipedreamEmailEvent): PipedreamParsedResult
