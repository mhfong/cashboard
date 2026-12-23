import { useSyncExternalStore } from "react"

export type ColorMode = "light" | "dark"
export type AuraTheme = "sunset" | "emerald" | "titanium" | "gold"
export type VisualFxMode = "dynamic" | "calm"

export type ColorModeMeta = {
  id: ColorMode
  label: string
  subtitle: string
  swatches: readonly [string, string, string]
  barGradient: string
}

export const COLOR_MODES: readonly ColorModeMeta[] = [
  {
    id: "light",
    label: "Platinum Gold",
    subtitle: "Carrara Marble · Forged Platinum · Throne Gold",
    swatches: ["#fafbfc", "#d4deee", "#cfa03f"],
    barGradient: "linear-gradient(90deg, #ffffff 0%, #d4deee 34%, #f2db91 66%, #a87a20 100%)",
  },
  {
    id: "dark",
    label: "Slate Obsidian",
    subtitle: "Cool Slate · Carbon · Warm Amber",
    swatches: ["#1b1e26", "#232732", "#e59960"],
    barGradient: "linear-gradient(90deg, #13151a 0%, #282c37 52%, #e59960 100%)",
  },
] as const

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

const MODE_STORAGE_KEY = "cashboard_color_mode_v1"
const AURA_STORAGE_KEY = "cashboard_aura_theme_v1"
const FX_STORAGE_KEY = "cashboard_visual_fx_v1"

const VALID_MODES = new Set<ColorMode>(["light", "dark"])
const VALID_AURAS = new Set<AuraTheme>(["sunset", "emerald", "titanium", "gold"])
const VALID_FX = new Set<VisualFxMode>(["dynamic", "calm"])

type AppearanceSnapshot = {
  mode: ColorMode
  aura: AuraTheme
  fx: VisualFxMode
}

let cached: AppearanceSnapshot | null = null
const listeners = new Set<() => void>()

function readSnapshot(): AppearanceSnapshot {
  if (cached) return cached
  let mode: ColorMode = "light"
  let aura: AuraTheme = "sunset"
  let fx: VisualFxMode = "dynamic"
  if (typeof window !== "undefined") {
    try {
      const paramMode = new URLSearchParams(window.location.search).get("theme") as ColorMode | null
      const rawMode = window.localStorage.getItem(MODE_STORAGE_KEY) as ColorMode | null
      if (paramMode && VALID_MODES.has(paramMode)) mode = paramMode
      else if (rawMode && VALID_MODES.has(rawMode)) mode = rawMode
      const rawAura = window.localStorage.getItem(AURA_STORAGE_KEY) as AuraTheme | null
      if (rawAura && VALID_AURAS.has(rawAura)) aura = rawAura
      const rawFx = window.localStorage.getItem(FX_STORAGE_KEY) as VisualFxMode | null
      if (rawFx && VALID_FX.has(rawFx)) fx = rawFx
    } catch {
      // ignore storage access errors
    }
  }
  cached = { mode, aura, fx }
  syncDomAttributes(cached)
  return cached
}

function syncDomAttributes(next: AppearanceSnapshot) {
  if (typeof document === "undefined") return
  const root = document.documentElement
  root.dataset.theme = next.mode
  root.dataset.aura = next.aura
  root.dataset.fx = next.fx
  root.classList.toggle("dark", next.mode === "dark")
  root.classList.toggle("light", next.mode === "light")
  const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (themeMeta) {
    themeMeta.content = next.mode === "light" ? "#e5e8ee" : "#13151a"
  }
}

function emit() {
  for (const fn of listeners) fn()
}

export function setColorMode(mode: ColorMode) {
  if (!VALID_MODES.has(mode)) return
  const cur = readSnapshot()
  if (cur.mode === mode) return
  cached = { ...cur, mode }
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode)
  } catch {
    // ignore storage errors
  }
  syncDomAttributes(cached)
  emit()
}

export function toggleColorMode() {
  const cur = readSnapshot()
  setColorMode(cur.mode === "light" ? "dark" : "light")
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
    mode: snap.mode,
    aura: snap.aura,
    fx: snap.fx,
    setColorMode,
    toggleColorMode,
    setAuraTheme,
    setVisualFxMode,
  }
}
