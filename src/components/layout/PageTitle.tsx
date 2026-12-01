import { useEffect } from "react"

export function PageTitle() {
  useEffect(() => {
    document.title = "CashBoard · Personal Financial OS"
  }, [])
  return null
}
