import { describe, expect, it } from "vitest"
import { CREDIT_CARDS, TODAY_ISO } from "@/os/dummy.ts"
import { addMonthsIso } from "@/os/format.ts"
import {
  creditTimelineWindow,
  nextIncomeIso,
  timelineCycleForCard,
  upcomingCycleDate,
} from "@/os/logic.ts"

describe("timeline cycle dates", () => {
  it("keeps the same day of month when advancing", () => {
    expect(addMonthsIso("2026-11-12", 1)).toBe("2026-12-12")
    expect(addMonthsIso("2026-12-08", 1)).toBe("2027-01-08")
    expect(addMonthsIso("2026-01-31", 1)).toBe("2026-02-28")
  })

  it("keeps dummy November dates inside the dummy today window", () => {
    expect(upcomingCycleDate("2026-11-20", TODAY_ISO)).toBe("2026-11-20")
    expect(upcomingCycleDate("2026-11-26", TODAY_ISO)).toBe("2026-11-26")
    expect(nextIncomeIso(TODAY_ISO)).toBe("2026-11-28")
    const hsbc = timelineCycleForCard(CREDIT_CARDS[0]!, TODAY_ISO)
    expect(hsbc.statementDate).toBe("2026-11-20")
    expect(hsbc.dueDate).toBe("2026-11-26")
    expect(hsbc.borrowDate).toBe("2026-11-21")
    const window = creditTimelineWindow(TODAY_ISO, [
      hsbc.statementDate,
      hsbc.dueDate,
      hsbc.borrowDate!,
      "2026-11-28",
    ])
    expect(window.start).toBe("2026-11-10")
    expect(window.days).toBe(36)
  })

  it("fixes current statement and due days onto next month after 30 Nov", () => {
    const today = "2026-11-30"
    expect(upcomingCycleDate("2026-11-12", today)).toBe("2026-12-12")
    expect(upcomingCycleDate("2026-12-08", today)).toBe("2026-12-08")
    expect(upcomingCycleDate("2026-11-01", today)).toBe("2026-12-01")
    expect(upcomingCycleDate("2026-11-26", today)).toBe("2026-11-26")
    expect(nextIncomeIso(today)).toBe("2026-12-28")
    const window = creditTimelineWindow(today, ["2026-12-01", "2026-12-12", "2026-12-08", "2026-12-28"])
    expect(window.start).toBe("2026-11-17")
    expect(window.days).toBe(42)
  })
})
