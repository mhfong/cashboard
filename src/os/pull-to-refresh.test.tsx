import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { PullToRefresh } from "@/components/os/PullToRefresh.tsx"

function swipeVertical(startY: number, endY: number, startX = 120, endX = 120) {
  fireEvent.touchStart(window, { touches: [{ clientX: startX, clientY: startY }] })
  fireEvent.touchMove(window, { touches: [{ clientX: endX, clientY: endY }] })
  fireEvent.touchEnd(window)
}

describe("PullToRefresh", () => {
  beforeEach(() => {
    Object.defineProperty(window, "innerWidth", { value: 390, configurable: true })
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true })
    Object.defineProperty(document.documentElement, "scrollTop", { value: 0, configurable: true })
  })

  it("refreshes when pulled past the threshold at the top of a phone viewport", () => {
    const onRefresh = vi.fn()
    render(<PullToRefresh onRefresh={onRefresh} />)

    fireEvent.touchStart(window, { touches: [{ clientX: 120, clientY: 100 }] })
    fireEvent.touchMove(window, { touches: [{ clientX: 120, clientY: 170 }] })
    expect(screen.getByText("Pull to refresh")).toBeInTheDocument()
    expect(onRefresh).not.toHaveBeenCalled()

    fireEvent.touchMove(window, { touches: [{ clientX: 120, clientY: 260 }] })
    expect(screen.getByText("Release to refresh")).toBeInTheDocument()

    fireEvent.touchEnd(window)
    expect(screen.getByText("Refreshing...")).toBeInTheDocument()
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it("cancels without refreshing when released below the threshold", () => {
    const onRefresh = vi.fn()
    render(<PullToRefresh onRefresh={onRefresh} />)

    swipeVertical(100, 170)
    expect(onRefresh).not.toHaveBeenCalled()
    expect(screen.queryByTestId("pull-to-refresh")).not.toBeInTheDocument()
  })

  it("ignores pulls on desktop viewports, scrolled pages, horizontal swipes, or disabled state", () => {
    const onRefresh = vi.fn()
    const { rerender } = render(<PullToRefresh onRefresh={onRefresh} />)

    Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true })
    swipeVertical(100, 280)
    expect(onRefresh).not.toHaveBeenCalled()

    Object.defineProperty(window, "innerWidth", { value: 390, configurable: true })
    Object.defineProperty(window, "scrollY", { value: 45, configurable: true })
    swipeVertical(100, 280)
    expect(onRefresh).not.toHaveBeenCalled()

    Object.defineProperty(window, "scrollY", { value: 0, configurable: true })
    swipeVertical(100, 130, 50, 200)
    expect(onRefresh).not.toHaveBeenCalled()

    rerender(<PullToRefresh disabled onRefresh={onRefresh} />)
    swipeVertical(100, 280)
    expect(onRefresh).not.toHaveBeenCalled()
  })
})
