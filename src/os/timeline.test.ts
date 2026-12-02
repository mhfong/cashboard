import { describe, expect, it } from "vitest"
import { CREDIT_CARDS, TODAY_ISO } from "@/os/dummy.ts"
import { addDaysIso, addMonthsIso } from "@/os/format.ts"
import {
  TL_COL_EMPTY,
  TL_COL_EVENT,
  creditTimelineWindow,
  nextIncomeIso,
  timelineColumnLayout,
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
    const window = creditTimelineWindow(TODAY_ISO)
    expect(window.start).toBe(addDaysIso(TODAY_ISO, -30))
    expect(window.days).toBe(61)
  })

  it("keeps statement and due days that still fall in the ±30 day range", () => {
    const today = "2026-11-30"
    expect(upcomingCycleDate("2026-11-12", today)).toBe("2026-11-12")
    expect(upcomingCycleDate("2026-12-08", today)).toBe("2026-12-08")
    expect(upcomingCycleDate("2026-11-01", today)).toBe("2026-11-01")
    expect(upcomingCycleDate("2026-11-26", today)).toBe("2026-11-26")
    expect(nextIncomeIso(today)).toBe("2026-12-28")
    const window = creditTimelineWindow(today)
    expect(window.start).toBe("2026-10-31")
    expect(window.days).toBe(61)
  })

  it("uses a full column for event days and a narrow column otherwise", () => {
    const today = "2026-11-23"
    const layout = timelineColumnLayout(today, ["2026-11-26", "2026-11-28"])
    const dueIdx = 33
    const emptyIdx = 2
    expect(layout.days).toBe(61)
    expect(layout.widths[dueIdx]).toBe(TL_COL_EVENT)
    expect(addDaysIso(layout.start, dueIdx)).toBe("2026-11-26")
    expect(layout.widths[emptyIdx]).toBe(TL_COL_EMPTY)
    expect(layout.widths[30]).toBe(TL_COL_EVENT)
    expect(layout.total).toBeGreaterThan(30 * TL_COL_EMPTY)
    expect(layout.total).toBeLessThan(61 * TL_COL_EVENT)
  })
})
