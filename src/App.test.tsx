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
      await screen.findByRole("heading", { name: "Live Overview" })
    ).toBeInTheDocument()
    expect(screen.getByText("HK$ 1,450,200")).toBeInTheDocument()
  })

  it("rejects an empty quick add and keeps the sample grocery row", async () => {
    const user = userEvent.setup()
    renderAt("/dashboard")
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter an amount above zero."
    )
    expect(screen.getByText("Grocery Store")).toBeInTheDocument()
  })
})
