import { createReadStream, existsSync } from "node:fs"
import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin, type ViteDevServer } from "vite"

function serveLocalFile(server: ViteDevServer, url: string, file: string, contentType: string) {
  server.middlewares.use(url, (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next()
      return
    }
    if (!existsSync(file)) {
      res.statusCode = 404
      res.end()
      return
    }
    res.setHeader("Content-Type", contentType)
    res.setHeader("Cache-Control", "no-store")
    if (req.method === "HEAD") {
      res.end()
      return
    }
    createReadStream(file).pipe(res)
  })
}

function localLedgerPlugin(): Plugin {
  const csv = resolve(import.meta.dirname, "data/transactions.local.csv")
  const remap = resolve(import.meta.dirname, "data/category-remap.local.json")
  const balances = resolve(import.meta.dirname, "data/balances.local.json")
  const creditCards = resolve(import.meta.dirname, "data/credit-cards.local.csv")
  return {
    name: "local-ledger",
    configureServer(server) {
      serveLocalFile(server, "/__local/transactions.csv", csv, "text/csv; charset=utf-8")
      serveLocalFile(server, "/__local/category-remap.json", remap, "application/json; charset=utf-8")
      serveLocalFile(server, "/__local/balances.json", balances, "application/json; charset=utf-8")
      serveLocalFile(server, "/__local/credit-cards.csv", creditCards, "text/csv; charset=utf-8")
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command, isPreview }) => ({
  // Production `vite build` always uses /cashboard/. Preview serves that build.
  // The Vite dev server stays at / so local 5173 routes are unchanged.
  base: command === "build" || isPreview ? "/cashboard/" : "/",
  plugins: [react(), tailwindcss(), localLedgerPlugin()],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    allowedHosts: true,
    hmr: {
      host: "127.0.0.1",
      port: 5173,
      clientPort: 5173,
    },
  },
  build: {
    chunkSizeWarningLimit: 700,
  },
}))
