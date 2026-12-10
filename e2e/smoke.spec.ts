import { expect, test } from "@playwright/test"

// Unauthenticated smoke tests. Do not type passwords or add credentials.
const APP = "/cashboard"

const PUBLIC_ROUTES = [
  [`${APP}/`, "Welcome back"],
  [`${APP}/#/login`, "Welcome back"],
  [`${APP}/#/dashboard`, "Dashboard"],
  [`${APP}/#/transactions`, "Transactions"],
  [`${APP}/#/billing`, "Billing"],
  [`${APP}/#/investment`, "Investment"],
  [`${APP}/#/settings`, "Settings"],
] as const

test("page load shows the login screen", async ({ page }) => {
  await page.goto(`${APP}/`)
  await expect(
    page.getByRole("heading", { name: "Welcome back" })
  ).toBeVisible()
  await expect(page.getByLabel("Email")).toBeVisible()
  await expect(page.getByLabel("Password")).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Enter CashBoard" })
  ).toBeVisible()
  await expect(page.getByText("CashBoard").first()).toBeVisible()
})

test("public routes render without authentication", async ({ page }) => {
  for (const [path, heading] of PUBLIC_ROUTES) {
    await page.goto(path)
    await expect(
      page.getByRole("heading", { level: 1, name: heading })
    ).toBeVisible()
  }

  await page.goto(`${APP}/#/unknown`)
  await expect(
    page.getByRole("heading", { name: "Welcome back" })
  ).toBeVisible()
})

test("a legacy path url lands on the hash route", async ({ page }) => {
  await page.goto(`${APP}/billing`)
  await expect(page).toHaveURL(/\/cashboard\/#\/billing$/)
  expect(page.url()).not.toContain("#/cashboard")
  await expect(
    page.getByRole("heading", { level: 1, name: "Billing" })
  ).toBeVisible()
})

test("an unauthenticated visitor can browse and use sample controls", async ({
  page,
}) => {
  await page.goto(`${APP}/`)
  const documents: string[] = []
  page.on("request", (request) => {
    if (request.resourceType() === "document") documents.push(new URL(request.url()).pathname)
  })
  await page.getByRole("button", { name: "Enter CashBoard" }).click()
  await expect(page).toHaveURL(/\/cashboard\/#\/dashboard$/)
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible()
  await expect(page.getByText("Net Balance").first()).toBeVisible()
  await expect(page.getByText("CRITICAL").first()).toBeVisible()
  await expect(page.getByText("Due Soon")).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Monthly Income vs. Expense" })
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Category Breakdown & Expense Goals" })
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Savings & Expense Projection" })
  ).toBeVisible()
  await expect(page.getByText("Next Card Payment")).toHaveCount(0)

  await page.getByRole("link", { name: "Transactions" }).click()
  await expect(page).toHaveURL(/\/cashboard\/#\/transactions$/)
  await page
    .getByRole("searchbox", { name: "Search transactions" })
    .fill("deliveroo")
  await expect(
    page.locator("table").getByText("Deliveroo & Specialty Coffee")
  ).toBeVisible()
  await expect(page.getByText("October Salary Direct Credit")).toHaveCount(0)

  await page.getByRole("link", { name: "Billing" }).click()
  await expect(page).toHaveURL(/\/cashboard\/#\/billing$/)
  await expect(page.getByRole("heading", { name: "Billing" })).toBeVisible()
  await expect(page.getByText("Next Card Payment")).toHaveCount(0)
  await expect(page.getByRole("heading", { name: "Credit Cards" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Upcoming & Recurring Bills" })).toHaveCount(0)
  await page.getByRole("button", { name: "Pay Due" }).first().click()
  await expect(page.getByText(/Statement Paid|settled/i).first()).toBeVisible()
  await page.getByRole("button", { name: "Undo last change" }).click()
  await expect(page.getByText("Undone").first()).toBeVisible()
  await expect(page).toHaveURL(/\/cashboard\/#\/billing$/)
  await expect(page.getByRole("heading", { name: "Credit Cards" })).toBeVisible()

  await page.getByRole("link", { name: "Investment" }).click()
  await expect(page.getByText("Net Liq Value")).toBeVisible()
  await expect(page.getByRole("cell", { name: "VOO" })).toBeVisible()
  const marketToggle = page.getByRole("group", { name: /^Filter by market:/ })
  await marketToggle.getByRole("button", { name: "ETF" }).click()
  await expect(page.getByRole("group", { name: "Filter by market: ETF" })).toBeVisible()
  await expect(page.getByRole("cell", { name: "VOO" })).toBeVisible()

  await page.getByRole("link", { name: "Settings" }).click()
  await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Password" })).toBeVisible()
  await expect(page.getByRole("textbox", { name: "Current password" })).toBeVisible()
  await expect(page.getByRole("textbox", { name: "New password", exact: true })).toBeVisible()
  await expect(page.getByRole("textbox", { name: "Confirm new password" })).toBeVisible()
  await expect(page.getByLabel("Base Currency")).toHaveCount(0)
  await page.getByRole("button", { name: "Save preferences" }).click()
  await expect(page.getByText(/preview session only/i).first()).toBeVisible()
  expect(documents).toEqual([])
})
