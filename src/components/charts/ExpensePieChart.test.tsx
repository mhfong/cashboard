import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { ExpensePieChart } from "@/components/charts/ExpensePieChart.tsx"

const categories = [
  { category: "Food", amount: 250 },
  { category: "Home", amount: 750 },
]

describe("ExpensePieChart", () => {
  it("orders slices clockwise from smallest to largest, purple through red", () => {
    render(<ExpensePieChart categories={categories} />)
    const rows = screen
      .getAllByRole("button")
      .map((button) => button.textContent)
      .filter((text) => text?.includes("%"))
    expect(rows).toEqual(["Food25%", "Home75%"])
    const dots = document.querySelectorAll(".category-legend-dot")
    expect(dots[0]).toHaveStyle({ backgroundColor: "#a78bfa" })
    expect(dots[1]).toHaveStyle({ backgroundColor: "#f07178" })
  })

  it("recalculates the visible total and percents when a legend row is toggled", async () => {
    const user = userEvent.setup()
    render(<ExpensePieChart categories={categories} />)
    expect(screen.getByTestId("category-total")).toHaveTextContent("HK$ 1,000")
    expect(screen.getByRole("button", { name: /Food/ })).toHaveTextContent("25%")
    await user.click(screen.getByRole("button", { name: /Food/ }))
    expect(screen.getByTestId("category-total")).toHaveTextContent("HK$ 750")
    expect(screen.getByRole("button", { name: /Home/ })).toHaveTextContent("100%")
    expect(screen.getByRole("button", { name: /Food/ })).toHaveTextContent("0%")
    await user.click(screen.getByRole("button", { name: /Home/ }))
    expect(screen.getByTestId("category-total")).toHaveTextContent("HK$ 750")
  })

  it("starts as a donut and can switch to a pie", async () => {
    const user = userEvent.setup()
    render(<ExpensePieChart categories={categories} />)
    const chart = screen.getByRole("img", { name: "Average expense by category" })
    expect(chart).toHaveAttribute("data-mode", "donut")
    await user.click(screen.getByRole("button", { name: "Pie" }))
    expect(chart).toHaveAttribute("data-mode", "pie")
  })
})
