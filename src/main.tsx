import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter } from "react-router"
import { App } from "@/App.tsx"
import { routerBasename } from "@/os/supabase.ts"
import "./index.css"

const root = document.getElementById("root")
if (!root) {
  throw new Error("Root element #root is missing")
}

createRoot(root).render(
  <StrictMode>
    <BrowserRouter basename={routerBasename()}>
      <App />
    </BrowserRouter>
  </StrictMode>
)
