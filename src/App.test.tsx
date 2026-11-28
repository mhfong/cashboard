import { render, screen } from "@testing-library/react"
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
  })
})
