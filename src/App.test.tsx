import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { describe, expect, it } from "vitest"
import { App } from "@/App.tsx"

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  )
}

describe("CashBoard shell", () => {
  it("shows the login screen and continues without credentials", async () => {
    const user = userEvent.setup()
    renderAt("/")
    expect(
      screen.getByRole("heading", { name: "Welcome back" })
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Enter CashBoard" }))
    expect(
      await screen.findByRole("heading", { name: "Dashboard" })
    ).toBeInTheDocument()
    expect(screen.getAllByText("Net Balance").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Monthly Saving").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Critical").length).toBeGreaterThan(0)
    expect(screen.getByText("Critical · Due Soon")).toBeInTheDocument()
  })

  it("shows the six dashboard metrics without the old side panels", () => {
    renderAt("/dashboard")
    for (const label of [
      "Net Balance",
      "Cash Flow",
      "Monthly Loan",
      "Investment Balance",
      "Monthly Saving",
      "Monthly Expense",
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    }
    expect(screen.queryByText("Next Card Payment")).not.toBeInTheDocument()
    expect(screen.queryByText("Recent Transactions")).not.toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Monthly Income vs. Expense" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Category Breakdown & Expense Thresholds" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Financial Calendar" })
    ).toBeInTheDocument()
    expect(screen.getAllByText("Critical").length).toBeGreaterThan(0)
    expect(screen.getByText("Critical · Due Soon")).toBeInTheDocument()
    expect(screen.queryByText("Healthy")).not.toBeInTheDocument()
    expect(screen.queryByText("At Risk")).not.toBeInTheDocument()
    expect(screen.queryByText(/Click once to select/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Click again to view transactions/)).not.toBeInTheDocument()
  })

  it("edits which categories appear in the pie chart", async () => {
    const user = userEvent.setup()
    window.localStorage.removeItem("cashboard_pie_hidden_v1")
    renderAt("/dashboard")
    expect(screen.queryByRole("button", { name: /lock dashboard layout/i })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /unlock dashboard layout/i })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Edit pie categories" }))
    expect(document.querySelector('[data-cat-id="cat-food"]')).toHaveAttribute("draggable", "true")
    await user.click(screen.getByRole("button", { name: "Hide Food from pie chart" }))
    expect(screen.getByRole("button", { name: "Show Food in pie chart" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Reset excluded" }))
    expect(screen.getByRole("button", { name: "Hide Food from pie chart" })).toBeInTheDocument()
  })

  it("shows net balance split into cash, investment, and loan in the sidebar", () => {
    renderAt("/dashboard")
    const mix = screen.getByLabelText("Net Balance mix")
    expect(within(mix).getByText("Net Balance")).toBeInTheDocument()
    expect(within(mix).getByText("HK$ 459,100")).toBeInTheDocument()
    expect(within(mix).getByText("Cash")).toBeInTheDocument()
    expect(within(mix).getByText("Investment")).toBeInTheDocument()
    expect(within(mix).getByText("Loan")).toBeInTheDocument()
    expect(within(mix).queryByText("HK$ 68,400")).not.toBeInTheDocument()
    expect(within(mix).queryByText("HK$ 424,000")).not.toBeInTheDocument()
    expect(within(mix).queryByText("-HK$ 43,300")).not.toBeInTheDocument()
    expect(screen.queryByText("CHK + SAV")).not.toBeInTheDocument()
  })

  it("has no currency switcher in settings or the sidebar", () => {
    renderAt("/settings")
    expect(screen.getByRole("heading", { name: "Profile" })).toBeInTheDocument()
    expect(screen.queryByLabelText(/base currency/i)).not.toBeInTheDocument()
    expect(screen.queryByText("HKD Base")).not.toBeInTheDocument()
    expect(screen.queryByText("Preview · HKD")).not.toBeInTheDocument()
  })

  it("quotes US holdings in USD on the investment page", () => {
    renderAt("/investment")
    expect(screen.getAllByText("US$ 548.60").length).toBeGreaterThan(0)
    expect(screen.getAllByText("US$ 142.80").length).toBeGreaterThan(0)
  })
})
