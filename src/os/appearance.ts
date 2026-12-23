import { useSyncExternalStore } from "react"

export type AuraTheme = "sunset" | "emerald" | "titanium" | "gold"
export type VisualFxMode = "dynamic" | "calm"

export type AuraThemeMeta = {
  id: AuraTheme
  label: string
  subtitle: string
  swatches: readonly [string, string, string]
}

export const AURA_THEMES: readonly AuraThemeMeta[] = [
  {
    id: "sunset",
    label: "Sunset Nebula",
    subtitle: "Champagne · Rose · Violet",
    swatches: ["#f6ba86", "#e879a8", "#a78bfa"],
  },
  {
    id: "emerald",
    label: "Emerald Cyber",
    subtitle: "Emerald · Cyan · Mint",
    swatches: ["#34d399", "#56d4c8", "#76b9f0"],
  },
  {
    id: "titanium",
    label: "Midnight Titanium",
    subtitle: "Platinum · Ice Blue · Slate",
    swatches: ["#f1f5f9", "#76b9f0", "#94a3b8"],
  },
  {
    id: "gold",
    label: "Imperial Gold",
    subtitle: "24K Gold · Champagne · Bronze",
    swatches: ["#f5c542", "#e59960", "#b88c3b"],
  },
] as const

const AURA_STORAGE_KEY = "cashboard_aura_theme_v1"
const FX_STORAGE_KEY = "cashboard_visual_fx_v1"

const VALID_AURAS = new Set<AuraTheme>(["sunset", "emerald", "titanium", "gold"])
const VALID_FX = new Set<VisualFxMode>(["dynamic", "calm"])

type AppearanceSnapshot = {
  aura: AuraTheme
  fx: VisualFxMode
}

let cached: AppearanceSnapshot | null = null
const listeners = new Set<() => void>()

function readSnapshot(): AppearanceSnapshot {
  if (cached) return cached
  let aura: AuraTheme = "sunset"
  let fx: VisualFxMode = "dynamic"
  if (typeof window !== "undefined") {
    try {
      const rawAura = window.localStorage.getItem(AURA_STORAGE_KEY) as AuraTheme | null
      if (rawAura && VALID_AURAS.has(rawAura)) aura = rawAura
      const rawFx = window.localStorage.getItem(FX_STORAGE_KEY) as VisualFxMode | null
      if (rawFx && VALID_FX.has(rawFx)) fx = rawFx
    } catch {
      // ignore storage access errors
    }
  }
  cached = { aura, fx }
  syncDomAttributes(cached)
  return cached
}

function syncDomAttributes(next: AppearanceSnapshot) {
  if (typeof document === "undefined") return
  const root = document.documentElement
  root.dataset.theme = "dark"
  root.dataset.aura = next.aura
  root.dataset.fx = next.fx
  root.classList.add("dark")
  root.classList.remove("light")
  const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (themeMeta) {
    themeMeta.content = "#13151a"
  }
}

function emit() {
  for (const fn of listeners) fn()
}

export function setAuraTheme(aura: AuraTheme) {
  if (!VALID_AURAS.has(aura)) return
  const cur = readSnapshot()
  if (cur.aura === aura) return
  cached = { ...cur, aura }
  try {
    window.localStorage.setItem(AURA_STORAGE_KEY, aura)
  } catch {
    // ignore storage errors
  }
  syncDomAttributes(cached)
  emit()
}

export function setVisualFxMode(fx: VisualFxMode) {
  if (!VALID_FX.has(fx)) return
  const cur = readSnapshot()
  if (cur.fx === fx) return
  cached = { ...cur, fx }
  try {
    window.localStorage.setItem(FX_STORAGE_KEY, fx)
  } catch {
    // ignore storage errors
  }
  syncDomAttributes(cached)
  emit()
}

export function initAppearance() {
  syncDomAttributes(readSnapshot())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useAppearance() {
  const snap = useSyncExternalStore(subscribe, readSnapshot, readSnapshot)
  return {
    aura: snap.aura,
    fx: snap.fx,
    setAuraTheme,
    setVisualFxMode,
  }
}
