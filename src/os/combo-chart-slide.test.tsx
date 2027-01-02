import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ComboChart } from "@/components/os/ComboChart.tsx"
import type { MonthlyPoint } from "@/os/types.ts"

const SERIES_15M: MonthlyPoint[] = [
  "Nov25",
  "Dec25",
  "Jan26",
  "Feb26",
  "Mar26",
  "Apr26",
  "May26",
  "Jun26",
  "Jul26",
  "Aug26",
  "Sep26",
  "Oct26",
  "Nov26",
  "Dec26",
  "Jan27",
].map((label, idx) => ({
  label,
  income: 40000 + idx * 100,
  expense: 18000 + idx * 50,
}))

describe("ComboChart drag and slide month windows", () => {
  it("drags across the chart and uses the slider/buttons to switch 12M month windows", async () => {
    const user = userEvent.setup()
    const onSelectMonth = vi.fn()
    render(
      <ComboChart
        series={SERIES_15M}
        range="12M"
        onRange={() => {}}
        showBars
        showLine
        onToggleBars={() => {}}
        onToggleLine={() => {}}
        onSelectMonth={onSelectMonth}
        todayISO="2027-01-02"
      />
    )

    // Initially shows trailing 12 months (Feb26 .. Jan27)
    expect(screen.getByRole("button", { name: "Show expenses for Feb 2026" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Show expenses for Jan 2027" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Show expenses for Nov 2025" })).not.toBeInTheDocument()

    // Drag right across the chart to pull older months into view
    const hitRect = document.getElementById("combo-hit-rect") as HTMLElement
    fireEvent.pointerDown(hitRect, { button: 0, clientX: 100, clientY: 80 })
    fireEvent.pointerMove(window, { clientX: 220, clientY: 82 })
    fireEvent.pointerUp(window)

    expect(screen.getByRole("button", { name: "Show expenses for Dec 2025" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Show expenses for Jan 2027" })).not.toBeInTheDocument()
    expect(onSelectMonth).not.toHaveBeenCalled()

    // Slide to oldest window via range input (value 0 = oldest)
    const slider = screen.getByRole("slider", { name: "Slide month window" })
    fireEvent.change(slider, { target: { value: "0" } })
    expect(screen.getByRole("button", { name: "Show expenses for Nov 2025" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Show expenses for Oct 2026" })).toBeInTheDocument()

    // Click Latest to jump back to current trailing window
    await user.click(screen.getByRole("button", { name: "Latest" }))
    expect(screen.getByRole("button", { name: "Show expenses for Jan 2027" })).toBeInTheDocument()
  })
})
