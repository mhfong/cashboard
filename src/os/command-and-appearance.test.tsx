import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { beforeEach, describe, expect, it } from "vitest"
import { App } from "@/App.tsx"
import { setAuraTheme, setColorMode, setVisualFxMode } from "@/os/appearance.ts"

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  )
}

describe("Command Palette & Appearance Studio", () => {
  beforeEach(() => {
    setColorMode("light")
    setAuraTheme("sunset")
    setVisualFxMode("dynamic")
  })

  it("removes Search/Quick Jump from header and enables Undo/Redo header buttons", async () => {
    const user = userEvent.setup()
    renderAt("/transactions")

    expect(screen.queryByRole("button", { name: "Open Command Palette" })).not.toBeInTheDocument()
    expect(screen.queryByText("Quick Jump")).not.toBeInTheDocument()
    await user.keyboard("{Control>}k{/Control}")
    expect(screen.queryByRole("dialog", { name: "Command Palette" })).not.toBeInTheDocument()

    const undoBtn = screen.getByRole("button", { name: "Undo last change" })
    const redoBtn = screen.getByRole("button", { name: "Redo last undone change" })
    expect(undoBtn).toBeDisabled()
    expect(redoBtn).toBeDisabled()

    await user.click(screen.getByRole("button", { name: "Add New Transaction" }))
    await user.type(screen.getByLabelText(/Amount \(HK\$\)/), "55")
    await user.type(screen.getByLabelText("Description"), "Header Redo Coffee")
    await user.click(screen.getByRole("button", { name: "Add Transaction" }))
    expect(screen.getAllByText("Header Redo Coffee").length).toBeGreaterThan(0)
    expect(undoBtn).toBeEnabled()
    expect(redoBtn).toBeDisabled()

    await user.click(undoBtn)
    expect(screen.queryByText("Header Redo Coffee")).not.toBeInTheDocument()
    expect(redoBtn).toBeEnabled()

    await user.click(redoBtn)
    expect(screen.getAllByText("Header Redo Coffee").length).toBeGreaterThan(0)
    expect(redoBtn).toBeDisabled()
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

  it("switches between Platinum Gold light and Slate Obsidian dark themes via Settings and Header", async () => {
    const user = userEvent.setup()
    renderAt("/settings")

    expect(document.documentElement.dataset.theme).toBe("light")
    expect(document.documentElement.classList.contains("light")).toBe(true)

    const modeGroup = screen.getByRole("radiogroup", { name: "Color Mode" })
    const darkRadio = within(modeGroup).getByRole("radio", { name: /Slate Obsidian/i })
    await user.click(darkRadio)
    expect(document.documentElement.dataset.theme).toBe("dark")
    expect(document.documentElement.classList.contains("dark")).toBe(true)
    expect(darkRadio).toHaveAttribute("aria-checked", "true")

    const headerToggle = screen.getByRole("button", { name: "Switch to Platinum Light theme" })
    await user.click(headerToggle)
    expect(document.documentElement.dataset.theme).toBe("light")
    expect(document.documentElement.classList.contains("light")).toBe(true)
    expect(screen.getByRole("button", { name: "Switch to Dark theme" })).toBeInTheDocument()
  })
})
