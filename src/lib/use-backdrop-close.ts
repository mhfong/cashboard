import { useRef, type MouseEvent } from "react"

/**
 * Returns backdrop `onMouseDown` and `onClick` handlers so dragging text out of a modal
 * onto the backdrop does not close it; only a press and release directly on the backdrop closes it.
 */
export function useBackdropClose(onClose: () => void) {
  const pressedOnBackdropRef = useRef(false)
  return {
    onMouseDown: (event: MouseEvent<HTMLElement>) => {
      pressedOnBackdropRef.current = event.target === event.currentTarget
    },
    onClick: (event: MouseEvent<HTMLElement>) => {
      const shouldClose = pressedOnBackdropRef.current && event.target === event.currentTarget
      pressedOnBackdropRef.current = false
      if (shouldClose) onClose()
    },
  }
}
