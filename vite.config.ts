import { createReadStream, existsSync } from "node:fs"
import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

function localLedgerPlugin(): Plugin {
  const file = resolve(import.meta.dirname, "data/transactions.local.csv")
  return {
    name: "local-ledger",
    configureServer(server) {
      server.middlewares.use("/__local/transactions.csv", (req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") {
          next()
          return
        }
        if (!existsSync(file)) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader("Content-Type", "text/csv; charset=utf-8")
        res.setHeader("Cache-Control", "no-store")
        if (req.method === "HEAD") {
          res.end()
          return
        }
        createReadStream(file).pipe(res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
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
})
