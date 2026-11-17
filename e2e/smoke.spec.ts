import { expect, test } from "@playwright/test"

// Unauthenticated smoke tests. Do not type passwords or add credentials.

const PUBLIC_ROUTES = [
  ["/", "Welcome back"],
  ["/login", "Welcome back"],
  ["/dashboard", "Dashboard"],
  ["/transactions", "Transactions"],
  ["/billing", "Billing"],
  ["/investment", "Investment"],
  ["/settings", "Settings"],
] as const

test("page load shows the login screen", async ({ page }) => {
  await page.goto("/")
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

  await page.goto("/unknown")
  await expect(
    page.getByRole("heading", { name: "Welcome back" })
  ).toBeVisible()
})

test("an unauthenticated visitor can browse and use sample controls", async ({
  page,
}) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Enter CashBoard" }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible()
  await expect(page.getByText("Net Cash Flow")).toBeVisible()
  await expect(page.getByText("Cash Flow Status")).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Income and expense" })
  ).toBeVisible()
  await expect(page.getByText("Next Card Payment")).toHaveCount(0)

  await page.getByRole("link", { name: "Transactions" }).click()
  await expect(page).toHaveURL(/\/transactions$/)
  await page
    .getByRole("searchbox", { name: "Search transactions" })
    .fill("grocery")
  await expect(page.getByRole("cell", { name: "Grocery Store" })).toBeVisible()
  await expect(page.getByRole("cell", { name: "Salary Deposit" })).toHaveCount(
    0
  )

  await page.getByRole("link", { name: "Billing" }).click()
  await expect(page.getByRole("heading", { name: "Billing" })).toBeVisible()
  await expect(page.getByText("Next Card Payment")).toHaveCount(0)
  await expect(page.getByRole("heading", { name: "Rent" })).toBeVisible()
  await page.getByRole("button", { name: "Preview statement" }).click()
  await expect(page.getByText(/does not move money/i)).toBeVisible()

  await page.getByRole("link", { name: "Investment" }).click()
  await expect(page.getByText("Global Equity").first()).toBeVisible()
  await page.getByRole("button", { name: "Cash" }).click()
  await expect(page.getByRole("cell", { name: /HKD Cash/ })).toBeVisible()

  await page.getByRole("link", { name: "Settings" }).click()
  await page.getByRole("switch", { name: "Email summaries" }).click()
  await page.getByRole("button", { name: "Save preferences" }).click()
  await expect(page.getByText(/preview session only/i)).toBeVisible()
})
