import { createClient, type SupabaseClient } from "@supabase/supabase-js"

export function isSupabaseConfigured(): boolean {
  const url = String(import.meta.env.VITE_SUPABASE_URL ?? "").trim()
  const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim()
  return Boolean(url && anonKey)
}

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient | null {
  const url = String(import.meta.env.VITE_SUPABASE_URL ?? "").trim()
  const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim()
  if (!url || !anonKey) return null
  if (!client) {
    client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  }
  return client
}

export function routerBasename(baseUrl: string = import.meta.env.BASE_URL): string | undefined {
  const base = String(baseUrl ?? "/").replace(/\/$/, "")
  return base && base !== "/" ? base : undefined
}

export function hongKongTodayIso(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

export function newRecordId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}
