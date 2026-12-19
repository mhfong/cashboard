import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { HashRouter } from "react-router"
import { App } from "@/App.tsx"
import { initAppearance } from "@/os/appearance.ts"
import { installLegacyHashRedirect } from "@/os/hash-route.ts"
import "./index.css"

const root = document.getElementById("root")
if (!root) {
  throw new Error("Root element #root is missing")
}

initAppearance()
installLegacyHashRedirect(window.location, window.history, import.meta.env.BASE_URL)

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>
)
