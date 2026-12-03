import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { HashRouter, MemoryRouter } from "react-router"
import { describe, expect, it, vi } from "vitest"
import { LedgerRefreshButton } from "@/components/layout/LedgerRefreshButton.tsx"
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

  it("syncs the pie month when a combo month bar is selected", async () => {
    const user = userEvent.setup()
    renderAt("/dashboard")
    expect(screen.getByText("Nov 2026")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Show expenses for Oct 2026" }))
    expect(screen.getByText("Oct 2026")).toBeInTheDocument()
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
    const netAmount = within(mix).getByText("HK$ 459,100")
    expect(netAmount).toHaveClass("text-white")
    expect(netAmount).not.toHaveClass("text-accent-green")
    expect(within(mix).getByText("Cash")).toBeInTheDocument()
    expect(within(mix).getByText("Investment")).toBeInTheDocument()
    expect(within(mix).getByText("Loan")).toBeInTheDocument()
    expect(mix.querySelector(".bg-accent-blue")).toBeTruthy()
    expect(mix.querySelector(".bg-accent-cyan")).toBeFalsy()
    expect(within(mix).getAllByTitle("Cash: HK$ 68,400").length).toBeGreaterThan(0)
    expect(within(mix).getAllByTitle("Investment: HK$ 424,000").length).toBeGreaterThan(0)
    expect(within(mix).getAllByTitle("Loan: HK$ 43,300").length).toBeGreaterThan(0)
    expect(within(mix).queryByText("HK$ 68,400")).not.toBeInTheDocument()
    expect(within(mix).queryByText("HK$ 424,000")).not.toBeInTheDocument()
    expect(within(mix).queryByText("-HK$ 43,300")).not.toBeInTheDocument()
    expect(screen.queryByText("CHK + SAV")).not.toBeInTheDocument()
  })

  it("keeps settings preferences session-only when auth is off", async () => {
    const user = userEvent.setup()
    renderAt("/settings")
    const name = screen.getByLabelText("Display Name")
    await user.clear(name)
    await user.type(name, "Preview Person")
    await user.click(screen.getByRole("button", { name: "Save preferences" }))
    expect(screen.getByText("Preview session only — nothing is stored")).toBeInTheDocument()
    expect(screen.getByText("Preview Person")).toBeInTheDocument()
  })

  it("has no currency switcher in settings or the sidebar", () => {
    renderAt("/settings")
    expect(screen.getByRole("heading", { name: "Profile" })).toBeInTheDocument()
    expect(screen.queryByLabelText(/base currency/i)).not.toBeInTheDocument()
    expect(screen.queryByText("HKD Base")).not.toBeInTheDocument()
    expect(screen.queryByText("Preview · HKD")).not.toBeInTheDocument()
  })

  it("lets the user set a preview password on settings", async () => {
    const user = userEvent.setup()
    renderAt("/settings")
    expect(screen.getByRole("heading", { name: "Password" })).toBeInTheDocument()
    await user.type(screen.getByLabelText("New password"), "preview-pass")
    await user.type(screen.getByLabelText("Confirm new password"), "preview-other")
    await user.click(screen.getByRole("button", { name: "Update password" }))
    expect(screen.getByText("Passwords do not match")).toBeInTheDocument()
    await user.clear(screen.getByLabelText("Confirm new password"))
    await user.type(screen.getByLabelText("Confirm new password"), "preview-pass")
    await user.click(screen.getByRole("button", { name: "Update password" }))
    expect(screen.getByText("Password updated")).toBeInTheDocument()
    expect(screen.getByLabelText("New password")).toHaveValue("")
    expect(Object.keys(window.localStorage).some((key) => /pass/i.test(key))).toBe(false)
  })

  it("shows a login error when the preview password does not match", async () => {
    const user = userEvent.setup()
    renderAt("/settings")
    await user.type(screen.getByLabelText("New password"), "preview-pass")
    await user.type(screen.getByLabelText("Confirm new password"), "preview-pass")
    await user.click(screen.getByRole("button", { name: "Update password" }))
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: "Log out" }))
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Dev" }))
    await user.type(screen.getByLabelText(/email/i), "owen.pang@cashboard.hk")
    await user.type(screen.getByLabelText("Password"), "wrong-pass")
    await user.click(screen.getByRole("button", { name: "Enter CashBoard" }))
    expect(screen.getByText("Incorrect password")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument()
  })

  it("uses a Payment Method dropdown on add and edit", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")
    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    const addSelect = screen.getByRole("combobox", { name: "Payment Method" })
    expect(screen.queryByRole("textbox", { name: "Account / Source" })).not.toBeInTheDocument()
    expect(addSelect).toHaveDisplayValue("HSBC Red")
    expect(within(addSelect).getByRole("option", { name: "PayMe" })).toBeInTheDocument()
    expect(within(addSelect).getByRole("option", { name: "MOX" })).toBeInTheDocument()
    expect(within(addSelect).getByRole("option", { name: "Others" })).toBeInTheDocument()
    expect(within(addSelect).queryByRole("option", { name: "HSBC Checking" })).not.toBeInTheDocument()
    const categorySelect = screen.getByRole("combobox", { name: "Category" })
    expect(within(categorySelect).getByRole("option", { name: "IBKR Deposit" })).toBeInTheDocument()
    expect(within(categorySelect).getByRole("option", { name: "IBKR Withdrawal" })).toBeInTheDocument()
    expect(within(categorySelect).getByRole("option", { name: "Loan" })).toBeInTheDocument()
    expect(within(categorySelect).getByRole("option", { name: "Salary" })).toBeInTheDocument()
    expect(within(categorySelect).queryByRole("option", { name: "Income" })).not.toBeInTheDocument()
    expect(within(categorySelect).queryByRole("option", { name: "Investments" })).not.toBeInTheDocument()
    expect(within(categorySelect).queryByRole("option", { name: "Borrow Draw" })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cancel" }))

    await user.click(screen.getAllByText("Deliveroo & Specialty Coffee")[0]!)
    const editSelect = screen.getByRole("combobox", { name: "Payment Method" })
    expect(editSelect).toHaveDisplayValue("MOX")
    await user.selectOptions(editSelect, "PayMe")
    await user.click(screen.getByRole("button", { name: "Save Changes" }))
    expect(screen.getByText("Transaction Updated")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Undo" }))
  })

  it("keeps Others rows labeled Others, not Food, when that filter is on", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")
    await user.click(screen.getByRole("button", { name: "Others" }))
    expect(screen.getAllByText("Apple Store Causeway Bay Accessory").length).toBeGreaterThan(0)
    expect(screen.queryByText("Deliveroo & Specialty Coffee")).not.toBeInTheDocument()
    await user.click(screen.getAllByText("Apple Store Causeway Bay Accessory")[0]!)
    expect(screen.getByRole("combobox", { name: "Category" })).toHaveDisplayValue("Others")
    expect(screen.getByRole("combobox", { name: "Category" })).not.toHaveDisplayValue("Food")
  })

  it("clears page filters when opening a page from the menu or bubble", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")
    await user.click(screen.getByRole("button", { name: "Others" }))
    expect(screen.queryByText("Deliveroo & Specialty Coffee")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Others" })).toHaveAttribute("aria-pressed", "true")

    await user.click(
      within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", {
        name: "Transactions",
      })
    )
    expect(screen.getByRole("button", { name: "Others" })).toHaveAttribute("aria-pressed", "false")
    expect(screen.getAllByText("Deliveroo & Specialty Coffee").length).toBeGreaterThan(0)

    await user.click(screen.getByRole("button", { name: "Income" }))
    expect(screen.queryByText("Deliveroo & Specialty Coffee")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Transactions" }))
    expect(screen.getAllByText("Deliveroo & Specialty Coffee").length).toBeGreaterThan(0)
    expect(screen.getAllByText("October Salary Direct Credit").length).toBeGreaterThan(0)

    await user.click(
      within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", {
        name: "Dashboard",
      })
    )
    await user.click(screen.getByRole("button", { name: "Show expenses for Oct 2026" }))
    expect(screen.getByText("Oct 2026")).toBeInTheDocument()
    await user.click(
      within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", {
        name: "Dashboard",
      })
    )
    expect(screen.getByText("Nov 2026")).toBeInTheDocument()
  })

  it("shows the dummy transaction list without paging", () => {
    renderAt("/transactions")
    expect(screen.getByText(/Showing/)).toHaveTextContent("Showing 15 entries")
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument()
    expect(screen.getAllByText("Deliveroo & Specialty Coffee").length).toBeGreaterThan(0)
    expect(screen.getAllByText("October Salary Direct Credit").length).toBeGreaterThan(0)
    expect(screen.getAllByText("IBKR Deposit").length).toBeGreaterThan(0)
    expect(screen.queryByText("2800.HK & VOO Monthly ETF DCA")).not.toBeInTheDocument()
  })

  it("pins popup notices to the top-right and undoes a transaction update", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")
    const notices = screen.getByLabelText("Notices")
    expect(notices).toHaveClass("top-5", "right-5")
    expect(notices.className).not.toMatch(/\bbottom-/)

    await user.click(screen.getAllByText("Deliveroo & Specialty Coffee")[0]!)
    const description = screen.getByPlaceholderText("e.g., Specialty Coffee or Salary")
    await user.clear(description)
    await user.type(description, "Edited coffee run")
    await user.click(screen.getByRole("button", { name: "Save Changes" }))
    expect(screen.getByText("Transaction Updated")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument()
    expect(screen.getAllByText("Edited coffee run").length).toBeGreaterThan(0)
    await user.click(screen.getByRole("button", { name: "Undo" }))
    expect(screen.queryByText("Edited coffee run")).not.toBeInTheDocument()
    expect(screen.getAllByText("Deliveroo & Specialty Coffee").length).toBeGreaterThan(0)
  })

  it("accepts HKD cents on the billing card form", async () => {
    const user = userEvent.setup()
    renderAt("/billing")
    await user.click(screen.getByRole("button", { name: /Add New Card/ }))

    const creditLimit = screen.getByLabelText(/Credit Limit/)
    const maxBorrow = screen.getByLabelText(/Max Borrow/)
    const statementDue = screen.getByLabelText(/Statement Due/)
    const postCut = screen.getByLabelText(/Post-Cut Spent/)
    for (const input of [creditLimit, maxBorrow, statementDue, postCut]) {
      expect(input).toHaveAttribute("step", "0.01")
    }
    expect(creditLimit).toHaveAttribute("min", "1000")
    expect(maxBorrow).toHaveAttribute("min", "0")
    expect(statementDue).toHaveAttribute("min", "0")
    expect(postCut).toHaveAttribute("min", "0")

    await user.clear(screen.getByLabelText("Card Name"))
    await user.type(screen.getByLabelText("Card Name"), "Fixture Cent Card")
    await user.clear(creditLimit)
    await user.type(creditLimit, "1500.50")
    await user.clear(maxBorrow)
    await user.type(maxBorrow, "250.75")
    await user.clear(statementDue)
    await user.type(statementDue, "10.25")
    await user.clear(postCut)
    await user.type(postCut, "0.50")

    expect((creditLimit as HTMLInputElement).validity.stepMismatch).toBe(false)
    expect((creditLimit as HTMLInputElement).validity.valid).toBe(true)
    expect((maxBorrow as HTMLInputElement).validity.valid).toBe(true)
    expect((statementDue as HTMLInputElement).validity.valid).toBe(true)
    expect((postCut as HTMLInputElement).validity.valid).toBe(true)
    const limitInput = creditLimit as HTMLInputElement
    limitInput.value = "999.99"
    expect(limitInput.validity.rangeUnderflow).toBe(true)

    await user.clear(creditLimit)
    await user.type(creditLimit, "1500.50")
    await user.click(screen.getByRole("button", { name: "Add Card" }))
    expect(screen.getByText("Card Added")).toBeInTheDocument()
    expect(screen.getAllByText("Fixture Cent Card").length).toBeGreaterThan(0)

    await user.click(screen.getAllByRole("button", { name: "Edit" })[0]!)
    const editLimit = screen.getByLabelText(/Credit Limit/)
    expect(editLimit).toHaveAttribute("step", "0.01")
    expect(editLimit).toHaveAttribute("min", "500")
    await user.clear(editLimit)
    await user.type(editLimit, "500.01")
    expect((editLimit as HTMLInputElement).validity.valid).toBe(true)
    await user.clear(screen.getByLabelText(/Statement Due/))
    await user.type(screen.getByLabelText(/Statement Due/), "12.34")
    expect((screen.getByLabelText(/Statement Due/) as HTMLInputElement).validity.stepMismatch).toBe(false)
    await user.click(screen.getByRole("button", { name: "Update Card" }))
    expect(screen.getByText("Card Updated")).toBeInTheDocument()
  })

  it("keeps dummy billing events on a ±30 day timeline", () => {
    renderAt("/billing")
    expect(screen.queryByRole("heading", { name: "Upcoming & Recurring Bills" })).not.toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Credit Card Due, Borrow & Income Timeline" })).toBeInTheDocument()
    expect(screen.getByTitle("Oct 24")).toBeInTheDocument()
    expect(screen.getByTitle("Dec 23")).toBeInTheDocument()
    expect(screen.getByText("Nov 23")).toBeInTheDocument()
    expect(screen.getAllByTitle("Monthly Salary Direct Credit · +HK$ 58,000 (2026-11-28)").length).toBeGreaterThan(0)
    expect(screen.getByTitle("Statement Cut: 2026-11-20")).toBeInTheDocument()
    expect(screen.getByTitle("HSBC Red Payment Due · HK$ 12,580 (2026-11-26)")).toBeInTheDocument()
  })

  it("quotes US holdings in USD on the investment page", () => {
    renderAt("/investment")
    expect(screen.getAllByText("US$ 548.60").length).toBeGreaterThan(0)
    expect(screen.getAllByText("US$ 142.80").length).toBeGreaterThan(0)
  })

  it("renames a credit card from the edit form and leaves last 4 add-only", async () => {
    const user = userEvent.setup()
    renderAt("/billing")
    await user.click(screen.getByRole("button", { name: /Add New Card/ }))
    expect(screen.getByLabelText("Card Name")).toBeRequired()
    expect(screen.getByLabelText("Last 4")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cancel" }))

    const cards = screen.getByRole("heading", { name: "Credit Cards" }).closest("section")
    expect(cards).toBeTruthy()
    const section = within(cards as HTMLElement)
    await user.click(section.getAllByRole("button", { name: "Edit" })[0]!)
    const name = screen.getByLabelText("Card Name")
    expect(name).toBeRequired()
    expect(name).toHaveValue("HSBC Red")
    expect(screen.queryByLabelText("Last 4")).not.toBeInTheDocument()
    await user.clear(name)
    await user.type(name, "Fixture Renamed Card")
    await user.click(screen.getByRole("button", { name: "Update Card" }))
    expect(screen.getByText("Card Updated")).toBeInTheDocument()
    expect(section.getAllByText("Fixture Renamed Card").length).toBeGreaterThan(0)
    expect(section.queryByText("HSBC Red")).not.toBeInTheDocument()
    expect(section.getAllByText("•••• 4821").length).toBeGreaterThan(0)
  })

  it("reloads the preview ledger from the header without a document navigation", async () => {
    const user = userEvent.setup()
    const pushState = vi.spyOn(window.history, "pushState")
    const replaceState = vi.spyOn(window.history, "replaceState")
    renderAt("/billing")
    const banner = screen.getByRole("banner")
    const search = within(banner).getByRole("button", { name: /search/i })
    const refresh = within(banner).getByRole("button", { name: "Refresh ledger" })
    const account = within(banner).getByTitle("Account & Settings")
    expect(search.compareDocumentPosition(refresh) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(refresh.compareDocumentPosition(account) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(refresh).toBeEnabled()
    expect(refresh).toHaveAttribute("aria-busy", "false")

    const cards = screen.getByRole("heading", { name: "Credit Cards" }).closest("section")
    const section = within(cards as HTMLElement)
    await user.click(section.getAllByRole("button", { name: "Edit" })[0]!)
    const name = screen.getByLabelText("Card Name")
    await user.clear(name)
    await user.type(name, "Fixture Renamed Card")
    await user.click(screen.getByRole("button", { name: "Update Card" }))
    expect(section.getAllByText("Fixture Renamed Card").length).toBeGreaterThan(0)

    await user.click(refresh)
    expect(pushState).not.toHaveBeenCalled()
    expect(replaceState).not.toHaveBeenCalled()
    expect(window.location.pathname).not.toMatch(/\/billing$/)
    expect(screen.getByRole("heading", { name: "Billing" })).toBeInTheDocument()
    expect(section.queryByText("Fixture Renamed Card")).not.toBeInTheDocument()
    expect(section.getAllByText("HSBC Red").length).toBeGreaterThan(0)
    expect(refresh).toBeEnabled()
    pushState.mockRestore()
    replaceState.mockRestore()
  })

  it("disables the ledger refresh control while it is busy", async () => {
    const user = userEvent.setup()
    const onRefresh = vi.fn()
    const { rerender } = render(<LedgerRefreshButton busy onRefresh={onRefresh} />)
    const button = screen.getByRole("button", { name: "Refresh ledger" })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute("aria-busy", "true")
    expect(button.querySelector("svg")).toHaveClass("animate-spin")
    await user.click(button)
    expect(onRefresh).not.toHaveBeenCalled()
    rerender(<LedgerRefreshButton busy={false} onRefresh={onRefresh} />)
    await user.click(screen.getByRole("button", { name: "Refresh ledger" }))
    expect(onRefresh).toHaveBeenCalledOnce()
  })

  it("reads routes from the hash and navigates without a path document", async () => {
    window.history.replaceState(null, "", "/#/settings")
    const user = userEvent.setup()
    render(
      <HashRouter>
        <App />
      </HashRouter>
    )
    expect(await screen.findByRole("heading", { name: "Settings" })).toBeInTheDocument()
    await user.click(
      within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Billing" })
    )
    expect(await screen.findByRole("heading", { name: "Billing" })).toBeInTheDocument()
    expect(window.location.hash).toBe("#/billing")
    expect(window.location.pathname).not.toMatch(/\/billing$/)
    expect(window.location.hash).not.toContain("#/cashboard")
    window.history.replaceState(null, "", "/")
  })
})
