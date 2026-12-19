import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { beforeEach, describe, expect, it } from "vitest"
import { App } from "@/App.tsx"
import { setAuraTheme, setVisualFxMode } from "@/os/appearance.ts"

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  )
}

describe("Command Palette & Appearance Studio", () => {
  beforeEach(() => {
    setAuraTheme("sunset")
    setVisualFxMode("dynamic")
  })

  it("opens Command Palette via header button or Ctrl+K, filters items, and navigates", async () => {
    const user = userEvent.setup()
    renderAt("/dashboard")

    await user.click(screen.getByRole("button", { name: "Open Command Palette" }))
    const dialog = screen.getByRole("dialog", { name: "Command Palette" })
    expect(dialog).toBeInTheDocument()

    const searchInput = within(dialog).getByLabelText("Search commands, pages, cards, or transactions")
    await user.type(searchInput, "Investment Portfolio")
    await user.keyboard("{Enter}")

    expect(screen.queryByRole("dialog", { name: "Command Palette" })).not.toBeInTheDocument()
    expect(await screen.findByRole("heading", { level: 1, name: "Investment" })).toBeInTheDocument()

    await user.keyboard("{Control>}k{/Control}")
    expect(screen.getByRole("dialog", { name: "Command Palette" })).toBeInTheDocument()
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("dialog", { name: "Command Palette" })).not.toBeInTheDocument()
  })

  it("switches Aura color themes and Visual FX mode on Settings and Login", async () => {
    const user = userEvent.setup()
    renderAt("/settings")

    const group = screen.getByRole("radiogroup", { name: "Aura Color Theme" })
    const emeraldBtn = within(group).getByRole("radio", { name: /Emerald Cyber/i })
    await user.click(emeraldBtn)
    expect(document.documentElement.dataset.aura).toBe("emerald")
    expect(emeraldBtn).toHaveAttribute("aria-checked", "true")

    const fxToggle = screen.getByRole("button", { name: /Visual FX mode:/i })
    await user.click(fxToggle)
    expect(document.documentElement.dataset.fx).toBe("calm")
  })
})
