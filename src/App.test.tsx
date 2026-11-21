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
    expect(screen.getByLabelText("Password")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Enter CashBoard" }))
    expect(
      await screen.findByRole("heading", { name: "Dashboard" })
    ).toBeInTheDocument()
    expect(screen.getAllByText("Net Cash Flow").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Average Income").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Critical").length).toBeGreaterThan(0)
  })

  it("shows the six dashboard metrics without the old side panels", () => {
    renderAt("/dashboard")
    for (const label of [
      "Net Cash Flow",
      "Average Income",
      "Average Expense",
      "Total Assets",
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    }
    expect(screen.queryByText("Next Card Payment")).not.toBeInTheDocument()
    expect(screen.queryByText("Recent Transactions")).not.toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Income and expense" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Expense by category" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Credit timeline" })
    ).toBeInTheDocument()
    expect(screen.getByText("NOW")).toBeInTheDocument()
    expect(screen.getAllByText("Critical").length).toBeGreaterThan(0)
  })

  it("shows empty and loading dashboard states from the view query", () => {
    const { unmount } = renderAt("/dashboard?view=empty")
    expect(screen.getAllByText("No data yet").length).toBeGreaterThan(0)
    unmount()
    renderAt("/dashboard?view=loading")
    expect(screen.getAllByTestId("dashboard-skeleton").length).toBeGreaterThan(0)
  })
})
