import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { HashRouter, MemoryRouter } from "react-router"
import { describe, expect, it, vi } from "vitest"
import { HeaderUndoButton } from "@/components/layout/HeaderUndoButton.tsx"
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
    expect(screen.getAllByText("Avg Monthly Saving").length).toBeGreaterThan(0)
    expect(screen.getAllByText("CRITICAL").length).toBeGreaterThan(0)
    expect(screen.getByText("Due Soon")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Toggle Normal or Critical/i })).not.toBeInTheDocument()
    expect(screen.queryByTitle(/Click to toggle Healthy/i)).not.toBeInTheDocument()
  })

  it("shows the six dashboard metrics without the old side panels", () => {
    renderAt("/dashboard")
    for (const label of [
      "Net Balance",
      "Cash Flow",
      "Total Debt",
      "Investment Balance",
      "Avg Monthly Saving",
      "Avg Monthly Expense",
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    }
    expect(screen.queryByText("Next Card Payment")).not.toBeInTheDocument()
    expect(screen.queryByText("Recent Transactions")).not.toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Monthly Income vs. Expense" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Category Breakdown & Expense Goals" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Savings & Expense Projection" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Financial Calendar" })
    ).toBeInTheDocument()
    expect(screen.getAllByText("CRITICAL").length).toBeGreaterThan(0)
    expect(screen.getByText("Due Soon")).toBeInTheDocument()
    expect(screen.queryByText("HEALTHY")).not.toBeInTheDocument()
    expect(screen.queryByText("At Risk")).not.toBeInTheDocument()
    expect(screen.queryByText(/Click once to select/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Click again to view transactions/)).not.toBeInTheDocument()

    const comboSection = screen.getByRole("heading", { name: "Monthly Income vs. Expense" }).closest("section") as HTMLElement
    const comboRangeToggle = within(comboSection).getByRole("group", { name: "Chart date range: Last 12M" })
    expect(within(comboRangeToggle).getByRole("button", { name: "Last 12M" })).toHaveAttribute("aria-pressed", "true")
    expect(within(comboRangeToggle).getByRole("button", { name: "YTD" })).toHaveAttribute("aria-pressed", "false")
    expect(within(comboRangeToggle).getByRole("button", { name: "All Time" })).toHaveAttribute("aria-pressed", "false")
    expect(within(comboSection).queryByRole("button", { name: /6M/ })).not.toBeInTheDocument()
    expect(within(comboSection).queryByRole("button", { name: /This Year/ })).not.toBeInTheDocument()
    expect(within(comboSection).getByRole("button", { name: "Expense" })).toBeInTheDocument()
    expect(within(comboSection).getByRole("button", { name: "Income" })).toBeInTheDocument()
    expect(within(comboSection).queryByRole("button", { name: "Monthly Expense" })).not.toBeInTheDocument()
    expect(within(comboSection).queryByRole("button", { name: "Monthly Income" })).not.toBeInTheDocument()
  })

  it("syncs the pie month when a combo month bar is selected", async () => {
    const user = userEvent.setup()
    renderAt("/dashboard")
    const catSection = screen.getByRole("heading", { name: /Category Breakdown/i }).closest("section")!
    expect(within(catSection).getByText("Nov 2026")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Show expenses for Oct 2026" }))
    expect(within(catSection).getByText("Oct 2026")).toBeInTheDocument()
  })

  it("edits which categories appear in the pie chart", async () => {
    const user = userEvent.setup()
    window.localStorage.removeItem("cashboard_pie_hidden_v2")
    renderAt("/dashboard")
    expect(screen.queryByRole("button", { name: /lock dashboard layout/i })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /unlock dashboard layout/i })).not.toBeInTheDocument()
    expect(document.querySelector('[data-cat-id="cat-loan"]')).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Edit pie categories" }))
    expect(document.querySelector('[data-cat-id="cat-loan"]')).toHaveClass("is-hidden-cat")
    expect(screen.getByRole("button", { name: "Show Loan in pie chart" })).toBeInTheDocument()
    expect(document.querySelector('[data-cat-id="cat-food"]')).toHaveClass("is-editing-reorder")

    // Touch/pointer drag on the grip handle reorders categories
    const foodGrip = screen.getByRole("button", { name: "Drag to reorder Food" })
    const cardsRow = document.querySelector('[data-cat-id="cat-cards"]') as HTMLElement
    const origElementFromPoint = document.elementFromPoint
    document.elementFromPoint = () => cardsRow
    try {
      fireEvent.pointerDown(foodGrip, { button: 0, pointerType: "touch", clientX: 20, clientY: 20 })
      fireEvent.pointerMove(window, { pointerType: "touch", clientX: 20, clientY: 90 })
      fireEvent.pointerUp(window, { pointerType: "touch", clientX: 20, clientY: 90 })
    } finally {
      document.elementFromPoint = origElementFromPoint
    }
    const orderedIds = Array.from(document.querySelectorAll("[data-cat-id]")).map((el) => el.getAttribute("data-cat-id"))
    expect(orderedIds.indexOf("cat-food")).toBeGreaterThan(orderedIds.indexOf("cat-cards"))

    await user.click(screen.getByRole("button", { name: "Hide Food from pie chart" }))
    expect(screen.getByRole("button", { name: "Show Food in pie chart" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Reset excluded" }))
    expect(screen.getByRole("button", { name: "Hide Food from pie chart" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Show Loan in pie chart" })).toBeInTheDocument()
  })

  it("shows net balance split into cash, investment, and loan in the sidebar", async () => {
    const user = userEvent.setup()
    renderAt("/dashboard")
    const mix = screen.getByLabelText("Net Balance mix")
    expect(within(mix).getByText("Net Balance")).toBeInTheDocument()
    const netAmount = within(mix).getByText("HK$ 459,100")
    expect(netAmount).toHaveClass("text-ink")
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

    const sidebar = mix.closest("aside") as HTMLElement
    expect(sidebar).toHaveClass("lg:sticky", "lg:top-0", "lg:self-start", "lg:w-[68px]")
    expect(sidebar).toHaveAttribute("data-sidebar-expanded", "false")
    expect(sidebar.parentElement).toHaveClass("overflow-x-clip")
    expect(sidebar.parentElement).not.toHaveClass("overflow-x-hidden")

    const expandBtn = within(sidebar).getByRole("button", { name: "Expand sidebar" })
    expect(expandBtn).toHaveAttribute("aria-expanded", "false")
    await user.click(expandBtn)
    expect(sidebar).toHaveClass("lg:w-[240px]")
    expect(sidebar).toHaveAttribute("data-sidebar-expanded", "true")
    const minimizeBtn = within(sidebar).getByRole("button", { name: "Minimize sidebar" })
    expect(minimizeBtn).toHaveAttribute("aria-expanded", "true")
    await user.click(minimizeBtn)
    expect(sidebar).toHaveClass("lg:w-[68px]")
    expect(sidebar).toHaveAttribute("data-sidebar-expanded", "false")

    await user.hover(within(mix).getByTestId("net-balance-bar"))
    const tip = screen.getByRole("tooltip")
    expect(within(tip).getByText("HK$ 68,400")).toBeInTheDocument()
    expect(within(tip).getByText("HK$ 424,000")).toBeInTheDocument()
    expect(within(tip).getByText("HK$ 43,300")).toBeInTheDocument()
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

  it("uses a themed Payment Method dropdown on add and edit", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")
    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    const dateInput = screen.getByLabelText("Date")
    await user.click(dateInput)
    const calDialog = screen.getByRole("dialog", { name: "Select Transaction Date" })
    expect(calDialog).toBeInTheDocument()
    await user.click(within(calDialog).getByRole("button", { name: "18" }))
    expect(dateInput).toHaveValue("2026-11-18")
    expect(screen.queryByRole("dialog", { name: "Select Transaction Date" })).not.toBeInTheDocument()

    const addSelect = screen.getByRole("button", { name: /^Payment Method:/ })
    expect(screen.queryByRole("textbox", { name: "Account / Source" })).not.toBeInTheDocument()
    expect(addSelect).toHaveAccessibleName("Payment Method: HSBC Red")
    await user.click(addSelect)
    const addMenu = screen.getByRole("listbox", { name: "Payment Method" })
    expect(within(addMenu).getByRole("option", { name: "PayMe" })).toBeInTheDocument()
    expect(within(addMenu).getByRole("option", { name: "MOX" })).toBeInTheDocument()
    expect(within(addMenu).getByRole("option", { name: "Cash" })).toBeInTheDocument()
    expect(within(addMenu).queryByRole("option", { name: "Others" })).not.toBeInTheDocument()
    expect(within(addMenu).queryByRole("option", { name: "IBKR" })).not.toBeInTheDocument()
    expect(within(addMenu).queryByRole("option", { name: "HSBC Checking" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /^Category:/ }))
    const categoryMenu = screen.getByRole("listbox", { name: "Category" })
    expect(categoryMenu.parentElement).toBe(document.body)
    expect(categoryMenu).toHaveClass("fixed")
    expect(categoryMenu).not.toHaveClass("max-h-56")
    expect(within(categoryMenu).getByRole("option", { name: "IBKR Deposit" })).toBeInTheDocument()
    expect(within(categoryMenu).getByRole("option", { name: "IBKR Withdrawal" })).toBeInTheDocument()
    expect(within(categoryMenu).getByRole("option", { name: "Loan" })).toBeInTheDocument()
    expect(within(categoryMenu).getByRole("option", { name: "Salary" })).toBeInTheDocument()
    expect(within(categoryMenu).queryByRole("option", { name: "Income" })).not.toBeInTheDocument()
    expect(within(categoryMenu).queryByRole("option", { name: "Investments" })).not.toBeInTheDocument()
    expect(within(categoryMenu).queryByRole("option", { name: "Borrow Draw" })).not.toBeInTheDocument()
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("listbox", { name: "Category" })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument()

    const categoryButton = screen.getByRole("button", { name: /^Category:/ })
    await user.click(categoryButton)
    await user.keyboard("t")
    expect(screen.getByRole("button", { name: "Category: Travel" })).toBeInTheDocument()
    await user.keyboard("t")
    expect(screen.getByRole("button", { name: "Category: Transport" })).toBeInTheDocument()
    await user.keyboard("t")
    expect(screen.getByRole("button", { name: "Category: Tax" })).toBeInTheDocument()
    await user.keyboard("{Enter}")
    expect(screen.queryByRole("listbox", { name: "Category" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /^Category:/ }))
    await user.keyboard("ibkr w")
    expect(screen.getByRole("button", { name: "Category: IBKR Withdrawal" })).toBeInTheDocument()
    await user.keyboard("{Escape}")

    const paymentButton = screen.getByRole("button", { name: /^Payment Method:/ })
    paymentButton.focus()
    await user.keyboard("m")
    expect(screen.getByRole("button", { name: "Payment Method: MOX" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Cancel" }))

    const filterMethod = screen.getByRole("button", { name: /^Filter by payment method:/ })
    filterMethod.focus()
    await user.keyboard("f")
    expect(screen.getByRole("button", { name: "Filter by payment method: FPS" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Clear all filters" }))

    await user.click(screen.getAllByText("Deliveroo & Specialty Coffee")[0]!)
    expect(screen.queryByRole("listbox", { name: "Matching descriptions" })).not.toBeInTheDocument()
    const editSelect = screen.getByRole("button", { name: /^Payment Method:/ })
    expect(editSelect).toHaveAccessibleName("Payment Method: MOX")
    await user.click(editSelect)
    await user.click(within(screen.getByRole("listbox", { name: "Payment Method" })).getByRole("option", { name: "PayMe" }))
    await user.click(screen.getByRole("button", { name: "Save Changes" }))
    expect(screen.getByText("Transaction Updated")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Undo" }))
  })

  it("previews description text and count while typing on add and edit transaction", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")
    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    const descInput = screen.getByLabelText("Description")
    await user.type(descInput, "Coffee")

    const preview = screen.getByRole("listbox", { name: "Matching descriptions" })
    expect(within(preview).getByText("Deliveroo & Specialty Coffee")).toBeInTheDocument()
    expect(within(preview).getByText("Food")).toBeInTheDocument()
    expect(within(preview).getByText("1 time")).toBeInTheDocument()
    expect(within(preview).queryByText("-HK$ 420.00")).not.toBeInTheDocument()
    expect(within(preview).queryByText(/2026-11-23/)).not.toBeInTheDocument()

    await user.click(within(preview).getByRole("option", { name: /Deliveroo & Specialty Coffee/ }))
    expect(screen.queryByRole("listbox", { name: "Matching descriptions" })).not.toBeInTheDocument()
    expect(descInput).toHaveValue("Deliveroo & Specialty Coffee")
    expect(screen.getByLabelText("Amount (HK$)")).toHaveValue("")
    expect(screen.getByRole("button", { name: "Category: Food" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Payment Method: HSBC Red" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cancel" }))

    await user.click(screen.getAllByText("Mox High-Yield Savings Interest")[0]!)
    const editDesc = screen.getByLabelText("Description")
    await user.clear(editDesc)
    await user.type(editDesc, "Salary")
    const editPreview = screen.getByRole("listbox", { name: "Matching descriptions" })
    expect(within(editPreview).getByText("Monthly Salary Direct Credit")).toBeInTheDocument()
    expect(within(editPreview).getByText("October Salary Direct Credit")).toBeInTheDocument()
    await user.click(within(editPreview).getByRole("option", { name: /Monthly Salary Direct Credit/ }))
    expect(screen.getByRole("button", { name: "Category: Salary" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Payment Method: MOX" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cancel" }))
  })

  it("keeps Others rows labeled Others, not Food, when that filter is on", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")
    await user.click(screen.getByRole("button", { name: "Others" }))
    expect(screen.getAllByText("Apple Store Causeway Bay Accessory").length).toBeGreaterThan(0)
    expect(screen.queryByText("Deliveroo & Specialty Coffee")).not.toBeInTheDocument()
    await user.click(screen.getAllByText("Apple Store Causeway Bay Accessory")[0]!)
    expect(screen.getByRole("button", { name: /^Category:/ })).toHaveAccessibleName("Category: Others")
    expect(screen.getByRole("button", { name: /^Category:/ })).not.toHaveAccessibleName("Category: Food")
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

    const flowToggle = screen.getByRole("group", { name: /^Filter by flow:/ })
    await user.click(within(flowToggle).getByRole("button", { name: "Income" }))
    expect(flowToggle).toHaveAccessibleName("Filter by flow: Income")
    expect(screen.queryByText("Deliveroo & Specialty Coffee")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Transactions" }))
    expect(screen.getAllByText("Deliveroo & Specialty Coffee").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Monthly Salary Direct Credit").length).toBeGreaterThan(0)

    await user.click(
      within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", {
        name: "Dashboard",
      })
    )
    await user.click(screen.getByRole("button", { name: "Show expenses for Oct 2026" }))
    const catSection = screen.getByRole("heading", { name: /Category Breakdown/i }).closest("section")!
    expect(within(catSection).getByText("Oct 2026")).toBeInTheDocument()
    await user.click(
      within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", {
        name: "Dashboard",
      })
    )
    expect(within(screen.getByRole("heading", { name: /Category Breakdown/i }).closest("section")!).getByText("Nov 2026")).toBeInTheDocument()
  })

  it("shows the last 30 days window by default and expands by 30 days", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")
    expect(screen.queryByRole("group", { name: /^Filter by range:/ })).not.toBeInTheDocument()
    expect(screen.getByText("Last 30d")).toBeInTheDocument()
    expect(screen.getByText(/Showing/)).toHaveTextContent("Showing 13 of 15 entries")
    expect(screen.queryByText("October Salary Direct Credit")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Load 30 more days" }))
    expect(screen.getByText("Last 60d")).toBeInTheDocument()
    expect(screen.getByText(/Showing/)).toHaveTextContent("Showing 15 entries")
    expect(screen.getByText("All 15 entries loaded")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Load 30 more days" })).not.toBeInTheDocument()
    expect(screen.getAllByText("Deliveroo & Specialty Coffee").length).toBeGreaterThan(0)
    expect(screen.getAllByText("October Salary Direct Credit").length).toBeGreaterThan(0)
    expect(screen.getAllByText("IBKR Deposit").length).toBeGreaterThan(0)
    expect(screen.queryByText("2800.HK & VOO Monthly ETF DCA")).not.toBeInTheDocument()
  })

  it("pins popup notices to the top-right below the header and undoes a transaction update", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")
    const notices = screen.getByLabelText("Notices")
    expect(notices).toHaveClass("top-[74px]", "right-5")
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

  it("keeps dummy billing events on a ±60 day timeline and only shows Borrow after a Loan transaction", async () => {
    const user = userEvent.setup()
    renderAt("/billing")
    expect(screen.queryByRole("heading", { name: "Upcoming & Recurring Bills" })).not.toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Credit Card Due, Borrow & Income Timeline" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^Filter timeline events/ })).not.toBeInTheDocument()
    expect(screen.getByTitle("Sep 24")).toBeInTheDocument()
    expect(screen.getByTitle("Jan 22")).toBeInTheDocument()
    expect(screen.getByText("Nov 23")).toBeInTheDocument()
    expect(within(document.getElementById("timeline-section") as HTMLElement).getByTestId("timeline-today-line")).toBeInTheDocument()
    expect(screen.getAllByTitle("Monthly Income (2026-10-28)").length).toBeGreaterThan(0)
    expect(screen.getAllByTitle("Monthly Income (2026-11-27)").length).toBeGreaterThan(0)
    expect(screen.getAllByTitle("Monthly Income (2026-12-28)").length).toBeGreaterThan(0)
    expect(screen.queryByTestId("timeline-regular-line")).not.toBeInTheDocument()
    const incomeLegendBtn = screen.getByRole("button", { name: "Income" })
    expect(screen.queryByText("Income (28th)")).not.toBeInTheDocument()
    await user.click(incomeLegendBtn)
    const incomeDialog = screen.getByRole("dialog", { name: "Set monthly income day" })
    const dayInput = within(incomeDialog).getByLabelText("Income day of month")
    await user.clear(dayInput)
    await user.type(dayInput, "15")
    await user.click(within(incomeDialog).getByRole("button", { name: "Apply" }))
    expect(screen.getAllByTitle("Monthly Income (2026-11-13)").length).toBeGreaterThan(0) // Nov 15 Sun -> Fri Nov 13
    expect(screen.getByTitle("Statement Cut: 2026-11-20")).toBeInTheDocument()
    expect(screen.getByTitle("Next Statement Cut: 2026-12-20")).toBeInTheDocument()
    expect(screen.getAllByTitle("Next Statement (From 2026-12-21)").length).toBeGreaterThan(0)
    expect(screen.getByTitle("Nov 20")).toHaveStyle({ width: "28px" })
    expect(screen.getByTitle("Nov 26")).toHaveStyle({ width: "86px" })
    expect(screen.getByTitle("HSBC Red Payment Due · HK$ 12,580 (2026-11-26)")).toBeInTheDocument()
    expect(screen.getByTitle("HSBC Red Next Statement Due · HK$ 2,270 (2026-12-26)")).toBeInTheDocument()
    const timeline = document.getElementById("timeline-section") as HTMLElement
    expect(within(timeline).queryByTitle(/Borrow/)).not.toBeInTheDocument()

    await user.click(screen.getAllByRole("button", { name: "Borrow" })[0]!)
    expect(within(timeline).getByTitle("Payme Max Borrow Cash · HK$ 18,000 (2026-11-23)")).toBeInTheDocument()

    await user.click(within(screen.getByRole("banner")).getByRole("button", { name: "Undo last change" }))
    expect(within(timeline).queryByTitle(/Borrow/)).not.toBeInTheDocument()

    // User can add and remove regular Home & Bill expenses on any chosen day of month
    await user.click(within(timeline).getByRole("button", { name: "Schedule Expense" }))
    const regDialog = screen.getByRole("dialog", { name: "Regular Expenses" })
    expect(regDialog.closest("#timeline-section")).toBeNull()
    expect(within(regDialog).queryByRole("button", { name: /^Reuse expense history/ })).not.toBeInTheDocument()

    // Expenses with <= 3 occurrences (like 1-time Rent) must NOT appear in fast-fill preview
    const regDescInput = within(regDialog).getByLabelText("Description")
    await user.type(regDescInput, "Rent")
    expect(screen.queryByRole("listbox", { name: "Matching descriptions" })).not.toBeInTheDocument()

    // Dragging text selection from inside a modal input out onto the backdrop must NOT close it
    await user.pointer([
      { keys: "[MouseLeft>]", target: regDescInput },
      { target: regDialog.parentElement as HTMLElement },
      { keys: "[/MouseLeft]", target: regDialog.parentElement as HTMLElement },
    ])
    expect(screen.getByRole("dialog", { name: "Regular Expenses" })).toBeInTheDocument()

    await user.click(within(regDialog).getByRole("button", { name: /^Regular expense category/ }))
    await user.click(within(screen.getByRole("listbox", { name: "Regular expense category" })).getByRole("option", { name: "Home" }))
    await user.clear(within(regDialog).getByLabelText("Regular expense day of month"))
    await user.type(within(regDialog).getByLabelText("Regular expense day of month"), "29")
    await user.clear(regDescInput)
    await user.type(regDescInput, "Family Allowance")
    await user.clear(within(regDialog).getByLabelText("Regular expense amount"))
    await user.type(within(regDialog).getByLabelText("Regular expense amount"), "5000")
    await user.click(within(regDialog).getByRole("button", { name: "Add Regular Expense" }))
    expect(within(regDialog).getByText("Family Allowance")).toBeInTheDocument()
    await user.click(within(regDialog).getByRole("button", { name: "Done" }))

    expect(within(timeline).getAllByTestId("timeline-regular-line").length).toBeGreaterThan(0)
    expect(within(timeline).getAllByTitle(/Family Allowance/).length).toBeGreaterThan(0)
    const comingSection = within(timeline).getByLabelText("Coming Events")
    expect(within(comingSection).getByText("HSBC Red statement payment due")).toBeInTheDocument()
    expect(within(comingSection).getByText("Monthly income credited")).toBeInTheDocument()
    expect(within(comingSection).getByText("Family Allowance")).toBeInTheDocument()
    expect(within(comingSection).queryByText(/\(FPS\)/)).not.toBeInTheDocument()

    // Edit and remove the scheduled regular expense
    await user.click(within(timeline).getByRole("button", { name: "Schedule Expense" }))
    const regDialog2 = screen.getByRole("dialog", { name: "Regular Expenses" })
    await user.click(within(regDialog2).getByRole("button", { name: "Edit Family Allowance" }))
    await user.clear(within(regDialog2).getByLabelText("Regular expense amount"))
    await user.type(within(regDialog2).getByLabelText("Regular expense amount"), "5500")
    await user.click(within(regDialog2).getByRole("button", { name: "Save Changes" }))
    expect(within(regDialog2).getByText(/-HK\$\s*5,500\.00/)).toBeInTheDocument()
    await user.click(within(regDialog2).getByRole("button", { name: "Remove Family Allowance" }))
    await user.click(within(regDialog2).getByRole("button", { name: "Done" }))
    expect(within(timeline).queryByTestId("timeline-regular-line")).not.toBeInTheDocument()
    expect(within(comingSection).queryByText("Family Allowance (FPS)")).not.toBeInTheDocument()

    // Fast-fill preview includes Home/Bills expenses with > 3 occurrences (4+ times)
    await user.click(within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Transactions" }))
    for (let i = 1; i <= 4; i += 1) {
      await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
      await user.clear(screen.getByLabelText("Date"))
      await user.type(screen.getByLabelText("Date"), `2026-11-1${i}`)
      await user.type(screen.getByLabelText("Amount (HK$)"), "398")
      await user.type(screen.getByLabelText("Description"), "HKBN Fiber")
      await user.click(screen.getByRole("button", { name: /^Category/ }))
      await user.click(within(screen.getByRole("listbox", { name: "Category" })).getByRole("option", { name: "Bills" }))
      await user.click(screen.getByRole("button", { name: "Add Transaction" }))
    }
    await user.click(within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Billing" }))
    const timelineAfter = document.getElementById("timeline-section") as HTMLElement
    await user.click(within(timelineAfter).getByRole("button", { name: "Schedule Expense" }))
    const regDialog3 = screen.getByRole("dialog", { name: "Regular Expenses" })
    const desc3 = within(regDialog3).getByLabelText("Description")
    await user.type(desc3, "HKBN")
    const suggestMenu = screen.getByRole("listbox", { name: "Matching descriptions" })
    await user.click(within(suggestMenu).getByRole("option", { name: /HKBN Fiber/ }))
    expect((desc3 as HTMLInputElement).value).toBe("HKBN Fiber")
    expect((within(regDialog3).getByLabelText("Regular expense day of month") as HTMLInputElement).value).toBe("14")
    expect((within(regDialog3).getByLabelText("Regular expense amount") as HTMLInputElement).value).toBe("398.00")
    expect(within(regDialog3).getByRole("button", { name: /^Regular expense category/ })).toHaveTextContent("Bills")
    await user.click(within(regDialog3).getByRole("button", { name: "Done" }))
  })

  it("enforces credit-card Pending vs non-card Paid status and settles via Pay Due with a Paid timeline window", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")

    // Add a before-statement HSBC Red expense (must be Pending, no manual Status dropdown)
    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    expect(screen.queryByRole("button", { name: /^Status:/ })).not.toBeInTheDocument()
    expect(screen.getByLabelText("Status: Pending")).toBeInTheDocument()
    await user.clear(screen.getByLabelText("Date"))
    await user.type(screen.getByLabelText("Date"), "2026-11-18")
    await user.type(screen.getByLabelText("Amount (HK$)"), "300")
    await user.type(screen.getByLabelText("Description"), "Pre-Cut HSBC Test")
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))

    // Add a non-credit-card expense (FPS must automatically be Paid)
    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    await user.click(screen.getByRole("button", { name: /^Payment Method:/ }))
    await user.click(within(screen.getByRole("listbox", { name: "Payment Method" })).getByRole("option", { name: "FPS" }))
    expect(screen.getByLabelText("Status: Paid")).toBeInTheDocument()
    await user.type(screen.getByLabelText("Amount (HK$)"), "150")
    await user.type(screen.getByLabelText("Description"), "FPS Auto Paid Test")
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))

    const table = screen.getByRole("table")
    const preCutRow = within(table).getByText("Pre-Cut HSBC Test").closest("tr") as HTMLElement
    const fpsRow = within(table).getByText("FPS Auto Paid Test").closest("tr") as HTMLElement
    expect(within(preCutRow).getByText("Pending")).toBeInTheDocument()
    expect(within(fpsRow).getByText("Paid")).toBeInTheDocument()

    // Navigate to Billing and click Pay Due on HSBC Red (statementDate 2026-11-20, dueDate 2026-11-26)
    await user.click(within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Billing" }))
    await user.click(screen.getAllByRole("button", { name: "Pay Due" })[0]!)

    const timeline = document.getElementById("timeline-section") as HTMLElement
    expect(within(timeline).getByTitle("HSBC Red Statement Paid · HK$ 12,580 (2026-11-23)")).toBeInTheDocument()
    expect(within(timeline).getByTitle("Statement Cut: 2026-12-20")).toBeInTheDocument()
    expect(within(timeline).getByTitle("Next Statement Cut: 2027-01-20")).toBeInTheDocument()
    expect(within(timeline).getByTitle("HSBC Red Payment Due · HK$ 2,270 (2026-12-26)")).toBeInTheDocument()

    // Verify Transactions: no Statement Settlement row added; pre-cut became Paid, post-cut (Nov 22) stays Pending
    await user.click(within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Transactions" }))
    const updatedTable = screen.getByRole("table")
    expect(within(updatedTable).queryByText("HSBC Red Statement Settlement")).not.toBeInTheDocument()
    const settledPreCut = within(updatedTable).getByText("Pre-Cut HSBC Test").closest("tr") as HTMLElement
    const postCutFlight = within(updatedTable).getByText("Cathay Pacific Flight Booking (HKG-NRT)").closest("tr") as HTMLElement
    expect(within(settledPreCut).getByText("Paid")).toBeInTheDocument()
    expect(within(postCutFlight).getByText("Pending")).toBeInTheDocument()
  })

  it("disables Pay Due when available cash is below the card's before-statement due", async () => {
    const user = userEvent.setup()
    renderAt("/billing")

    const payButtons = screen.getAllByRole("button", { name: "Pay Due" })
    expect(payButtons[0]).toBeEnabled()

    // Raise HSBC Red's Statement Due above dummy totalCash (HK$ 248,500)
    await user.click(screen.getAllByRole("button", { name: "Edit" })[0]!)
    const stmtInput = screen.getByLabelText(/Statement Due/)
    await user.clear(stmtInput)
    await user.type(stmtInput, "300000")
    await user.click(screen.getByRole("button", { name: "Update Card" }))

    const disabledPayDue = screen.getAllByRole("button", { name: "Pay Due" })[0]!
    expect(disabledPayDue).toBeDisabled()
    expect(screen.queryByRole("button", { name: /Pay Now/ })).not.toBeInTheDocument()

    // Hovering disabled Pay Due shows main reason and bullet point explaining shortfall against Saving Account (HK$ 65,000)
    await user.hover(disabledPayDue.parentElement as HTMLElement)
    const payTip = screen.getByRole("tooltip")
    expect(within(payTip).getByText("Insufficient Cash")).toBeInTheDocument()
    expect(within(payTip).getByText("Short HK$ 235,000")).toBeInTheDocument()
    await user.unhover(disabledPayDue.parentElement as HTMLElement)

    // Remaining credit is now negative (< maxBorrow 18,000), so Borrow is also disabled with preview
    const disabledBorrow = screen.getAllByRole("button", { name: "Borrow" })[0]!
    expect(disabledBorrow).toBeDisabled()
    await user.hover(disabledBorrow.parentElement as HTMLElement)
    const borrowTip = screen.getByRole("tooltip")
    expect(within(borrowTip).getByText("Borrow Locked")).toBeInTheDocument()
    expect(within(borrowTip).getByText(/Credit low/)).toBeInTheDocument()
  })

  it("allows Borrow in a new month even when previous month borrow is still Pending, then locks 1/1 for the current month", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")

    // Add a previous-month Pending Loan on HSBC Red (2026-10-15) while today is 2026-11-23
    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    await user.clear(screen.getByLabelText("Date"))
    await user.type(screen.getByLabelText("Date"), "2026-10-15")
    await user.type(screen.getByLabelText("Amount (HK$)"), "5000")
    await user.type(screen.getByLabelText("Description"), "Payme Max Borrow Cash")
    await user.click(screen.getByRole("button", { name: /^Category:/ }))
    await user.click(within(screen.getByRole("listbox", { name: "Category" })).getByRole("option", { name: "Loan" }))
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))

    await user.click(within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Billing" }))
    const hsbcBorrow = screen.getAllByRole("button", { name: "Borrow" })[0]!
    expect(hsbcBorrow).toBeEnabled()

    // Borrowing in November locks Borrow for the rest of November (1/1)
    await user.click(hsbcBorrow)
    const lockedBorrow = screen.getByRole("button", { name: "Borrowed" })
    expect(lockedBorrow).toBeDisabled()
    await user.hover(lockedBorrow.parentElement as HTMLElement)
    const tip = screen.getByRole("tooltip")
    expect(within(tip).getByText("Borrow Locked")).toBeInTheDocument()
    expect(within(tip).getByText("Used 1/1 (2026-11-23)")).toBeInTheDocument()
  })

  it("adds a newly created credit card name to payment method dropdowns automatically", async () => {
    const user = userEvent.setup()
    renderAt("/billing")

    await user.click(screen.getByRole("button", { name: /Add New Card/ }))
    await user.type(screen.getByLabelText("Card Name"), "Citi Cash Back")
    await user.click(screen.getByRole("button", { name: "Add Card" }))
    expect(screen.getByText("Card Added")).toBeInTheDocument()

    await user.click(within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Transactions" }))
    await user.click(screen.getByRole("button", { name: /^Filter by payment method:/ }))
    expect(within(screen.getByRole("listbox", { name: "Filter by payment method" })).getByRole("option", { name: "Citi Cash Back" })).toBeInTheDocument()
    await user.keyboard("{Escape}")

    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    await user.click(screen.getByRole("button", { name: /^Payment Method:/ }))
    await user.click(within(screen.getByRole("listbox", { name: "Payment Method" })).getByRole("option", { name: "Citi Cash Back" }))
    expect(screen.getByRole("button", { name: "Payment Method: Citi Cash Back" })).toBeInTheDocument()
    expect(screen.getByLabelText("Status: Pending")).toBeInTheDocument()
  })

  it("quotes US holdings in USD on the investment page", () => {
    renderAt("/investment")
    expect(screen.getAllByText("US$ 548.60").length).toBeGreaterThan(0)
    expect(screen.getAllByText("US$ 142.80").length).toBeGreaterThan(0)
  })

  it("renames a credit card from the edit form without last 4", async () => {
    const user = userEvent.setup()
    renderAt("/billing")
    await user.click(screen.getByRole("button", { name: /Add New Card/ }))
    expect(screen.getByLabelText("Card Name")).toBeRequired()
    expect(screen.queryByLabelText("Last 4")).not.toBeInTheDocument()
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
  })

  it("expands a credit card transaction log showing before and after statement entries", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")

    // Add a post-statement Pending transaction on HSBC Red (statementDate is 2026-11-20)
    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    const dateInput = screen.getByLabelText("Date")
    await user.clear(dateInput)
    await user.type(dateInput, "2026-11-22")
    await user.type(screen.getByLabelText(/Amount \(HK\$\)/), "320")
    await user.type(screen.getByLabelText("Description"), "Post-Cut Sushi Bar")
    await user.click(screen.getByRole("button", { name: /^Payment Method:/ }))
    await user.click(within(screen.getByRole("listbox", { name: "Payment Method" })).getByRole("option", { name: "HSBC Red" }))
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))

    await user.click(within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Billing" }))
    const toggleBtn = screen.getByRole("button", { name: "Toggle HSBC Red transaction log" })
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false")
    await user.click(toggleBtn)
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true")
    expect(screen.queryByRole("heading", { name: /Edit HSBC Red/ })).not.toBeInTheDocument()

    const card = toggleBtn.closest(".billing-card-item") as HTMLElement
    const beforeHeading = within(card).getByText("Before Statement (≤ 2026-11-20)")
    const afterHeading = within(card).getByText("After Statement (> 2026-11-20)")
    expect(beforeHeading).toBeInTheDocument()
    expect(afterHeading).toBeInTheDocument()
    expect(afterHeading.compareDocumentPosition(beforeHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(card).getAllByText("2026-11-22")).toHaveLength(2)
    expect(within(card).getByText("Post-Cut Sushi Bar")).toBeInTheDocument()
    expect(within(card).getByText("-HK$ 320.00")).toBeInTheDocument()
    expect(within(card).getByText("Cathay Pacific Flight Booking (HKG-NRT)")).toBeInTheDocument()
    expect(within(card).getByText("-HK$ 6,200.00")).toBeInTheDocument()
    expect(within(card).getByText("HK$ 0.00")).toBeInTheDocument()
    expect(within(card).queryByText("Matched")).not.toBeInTheDocument()
  })

  it("undoes pay due and borrow actions from the header undo button without navigation", async () => {
    const user = userEvent.setup()
    const pushState = vi.spyOn(window.history, "pushState")
    const replaceState = vi.spyOn(window.history, "replaceState")
    renderAt("/billing")
    const banner = screen.getByRole("banner")
    const eye = within(banner).getByRole("button", { name: "Hide $ values" })
    const undo = within(banner).getByRole("button", { name: "Undo last change" })
    const account = within(banner).getByTitle("Account & Settings")
    expect(eye.compareDocumentPosition(undo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(undo.compareDocumentPosition(account) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(undo).toBeDisabled()

    await user.click(screen.getAllByRole("button", { name: "Pay Due" })[0]!)
    expect(undo).toBeEnabled()
    expect(undo).toHaveAttribute("title", "Undo Statement Paid")

    await user.click(screen.getAllByRole("button", { name: "Borrow" })[0]!)
    expect(undo).toHaveAttribute("title", "Undo Borrow Completed")
    expect(screen.getByText("Borrowed")).toBeInTheDocument()
    const timeline = document.getElementById("timeline-section") as HTMLElement
    expect(within(timeline).getByTitle("Nov 23")).toHaveStyle({ width: "172px" })
    expect(within(timeline).getByTitle("HSBC Red Statement Paid · HK$ 12,580 (2026-11-23)")).toBeInTheDocument()
    expect(within(timeline).getByTitle("Payme Max Borrow Cash · HK$ 18,000 (2026-11-23)")).toBeInTheDocument()

    await user.click(undo)
    expect(screen.queryByText("Borrowed")).not.toBeInTheDocument()
    expect(undo).toHaveAttribute("title", "Undo Statement Paid")

    await user.click(undo)
    expect(undo).toBeDisabled()
    expect(pushState).not.toHaveBeenCalled()
    expect(replaceState).not.toHaveBeenCalled()
    pushState.mockRestore()
    replaceState.mockRestore()
  })

  it("undoes transaction add, modify, and delete changes from the header undo button", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")
    const undo = within(screen.getByRole("banner")).getByRole("button", { name: "Undo last change" })
    expect(undo).toBeDisabled()

    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    await user.type(screen.getByLabelText(/Amount/i), "88")
    await user.type(screen.getByPlaceholderText("e.g., Specialty Coffee or Salary"), "Fixture Undo Added")
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))
    const table = screen.getByRole("table")
    expect(within(table).getByText("Fixture Undo Added")).toBeInTheDocument()
    expect(undo).toBeEnabled()

    await user.click(within(table).getByText("Fixture Undo Added"))
    const desc = screen.getByPlaceholderText("e.g., Specialty Coffee or Salary")
    await user.clear(desc)
    await user.type(desc, "Fixture Undo Edited")
    await user.click(screen.getByRole("button", { name: "Save Changes" }))
    expect(within(table).getByText("Fixture Undo Edited")).toBeInTheDocument()

    const editedRow = within(table).getByText("Fixture Undo Edited").closest("tr")
    expect(editedRow).toBeTruthy()
    await user.click(within(editedRow as HTMLElement).getByRole("button", { name: "Delete transaction" }))
    expect(within(table).queryByText("Fixture Undo Edited")).not.toBeInTheDocument()

    await user.click(undo)
    expect(within(table).getByText("Fixture Undo Edited")).toBeInTheDocument()

    await user.click(undo)
    expect(within(table).queryByText("Fixture Undo Edited")).not.toBeInTheDocument()
    expect(within(table).getByText("Fixture Undo Added")).toBeInTheDocument()

    await user.click(undo)
    expect(within(table).queryByText("Fixture Undo Added")).not.toBeInTheDocument()
    expect(undo).toBeDisabled()
  })

  it("disables the header undo control when nothing can be undone", async () => {
    const user = userEvent.setup()
    const onUndo = vi.fn()
    const { rerender } = render(<HeaderUndoButton canUndo={false} label={null} onUndo={onUndo} />)
    const button = screen.getByRole("button", { name: "Undo last change" })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute("title", "Nothing to undo")
    await user.click(button)
    expect(onUndo).not.toHaveBeenCalled()
    rerender(<HeaderUndoButton canUndo label="Transaction Added" onUndo={onUndo} />)
    const enabled = screen.getByRole("button", { name: "Undo last change" })
    expect(enabled).toHaveAttribute("title", "Undo Transaction Added")
    await user.click(enabled)
    expect(onUndo).toHaveBeenCalledOnce()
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

  it("records borrow draws as Pending Loan expenses and adds them to Total Debt, Loan, and Cash Flow immediately", async () => {
    const user = userEvent.setup()
    renderAt("/billing")
    await user.click(screen.getAllByRole("button", { name: "Borrow" })[0]!)
    await user.click(
      within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Transactions" })
    )
    const table = await screen.findByRole("table")
    const borrowRow = within(table).getByText("Payme Max Borrow Cash").closest("tr")
    expect(borrowRow).toBeTruthy()
    expect(within(borrowRow as HTMLElement).getByTitle("Loan")).toBeInTheDocument()
    expect(within(borrowRow as HTMLElement).getByText("Pending")).toBeInTheDocument()
    expect(within(borrowRow as HTMLElement).getByText(/-HK\$\s*18,000\.00/)).toBeInTheDocument()

    await user.click(
      within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Dashboard" })
    )
    const kpiSection = await screen.findByLabelText("KPI Cards")
    expect(within(kpiSection).getByText("Total Debt")).toBeInTheDocument()
    expect(within(kpiSection).getByText("HK$ 51,300")).toBeInTheDocument()
    expect(within(kpiSection).getByText("Loan HK$ 18,000")).toBeInTheDocument()
    expect(within(kpiSection).getByText("HK$ 86,400")).toBeInTheDocument()
    const calendar = document.getElementById("financial-calendar-section")
    expect(calendar).toBeTruthy()
    expect(within(calendar as HTMLElement).queryByText("Payme Max Borrow Cash")).not.toBeInTheDocument()
  })

  it("excludes deposit, withdrawal, and loan transactions from Financial Calendar", async () => {
    const user = userEvent.setup()
    renderAt("/dashboard")
    const calendar = document.getElementById("financial-calendar-section") as HTMLElement
    await user.click(within(calendar).getByRole("button", { name: /^16$/ }))
    expect(within(calendar).queryByText("IBKR Deposit")).not.toBeInTheDocument()
    expect(within(calendar).getByText("No expenses or scheduled events on this day.")).toBeInTheDocument()
  })

  it("does not show spend ranking badges on income days in Financial Calendar", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")

    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    const dateInput = screen.getByLabelText("Date")
    await user.clear(dateInput)
    await user.type(dateInput, "2026-11-15")
    await user.type(screen.getByLabelText(/Amount \(HK\$\)/), "9000")
    await user.type(screen.getByLabelText("Description"), "Payday Splurge")
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))

    await user.click(
      within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Dashboard" })
    )
    const calendar = document.getElementById("financial-calendar-section") as HTMLElement
    const paydayCell = within(calendar).getByRole("button", { name: /^15\b/ })
    expect(paydayCell).toHaveTextContent("+$58k")
    expect(paydayCell).not.toHaveTextContent("#1")
    expect(paydayCell).not.toHaveTextContent("#2")
    expect(paydayCell).not.toHaveTextContent("#3")
  })

  it("shows all toggle values, filters payment methods via dropdown, and clears all filters from the icon button", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")
    const table = screen.getByRole("table")
    expect(within(table).getByText("Cathay Pacific Flight Booking (HKG-NRT)")).toBeInTheDocument()
    expect(within(table).getByText("CitySuper & Omakase Dinner")).toBeInTheDocument()

    const clearBtn = screen.getByRole("button", { name: "Clear all filters" })
    expect(clearBtn).toBeDisabled()

    expect(screen.queryByRole("group", { name: /^Filter by range:/ })).not.toBeInTheDocument()
    expect(screen.getByText("Last 30d")).toBeInTheDocument()
    expect(within(table).getByText("K11 Musea Cinema & Concert Tickets")).toBeInTheDocument()
    expect(within(table).queryByText("Autumn Japan JR Pass & Hotel Deposit")).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Load 30 more days" }))
    expect(screen.getByText("Last 60d")).toBeInTheDocument()
    expect(clearBtn).toBeDisabled()
    expect(within(table).getByText("Autumn Japan JR Pass & Hotel Deposit")).toBeInTheDocument()

    const statusToggle = screen.getByRole("group", { name: /^Filter by status:/ })
    expect(statusToggle).toHaveTextContent("All")
    expect(statusToggle).toHaveTextContent("Pending")
    expect(statusToggle).toHaveTextContent("Paid")

    await user.click(within(statusToggle).getByRole("button", { name: "Paid" }))
    expect(statusToggle).toHaveAccessibleName("Filter by status: Paid")
    expect(clearBtn).toBeEnabled()
    expect(within(table).getByText("CitySuper & Omakase Dinner")).toBeInTheDocument()
    expect(within(table).queryByText("Cathay Pacific Flight Booking (HKG-NRT)")).not.toBeInTheDocument()

    await user.click(within(statusToggle).getByRole("button", { name: "Pending" }))
    expect(statusToggle).toHaveAccessibleName("Filter by status: Pending")
    expect(within(table).getByText("Cathay Pacific Flight Booking (HKG-NRT)")).toBeInTheDocument()
    expect(within(table).queryByText("CitySuper & Omakase Dinner")).not.toBeInTheDocument()
    expect(within(table).queryByText("Monthly Salary Direct Credit")).not.toBeInTheDocument()

    await user.click(within(statusToggle).getByRole("button", { name: "All" }))
    expect(statusToggle).toHaveAccessibleName("Filter by status: All")
    expect(clearBtn).toBeDisabled()

    const methodButton = screen.getByRole("button", { name: /^Filter by payment method:/ })
    expect(methodButton).toHaveAccessibleName("Filter by payment method: All Methods")
    await user.click(methodButton)
    const methodList = screen.getByRole("listbox", { name: "Filter by payment method" })
    await user.click(within(methodList).getByRole("option", { name: "SC Mastercard" }))
    expect(methodButton).toHaveAccessibleName("Filter by payment method: SC Mastercard")
    expect(clearBtn).toBeEnabled()
    expect(within(table).getByText("Pokemon TCG Booster Box (PSA Grading)")).toBeInTheDocument()
    expect(within(table).queryByText("CitySuper & Omakase Dinner")).not.toBeInTheDocument()

    await user.click(clearBtn)
    expect(methodButton).toHaveAccessibleName("Filter by payment method: All Methods")
    expect(clearBtn).toBeDisabled()
    expect(within(table).getByText("CitySuper & Omakase Dinner")).toBeInTheDocument()
    expect(within(table).getByText("Pokemon TCG Booster Box (PSA Grading)")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Pick date" }))
    const dateDialog = screen.getByRole("dialog", { name: "Select Transaction Date or Range" })
    expect(dateDialog).toBeInTheDocument()
    await user.click(within(dateDialog).getByRole("button", { name: "3" }))
    await user.click(within(dateDialog).getByRole("button", { name: "12" }))
    expect(within(dateDialog).getByRole("button", { name: "3" })).toHaveAttribute("data-selected", "true")
    expect(within(dateDialog).getByRole("button", { name: "12" })).toHaveAttribute("data-selected", "true")
    expect(within(dateDialog).getByRole("button", { name: "7" })).toHaveAttribute("data-in-range", "true")
    expect(within(dateDialog).getByRole("button", { name: "2" })).not.toHaveAttribute("data-in-range")
    await user.click(within(dateDialog).getByRole("button", { name: "Clear" }))
    await user.click(screen.getByRole("button", { name: "Pick date" }))
    await user.click(screen.getByRole("heading", { name: "Transactions", level: 2 }))
    expect(screen.queryByRole("dialog", { name: "Select Transaction Date or Range" })).not.toBeInTheDocument()

    expect(screen.getByText("Last 30d")).toBeInTheDocument()
    const searchInput = screen.getByRole("searchbox", { name: "Search transactions" })
    await user.type(searchInput, "October")
    expect(screen.queryByText(/Last \d+d/)).not.toBeInTheDocument()
    expect(within(screen.getByRole("table")).getByText("October Salary Direct Credit")).toBeInTheDocument()
  })

  it("calculates simple +-*/ formulas in the Amount (HK$) field", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")

    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    const amountInput = screen.getByLabelText(/Amount \(HK\$\)/)
    await user.type(amountInput, "88+92+110")
    expect(screen.getByText("= 290.00")).toBeInTheDocument()

    await user.tab()
    expect(amountInput).toHaveValue("290")

    await user.type(screen.getByLabelText("Description"), "Group Lunch Split")
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))
    expect(screen.getByText("Transaction Added")).toBeInTheDocument()
    expect(within(screen.getByRole("table")).getByText("-HK$ 290.00")).toBeInTheDocument()
  })

  it("opens the Add Transaction modal pre-filled with today's date from the row copy button", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")

    const table = screen.getByRole("table")
    const targetRow = within(table).getByText("Deliveroo & Specialty Coffee").closest("tr")
    expect(targetRow).not.toBeNull()
    const copyBtn = within(targetRow as HTMLElement).getByRole("button", { name: "Copy transaction to today" })
    await user.click(copyBtn)

    expect(screen.getByRole("heading", { name: "Add Transaction" })).toBeInTheDocument()
    expect(screen.getByLabelText("Date")).toHaveValue("2026-11-23")
    expect(screen.getByLabelText(/Amount \(HK\$\)/)).toHaveValue("420")
    expect(screen.getByLabelText("Description")).toHaveValue("Deliveroo & Specialty Coffee")
    expect(within(table).getAllByText("Deliveroo & Specialty Coffee")).toHaveLength(1)

    await user.click(screen.getByRole("button", { name: "Add Transaction" }))
    expect(screen.getByText("Transaction Added")).toBeInTheDocument()
    expect(within(table).getAllByText("Deliveroo & Specialty Coffee")).toHaveLength(2)
  })

  it("cycles dashboard chart toggles cleanly from the same button", async () => {
    const user = userEvent.setup()
    renderAt("/dashboard")
    const centerVal = screen.getByTestId("donut-center-value")
    const totalSize = Number.parseFloat(centerVal.style.fontSize)
    expect(totalSize).toBeGreaterThanOrEqual(11)
    expect(totalSize).toBeLessThanOrEqual(22)

    await user.click(screen.getByRole("button", { name: "Breakdown view: Expense" }))
    expect(screen.getByRole("button", { name: "Breakdown view: Income" })).toBeInTheDocument()
    const breakdownSection = screen.getByRole("heading", { name: "Income Breakdown" }).closest("section") as HTMLElement
    expect(within(breakdownSection).getByText("NOV26 INCOME")).toBeInTheDocument()
    expect(within(breakdownSection).getByText("Salary")).toBeInTheDocument()
    await user.click(within(breakdownSection).getByRole("button", { name: "Previous Month" }))
    expect(within(breakdownSection).getByText("OCT26 INCOME")).toBeInTheDocument()
    expect(within(breakdownSection).getByTestId("donut-center-value")).toHaveTextContent("HK$ 56,400")
    await user.click(within(breakdownSection).getByRole("button", { name: "Next Month" }))
    expect(within(breakdownSection).getByText("NOV26 INCOME")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Breakdown view: Income" }))
    expect(screen.getByRole("button", { name: "Breakdown view: Expense" })).toBeInTheDocument()

    const comboRangeGroup = screen.getByRole("group", { name: "Chart date range: Last 12M" })
    await user.click(within(comboRangeGroup).getByRole("button", { name: "YTD" }))
    expect(screen.getByRole("group", { name: "Chart date range: YTD" })).toBeInTheDocument()
    await user.click(within(comboRangeGroup).getByRole("button", { name: "All Time" }))
    expect(screen.getByRole("group", { name: "Chart date range: All Time" })).toBeInTheDocument()
    await user.click(within(comboRangeGroup).getByRole("button", { name: "Last 12M" }))
    expect(screen.getByRole("group", { name: "Chart date range: Last 12M" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Chart shape: Donut" }))
    expect(screen.getByRole("button", { name: "Chart shape: Treemap" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Chart shape: Treemap" }))
    expect(screen.getByRole("button", { name: "Chart shape: Donut" })).toBeInTheDocument()
  })

  it("schedules user-configured Regular Expenses into Pending to Confirm and adds them to the ledger on confirm", async () => {
    const user = userEvent.setup()
    renderAt("/billing")

    // Add a regular Bill on Day 10 via the Timeline manager
    const timeline = document.getElementById("timeline-section") as HTMLElement
    const fabMenu = screen.getByLabelText("Quick Page Navigation")
    expect(within(fabMenu).queryByTestId("fab-menu-noti-dot")).not.toBeInTheDocument()
    expect(within(fabMenu).queryByTestId("transactions-pending-badge")).not.toBeInTheDocument()

    await user.click(within(timeline).getByRole("button", { name: "Schedule Expense" }))
    const regDialog = screen.getByRole("dialog", { name: "Regular Expenses" })
    await user.clear(within(regDialog).getByLabelText("Regular expense day of month"))
    await user.type(within(regDialog).getByLabelText("Regular expense day of month"), "10")
    await user.type(within(regDialog).getByLabelText("Description"), "clubsim")
    await user.type(within(regDialog).getByLabelText("Regular expense amount"), "88")
    await user.click(within(regDialog).getByRole("button", { name: "Add Regular Expense" }))
    await user.click(within(regDialog).getByRole("button", { name: "Done" }))

    // Bubble menu shows outer notification dot and Transactions bubble pending count (1)
    expect(within(fabMenu).getByTestId("fab-menu-noti-dot")).toBeInTheDocument()
    expect(within(fabMenu).getByTestId("transactions-pending-badge")).toHaveTextContent("1")

    // Navigate to Transactions: clubsim is scheduled for 2026-11-10 (since dummy todayISO is 2026-11-23 >= 10)
    await user.click(within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Transactions" }))
    const pendingSection = screen.getByRole("region", { name: "Pending to Confirm" })
    expect(within(pendingSection).getByText("clubsim")).toBeInTheDocument()
    expect(within(pendingSection).getByText("Bills · 10th")).toBeInTheDocument()
    expect(within(pendingSection).getByText("2026-11-10")).toBeInTheDocument()

    await user.click(within(pendingSection).getByRole("button", { name: "Confirm clubsim" }))
    expect(within(pendingSection).queryByText("clubsim")).not.toBeInTheDocument()
    expect(within(screen.getByRole("table")).getByText("clubsim")).toBeInTheDocument()
    expect(within(fabMenu).queryByTestId("fab-menu-noti-dot")).not.toBeInTheDocument()
    expect(within(fabMenu).queryByTestId("transactions-pending-badge")).not.toBeInTheDocument()
  })

  it("replaces Search with a persistent Hide Amounts eye toggle and shows Back to Top on scroll", async () => {
    const user = userEvent.setup()
    window.localStorage.removeItem("cashboard_hide_amounts_v1:local")
    renderAt("/transactions")

    expect(screen.queryByText("Search...")).not.toBeInTheDocument()
    const eyeBtn = screen.getByRole("button", { name: "Hide $ values" })
    await user.click(eyeBtn)
    expect(screen.getByRole("button", { name: "Show $ values" })).toBeInTheDocument()
    expect(screen.getAllByText(/HK\$ •••••/).length).toBeGreaterThan(0)
    expect(window.localStorage.getItem("cashboard_hide_amounts_v1:local")).toBe("1")

    await user.click(screen.getByRole("button", { name: "Show $ values" }))
    expect(screen.queryByText(/HK\$ •••••/)).not.toBeInTheDocument()
    expect(window.localStorage.getItem("cashboard_hide_amounts_v1:local")).toBe("0")

    expect(screen.queryByRole("button", { name: "Back to top" })).not.toBeInTheDocument()
    const scrollToSpy = vi.fn()
    Object.defineProperty(window, "scrollTo", { value: scrollToSpy, configurable: true })
    Object.defineProperty(window, "scrollY", { value: 400, configurable: true })
    window.dispatchEvent(new Event("scroll"))
    const topBtn = await screen.findByRole("button", { name: "Back to top" })
    await user.click(topBtn)
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: "smooth" })
  })

  it("supports Ctrl/Cmd+Z to undo and Shift+Ctrl/Cmd+Z to redo across Windows and Mac", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")

    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    await user.type(screen.getByLabelText("Amount (HK$)"), "55")
    await user.type(screen.getByLabelText("Description"), "Shortcut Undo Coffee")
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))
    expect(within(screen.getByRole("table")).getByText("Shortcut Undo Coffee")).toBeInTheDocument()

    // Windows Ctrl+Z undoes
    fireEvent.keyDown(window, { key: "z", ctrlKey: true })
    expect(within(screen.getByRole("table")).queryByText("Shortcut Undo Coffee")).not.toBeInTheDocument()

    // Mac Shift+Cmd+Z redoes
    fireEvent.keyDown(window, { key: "Z", metaKey: true, shiftKey: true })
    expect(within(screen.getByRole("table")).getByText("Shortcut Undo Coffee")).toBeInTheDocument()

    // Mac Cmd+Z undoes again
    fireEvent.keyDown(window, { key: "z", metaKey: true })
    expect(within(screen.getByRole("table")).queryByText("Shortcut Undo Coffee")).not.toBeInTheDocument()

    // Windows Shift+Ctrl+Z redoes again
    fireEvent.keyDown(window, { key: "z", ctrlKey: true, shiftKey: true })
    expect(within(screen.getByRole("table")).getByText("Shortcut Undo Coffee")).toBeInTheDocument()
  })

  it("manages 4 Cash Pools on Billing and enforces Real Cash, PayMe auto top-up, and Octopus AAVS", async () => {
    const user = userEvent.setup()
    renderAt("/billing")

    const poolsSection = screen.getByRole("region", { name: "Cash Pools" })
    const creditHeading = screen.getByRole("heading", { name: "Credit Cards" })
    expect(Boolean(poolsSection.compareDocumentPosition(creditHeading) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)

    expect(within(poolsSection).getByText("Saving Account")).toBeInTheDocument()
    expect(within(poolsSection).getByText("Octopus Card")).toBeInTheDocument()
    expect(within(poolsSection).getByText("PayMe Wallet")).toBeInTheDocument()
    expect(within(poolsSection).getByText("Real Cash")).toBeInTheDocument()
    expect(within(poolsSection).getByText("HK$ 68,400.00")).toBeInTheDocument()

    // Transfer HK$ 500 from Saving Account to Real Cash (total Cash Flow stays HK$ 68,400.00)
    await user.click(within(poolsSection).getByRole("button", { name: "Withdraw Cash" }))
    await user.type(screen.getByLabelText(/Transfer Amount/), "500")
    await user.click(screen.getByRole("button", { name: "Confirm Transfer" }))
    expect(within(poolsSection).getByText("HK$ 64,500.00")).toBeInTheDocument()
    expect(within(poolsSection).getByText("HK$ 2,000.00")).toBeInTheDocument()
    expect(within(poolsSection).getByText("HK$ 68,400.00")).toBeInTheDocument()

    // Switch to Transactions via menu resets scroll to top; Real Cash expense above HK$ 2,000 must be blocked
    const scrollSpy = vi.spyOn(window, "scrollTo")
    await user.click(within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Transactions" }))
    expect(scrollSpy).toHaveBeenCalledWith({ top: 0, left: 0 })
    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    await user.click(screen.getByRole("button", { name: /^Payment Method:/ }))
    await user.click(within(screen.getByRole("listbox", { name: "Payment Method" })).getByRole("option", { name: "Cash" }))
    await user.type(screen.getByLabelText("Amount (HK$)"), "2500")
    await user.type(screen.getByLabelText("Description"), "Too Much Cash")
    expect(screen.getByRole("alert")).toHaveTextContent(/Insufficient Real Cash/)
    expect(screen.getByRole("button", { name: "Add Transaction" })).toBeDisabled()

    // Switch to PayMe: HK$ 2,000 exceeds HK$ 1,500 PayMe -> auto top-up HK$ 500 from Saving with no extra tx
    await user.click(screen.getByRole("button", { name: /^Payment Method:/ }))
    await user.click(within(screen.getByRole("listbox", { name: "Payment Method" })).getByRole("option", { name: "PayMe" }))
    await user.clear(screen.getByLabelText("Amount (HK$)"))
    await user.type(screen.getByLabelText("Amount (HK$)"), "2000")
    await user.clear(screen.getByLabelText("Description"))
    await user.type(screen.getByLabelText("Description"), "PayMe Dinner")
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))

    // Add Octopus expense HK$ 600 (> HK$ 400 Octopus) -> triggers HK$ 500 AAVS on HSBC Red (excluded from chart)
    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    await user.click(screen.getByRole("button", { name: /^Payment Method:/ }))
    await user.click(within(screen.getByRole("listbox", { name: "Payment Method" })).getByRole("option", { name: "Octopus" }))
    await user.type(screen.getByLabelText("Amount (HK$)"), "600")
    await user.type(screen.getByLabelText("Description"), "Octopus Big Spend")
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))

    const table = screen.getByRole("table")
    expect(within(table).getByText("Octopus Big Spend")).toBeInTheDocument()
    expect(within(table).getByText("Octopus Auto Add Value")).toBeInTheDocument()

    // Return to Billing and verify exact updated pool balances:
    // Saving = 64,500 - 500 (PayMe shortfall) = 64,000
    // PayMe = 0
    // Octopus = 400 + 500 - 600 = 300
    // Real Cash = 2,000
    // Total = 66,300
    await user.click(within(screen.getByRole("navigation", { name: "Main Navigation" })).getByRole("link", { name: "Billing" }))
    const updatedPools = screen.getByRole("region", { name: "Cash Pools" })
    expect(within(updatedPools).getByText("HK$ 64,000.00")).toBeInTheDocument()
    expect(within(updatedPools).getByText("HK$ 300.00")).toBeInTheDocument()
    expect(within(updatedPools).getByText("HK$ 0.00")).toBeInTheDocument()
    expect(within(updatedPools).getByText("HK$ 2,000.00")).toBeInTheDocument()
    expect(within(updatedPools).getByText("HK$ 66,300.00")).toBeInTheDocument()

    // Expand pool logs and verify inter-pool entries + AAVS appear
    await user.click(within(updatedPools).getByRole("button", { name: "Toggle Saving Account transaction log" }))
    expect(within(updatedPools).getByText("Transfer to Real Cash")).toBeInTheDocument()
    expect(within(updatedPools).getByText("PayMe Auto Top-up")).toBeInTheDocument()

    await user.click(within(updatedPools).getByRole("button", { name: "Toggle Octopus Card transaction log" }))
    expect(within(updatedPools).getByText("Octopus Big Spend")).toBeInTheDocument()
    expect(within(updatedPools).getByText("Octopus Auto Add Value (HSBC Red)")).toBeInTheDocument()

    await user.click(within(updatedPools).getByRole("button", { name: "Toggle Real Cash transaction log" }))
    expect(within(updatedPools).getByText("Transfer from Saving Account")).toBeInTheDocument()
  })

  it("manages Fixed vs Goal & Limit categories and updates Savings & Expense Projection", async () => {
    const user = userEvent.setup()
    window.localStorage.removeItem("cashboard_budget_plan_v1:local")
    renderAt("/dashboard")

    // Fixed categories (Home, Bills, Transport, Tax) show Fixed badge and never trigger warn/crit rows
    const homeRow = document.querySelector('[data-cat-id="cat-home"]') as HTMLElement
    const transportRow = document.querySelector('[data-cat-id="cat-transport"]') as HTMLElement
    expect(within(homeRow).getByText("Fixed")).toBeInTheDocument()
    expect(within(transportRow).getByText("Fixed")).toBeInTheDocument()
    expect(homeRow).not.toHaveClass("threshold-row-warn", "threshold-row-crit")
    expect(transportRow).not.toHaveClass("threshold-row-warn", "threshold-row-crit")

    // Food (spent 7,140 > limit 6,500) starts critical
    const foodRow = document.querySelector('[data-cat-id="cat-food"]') as HTMLElement
    expect(foodRow).toHaveClass("threshold-row-crit")

    // Open Goals & Limits modal: lower Min Monthly Saving to 16500 to unlock room, then raise Food Goal to 7500, Limit to 8500
    await user.click(screen.getByRole("button", { name: "Configure expense goals and limits" }))
    const dialog = screen.getByRole("dialog", { name: "Expense Goals, Limits & Projection Plan" })
    const minSaving = within(dialog).getByLabelText("Min monthly saving")
    await user.clear(minSaving)
    await user.type(minSaving, "16500")
    const foodGoal = within(dialog).getByLabelText("Food goal")
    const foodLimit = within(dialog).getByLabelText("Food limit")
    await user.clear(foodLimit)
    await user.type(foodLimit, "8500")
    await user.clear(foodGoal)
    await user.type(foodGoal, "7500")
    await user.click(within(dialog).getByRole("button", { name: "Save Plan" }))

    expect(screen.getByText("Goals & Limits Saved")).toBeInTheDocument()
    expect(document.querySelector('[data-cat-id="cat-food"]')).not.toHaveClass("threshold-row-crit")

    // Toggle SavingsProjection horizon to 12M and basis to Cash Balance
    const projSection = screen.getByRole("region", { name: "Savings and Expense Projection" })
    await user.click(within(projSection).getByRole("button", { name: "12M" }))
    expect(within(projSection).getByText("12M Cumulative Saving")).toBeInTheDocument()
    await user.click(within(projSection).getByRole("button", { name: /Projection basis/ }))
    expect(within(projSection).getByText("12M Cash Forecast")).toBeInTheDocument()

    // ComboChart always shows the Forecast indicator without a toggle button
    const comboSection = screen.getByRole("heading", { name: "Monthly Income vs. Expense" }).closest("section") as HTMLElement
    expect(within(comboSection).queryByRole("button", { name: /\+2M Forecast/i })).not.toBeInTheDocument()
    expect(within(comboSection).getByText("Forecast")).toBeInTheDocument()
  })

  it("allocates exact HK$ max caps from a Min Monthly Saving floor and locks other categories when pool is used up", async () => {
    const user = userEvent.setup()
    window.localStorage.removeItem("cashboard_budget_plan_v1:local")
    renderAt("/dashboard")

    await user.click(screen.getByRole("button", { name: "Configure expense goals and limits" }))
    const dialog = screen.getByRole("dialog", { name: "Expense Goals, Limits & Projection Plan" })

    // Default dummy plan starts perfectly balanced at HK$ 18,550 min monthly saving (HK$ 0 left)
    const poolBadge = within(dialog).getByTestId("pool-remaining-badge")
    expect(poolBadge).toHaveTextContent("Balanced · HK$ 0 left")

    // When max pool is completely used, other categories cannot add anymore via stepper, slider, or typing
    expect(within(dialog).getByRole("button", { name: "Increase Travel max by 100" })).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText("Travel limit"), { target: { value: "4000" } })
    expect(within(dialog).getByLabelText("Travel limit")).toHaveValue(3500)
    expect(within(dialog).getByText(/Max pool used/)).toBeInTheDocument()

    // Zero out Gambling (500 -> 0) and give that 500 to Travel (3500 -> 4000): Gambling is now locked out at 0 (Pool full)
    fireEvent.change(within(dialog).getByLabelText("Gambling max slider"), { target: { value: "0" } })
    expect(poolBadge).toHaveTextContent("HK$ 500 left to distribute")
    fireEvent.change(within(dialog).getByLabelText("Travel max slider"), { target: { value: "4000" } })
    expect(poolBadge).toHaveTextContent("Balanced · HK$ 0 left")
    expect(within(dialog).getByLabelText("Gambling max slider")).toBeDisabled()
    expect(within(dialog).getByLabelText("Gambling limit")).toBeDisabled()
    expect(within(dialog).getByText("Pool full")).toBeInTheDocument()

    // Raise Min Monthly Saving from 18550 -> 21500 (+2,950) -> over pool blocks Save until Scale to Fit
    const minSavingInput = within(dialog).getByLabelText("Min monthly saving")
    await user.clear(minSavingInput)
    await user.type(minSavingInput, "21500")
    expect(poolBadge).toHaveTextContent("Over pool by HK$ 2,950")
    expect(within(dialog).getByRole("button", { name: "Save Plan" })).toBeDisabled()

    // Lock Food so Scale to Fit preserves Food's cap while trimming unlocked categories in 100-HK$ units
    await user.click(within(dialog).getByRole("button", { name: "Lock Food" }))
    await user.click(within(dialog).getByRole("button", { name: "Scale to Fit" }))
    expect(within(dialog).getByLabelText("Food limit")).toHaveValue(6500)
    expect(within(dialog).getByRole("button", { name: "Save Plan" })).toBeEnabled()

    // Decrease Travel max by 100 via stepper -> frees up at least HK$ 100 in pool, then sweep to Min Monthly Saving
    await user.click(within(dialog).getByRole("button", { name: "Decrease Travel max by 100" }))
    await user.click(within(dialog).getByRole("button", { name: /\+HK\$ \d+ → Min Saving/ }))
    expect(Number((minSavingInput as HTMLInputElement).value) % 100).toBe(0)

    await user.click(within(dialog).getByRole("button", { name: "Save Plan" }))
    const projSection = screen.getByRole("region", { name: "Savings and Expense Projection" })
    expect(within(projSection).getByText(/Min floor: HK\$ 21,600\/mo/)).toBeInTheDocument()
  })

  it("enforces minimum unit of 100 and strips decimal points when setting goals", async () => {
    const user = userEvent.setup()
    window.localStorage.removeItem("cashboard_budget_plan_v1:local")
    renderAt("/dashboard")

    await user.click(screen.getByRole("button", { name: "Configure expense goals and limits" }))
    const dialog = screen.getByRole("dialog", { name: "Expense Goals, Limits & Projection Plan" })

    const minSavingInput = within(dialog).getByLabelText("Min monthly saving") as HTMLInputElement
    fireEvent.change(minSavingInput, { target: { value: "16456.78" } })
    expect(minSavingInput.value).toBe("16456")
    fireEvent.blur(minSavingInput)
    expect(minSavingInput.value).toBe("16500")

    const foodGoalInput = within(dialog).getByLabelText("Food goal") as HTMLInputElement
    fireEvent.change(foodGoalInput, { target: { value: "5123.45" } })
    expect(foodGoalInput.value).toBe("5123")
    fireEvent.blur(foodGoalInput)
    expect(foodGoalInput.value).toBe("5100")

    const foodLimitInput = within(dialog).getByLabelText("Food limit") as HTMLInputElement
    fireEvent.change(foodLimitInput, { target: { value: "6260.99" } })
    expect(foodLimitInput.value).toBe("6260")
    fireEvent.blur(foodLimitInput)
    expect(foodLimitInput.value).toBe("6300")
  })

  it("applies 3-month goal rollover by default and lets user toggle it off per category", async () => {
    const user = userEvent.setup()
    window.localStorage.removeItem("cashboard_budget_plan_v1:local")
    renderAt("/dashboard")

    const cardsRow = document.querySelector('[data-cat-id="cat-cards"]') as HTMLElement
    expect(within(cardsRow).getByText(/\+HK\$ 750 3M rollover/)).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Configure expense goals and limits" }))
    const dialog = screen.getByRole("dialog", { name: "Expense Goals, Limits & Projection Plan" })
    const rollBtn = within(dialog).getByRole("button", { name: "Cycle Card Collecting rollover window" })
    expect(rollBtn).toHaveTextContent("Roll 3M")
    // Cycle 3M -> 6M -> Off
    await user.click(rollBtn)
    expect(rollBtn).toHaveTextContent("Roll 6M")
    await user.click(rollBtn)
    expect(rollBtn).toHaveTextContent("Roll Off")

    await user.click(within(dialog).getByRole("button", { name: "Save Plan" }))
    expect(within(document.querySelector('[data-cat-id="cat-cards"]') as HTMLElement).queryByText(/rollover/)).not.toBeInTheDocument()
  })

  it("drags and reorders a category card after moving past the 6px threshold in edit mode", async () => {
    const user = userEvent.setup()
    window.localStorage.removeItem("cashboard_cat_order_v1")
    renderAt("/dashboard")

    await user.click(screen.getByRole("button", { name: "Edit pie categories" }))

    const foodCard = document.querySelector('[data-cat-id="cat-food"]') as HTMLElement
    const travelCard = document.querySelector('[data-cat-id="cat-travel"]') as HTMLElement
    expect(foodCard).toBeInTheDocument()
    expect(travelCard).toBeInTheDocument()

    // Small movement (< 6px) does not start drag
    fireEvent.pointerDown(foodCard, { button: 0, pointerType: "mouse", clientX: 10, clientY: 10 })
    fireEvent.pointerMove(window, { pointerType: "mouse", clientX: 12, clientY: 12 })
    expect(foodCard).not.toHaveClass("cat-dragging")
    fireEvent.pointerUp(window)

    // Drag >= 6px over Travel and release to reorder
    const origElementFromPoint = document.elementFromPoint
    document.elementFromPoint = vi.fn(() => travelCard)
    try {
      fireEvent.pointerDown(foodCard, { button: 0, pointerType: "mouse", clientX: 10, clientY: 10 })
      fireEvent.pointerMove(window, { pointerType: "mouse", clientX: 10, clientY: 120 })
      expect(foodCard).toHaveClass("cat-dragging")
      expect(travelCard).toHaveClass("cat-drag-over")

      fireEvent.pointerUp(window)
      const orderedIds = [...document.querySelectorAll("[data-cat-id]")].map((el) =>
        el.getAttribute("data-cat-id")
      )
      // Direct interchange: Food (index 0) and Travel (index 2) swap places while Card Collecting stays at index 1
      expect(orderedIds.slice(0, 3)).toEqual(["cat-travel", "cat-cards", "cat-food"])
    } finally {
      document.elementFromPoint = origElementFromPoint
    }

    // Arrow buttons interchange adjacent categories while Hide/Unhide stays available
    await user.click(screen.getByRole("button", { name: "Move Travel later" }))
    const afterArrow = [...document.querySelectorAll("[data-cat-id]")].map((el) =>
      el.getAttribute("data-cat-id")
    )
    expect(afterArrow.slice(0, 3)).toEqual(["cat-cards", "cat-travel", "cat-food"])
    expect(screen.getByRole("button", { name: "Hide Food from pie chart" })).toBeInTheDocument()
  })

  it("opens the transaction detail drawer from Dashboard Financial Calendar and allows quick-add globally", async () => {
    const user = userEvent.setup()
    renderAt("/dashboard")

    const calendar = document.getElementById("financial-calendar-section") as HTMLElement
    await user.click(within(calendar).getByRole("button", { name: /Deliveroo & Specialty Coffee/ }))
    const drawer = screen.getByRole("dialog", { name: "Transaction Details" })
    expect(drawer).toBeInTheDocument()
    expect(within(drawer).getByText("Deliveroo & Specialty Coffee")).toBeInTheDocument()

    await user.click(within(drawer).getByRole("button", { name: "Edit Transaction" }))
    expect(screen.getByRole("heading", { name: "Edit Transaction" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cancel" }))

    // Menu bubble is always visible on desktop & mobile, while Add New Transaction FAB only appears on Transactions
    const fabMenuRoot = screen.getByLabelText("Quick Page Navigation")
    expect(fabMenuRoot.className).not.toMatch(/\b(?:sm|md|lg|xl):hidden\b/)
    expect(screen.queryByRole("button", { name: "Add New Transaction" })).not.toBeInTheDocument()

    // Navigate to Transactions and verify the Add New Transaction FAB appears and works
    await user.click(screen.getByRole("link", { name: "Transactions" }))
    const addTxFab = await screen.findByRole("button", { name: "Add New Transaction" })
    expect(addTxFab).toHaveClass("bottom-[82px]")
    expect(addTxFab.className).not.toMatch(/\blg:bottom-5\b/)

    await user.click(addTxFab)
    expect(screen.getByRole("heading", { name: "Add Transaction" })).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Amount \(HK\$\)/), "68")
    await user.type(screen.getByLabelText("Description"), "Dashboard Quick Coffee")
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))

    expect(screen.getByText("Transaction Added")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Dismiss notice" }))
    expect(screen.queryByText("Transaction Added")).not.toBeInTheDocument()
  })

  it("expands mobile holding details on tap on the investment page", async () => {
    const user = userEvent.setup()
    renderAt("/investment")
    const vooBtn = screen.getByRole("button", { name: /VOO/ })
    expect(vooBtn).toHaveAttribute("aria-expanded", "false")
    expect(within(vooBtn).queryByText("Avg Cost")).not.toBeInTheDocument()

    await user.click(vooBtn)
    expect(vooBtn).toHaveAttribute("aria-expanded", "true")
    expect(within(vooBtn).getByText("Avg Cost")).toBeInTheDocument()
    expect(within(vooBtn).getByText("Cost Basis")).toBeInTheDocument()
  })

  it("collapses 2+ same-day Transport expenses by default and expands on click, category filter, or search", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")

    // Add 2 same-day Transport expenses on TODAY_ISO (2026-11-23)
    for (const ride of [
      { desc: "MTR Ride A", amt: "4.90" },
      { desc: "Bus Ride B", amt: "3.70" },
    ]) {
      await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
      await user.click(screen.getByRole("button", { name: /^Category:/ }))
      await user.click(within(screen.getByRole("listbox", { name: "Category" })).getByRole("option", { name: "Transport" }))
      await user.click(screen.getByRole("button", { name: /^Payment Method:/ }))
      await user.click(within(screen.getByRole("listbox", { name: "Payment Method" })).getByRole("option", { name: "Octopus" }))
      await user.type(screen.getByLabelText("Amount (HK$)"), ride.amt)
      await user.type(screen.getByLabelText("Description"), ride.desc)
      await user.click(screen.getByRole("button", { name: "Add Transaction" }))
    }

    const table = screen.getByRole("table")
    // Collapsed by default: summary row shows 2 rides & combined total, individual rides hidden
    expect(within(table).getByText("2 rides")).toBeInTheDocument()
    expect(within(table).getByText("-HK$ 8.60")).toBeInTheDocument()
    expect(within(table).queryByText("MTR Ride A")).not.toBeInTheDocument()
    expect(within(table).queryByText("Bus Ride B")).not.toBeInTheDocument()

    // Click toggle button to expand
    const toggleBtn = within(table).getByRole("button", { name: "Toggle Transport group for 2026-11-23" })
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false")
    await user.click(toggleBtn)
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true")
    expect(within(table).getByText("MTR Ride A")).toBeInTheDocument()
    expect(within(table).getByText("Bus Ride B")).toBeInTheDocument()

    // Collapse back
    await user.click(toggleBtn)
    expect(within(table).queryByText("MTR Ride A")).not.toBeInTheDocument()

    // Selecting Transport category filter auto-expands the group
    await user.click(within(screen.getByRole("group", { name: "Filter by category" })).getByRole("button", { name: "Transport" }))
    expect(within(table).getByText("MTR Ride A")).toBeInTheDocument()
    expect(within(table).getByText("Bus Ride B")).toBeInTheDocument()

    // Clearing category filter returns to collapsed by default
    await user.click(within(screen.getByRole("group", { name: "Filter by category" })).getByRole("button", { name: "Transport" }))
    expect(within(table).queryByText("MTR Ride A")).not.toBeInTheDocument()

    // Searching auto-expands matching rides
    await user.type(screen.getByRole("searchbox", { name: "Search transactions" }), "Ride")
    expect(within(table).getByText("MTR Ride A")).toBeInTheDocument()
    expect(within(table).getByText("Bus Ride B")).toBeInTheDocument()
  })

  it("opens mobile sidebar on left-edge swipe right and closes on swipe left", () => {
    const origWidth = window.innerWidth
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 390 })
    try {
      renderAt("/dashboard")
      const sidebar = document.querySelector("aside.premium-sidebar") as HTMLElement
      expect(sidebar.className).toContain("-translate-x-full")

      // Mid-screen swipe should NOT open the sidebar
      fireEvent.touchStart(window, { touches: [{ clientX: 140, clientY: 200 }] })
      fireEvent.touchMove(window, { touches: [{ clientX: 220, clientY: 205 }] })
      fireEvent.touchEnd(window)
      expect(sidebar.className).toContain("-translate-x-full")

      // Left-edge swipe right tracks finger position and opens the sidebar on release
      fireEvent.touchStart(window, { touches: [{ clientX: 14, clientY: 200 }] })
      fireEvent.touchMove(window, { touches: [{ clientX: 134, clientY: 206 }] })
      expect(sidebar.style.transform).toBe("translateX(-120px)")
      fireEvent.touchEnd(window)
      expect(sidebar.style.transform).toBe("")
      expect(sidebar.className).toContain("translate-x-0")
      expect(sidebar.className).not.toContain("-translate-x-full")

      // Swipe left closes the sidebar
      fireEvent.touchStart(window, { touches: [{ clientX: 180, clientY: 200 }] })
      fireEvent.touchMove(window, { touches: [{ clientX: 95, clientY: 204 }] })
      fireEvent.touchEnd(window)
      expect(sidebar.className).toContain("-translate-x-full")
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: origWidth })
    }
  })

  it("interchanges credit card positions via arrows and pointer drag in Billing reorder mode", async () => {
    const user = userEvent.setup()
    renderAt("/billing")

    const cardIds = () =>
      [...document.querySelectorAll("[data-card-id]")].map((el) => el.getAttribute("data-card-id"))
    expect(cardIds()).toEqual(["cc-hsbc-red", "cc-sc-mc", "cc-mox", "cc-dbs-eminent"])

    await user.click(screen.getByRole("button", { name: "Reorder" }))
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument()

    // Swap first and second card via arrow button
    await user.click(screen.getByRole("button", { name: "Move HSBC Red later" }))
    expect(cardIds()).toEqual(["cc-sc-mc", "cc-hsbc-red", "cc-mox", "cc-dbs-eminent"])

    // Swap non-adjacent cards via pointer drag (SC Mastercard onto DBS Eminent)
    const scCard = document.querySelector('[data-card-id="cc-sc-mc"]') as HTMLElement
    const dbsCard = document.querySelector('[data-card-id="cc-dbs-eminent"]') as HTMLElement
    const origElementFromPoint = document.elementFromPoint
    document.elementFromPoint = vi.fn(() => dbsCard)
    try {
      fireEvent.pointerDown(scCard, { button: 0, pointerType: "mouse", clientX: 20, clientY: 20 })
      fireEvent.pointerMove(window, { pointerType: "mouse", clientX: 20, clientY: 140 })
      expect(scCard).toHaveClass("card-dragging")
      expect(dbsCard).toHaveClass("card-drag-over")
      fireEvent.pointerUp(window)
    } finally {
      document.elementFromPoint = origElementFromPoint
    }

    expect(cardIds()).toEqual(["cc-dbs-eminent", "cc-hsbc-red", "cc-mox", "cc-sc-mc"])

    await user.click(screen.getByRole("button", { name: "Done" }))
    expect(screen.getByRole("button", { name: "Reorder" })).toBeInTheDocument()
  })

  it("expands and collapses the Max Possible Cash breakdown on Billing", async () => {
    const user = userEvent.setup()
    renderAt("/billing")

    const banner = document.getElementById("billing-due-reminder") as HTMLElement
    expect(banner).toBeInTheDocument()
    const toggle = within(banner).getByRole("button", { name: /Max Possible Cash/i })
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    expect(document.getElementById("max-possible-cash-breakdown")).not.toBeInTheDocument()

    await user.click(toggle)
    expect(toggle).toHaveAttribute("aria-expanded", "true")
    const breakdown = document.getElementById("max-possible-cash-breakdown") as HTMLElement
    expect(breakdown).toBeInTheDocument()
    expect(within(breakdown).getByText("Cash Pools")).toBeInTheDocument()
    expect(within(breakdown).getByText("Saving Account")).toBeInTheDocument()
    expect(within(breakdown).getByText("Expected Income")).toBeInTheDocument()
    expect(within(breakdown).getByText("Available Borrow")).toBeInTheDocument()
    expect(within(breakdown).getByText("HSBC Red")).toBeInTheDocument()

    await user.click(toggle)
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    expect(document.getElementById("max-possible-cash-breakdown")).not.toBeInTheDocument()
  })

  it("shows the sum of all scheduled regular expenses on CreditTimeline and in the Regular Expenses modal", async () => {
    const user = userEvent.setup()
    window.localStorage.removeItem("cashboard_regular_expenses_v1:local")
    renderAt("/billing")

    const timeline = document.getElementById("timeline-section") as HTMLElement
    await user.click(within(timeline).getByRole("button", { name: "Schedule Expense" }))
    const dialog = screen.getByRole("dialog", { name: "Regular Expenses" })

    await user.clear(within(dialog).getByLabelText("Regular expense day of month"))
    await user.type(within(dialog).getByLabelText("Regular expense day of month"), "10")
    await user.type(within(dialog).getByLabelText("Description"), "Netflix")
    await user.type(within(dialog).getByLabelText("Regular expense amount"), "118")
    await user.click(within(dialog).getByRole("button", { name: "Add Regular Expense" }))

    await user.clear(within(dialog).getByLabelText("Regular expense day of month"))
    await user.type(within(dialog).getByLabelText("Regular expense day of month"), "29")
    await user.type(within(dialog).getByLabelText("Description"), "Family Allowance")
    await user.type(within(dialog).getByLabelText("Regular expense amount"), "5000.5")
    await user.click(within(dialog).getByRole("button", { name: "Add Regular Expense" }))

    expect(within(dialog).getByTestId("regular-expenses-total")).toHaveTextContent(/HK\$\s*5,118\.50\/mo/)
    await user.click(within(dialog).getByRole("button", { name: "Done" }))

    expect(
      within(timeline).getByRole("button", { name: /Regular \(2\).*HK\$\s*5,118\.50\/mo/ })
    ).toBeInTheDocument()
  })
})
