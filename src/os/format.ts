const MASKED_AMOUNT = "•••••"
const MASKED_COMPACT = "•••"
let amountsHidden = false

export function setAmountsHidden(hidden: boolean): void {
  amountsHidden = Boolean(hidden)
}

export function isAmountsHidden(): boolean {
  return amountsHidden
}

function formatHkdAbs(value: number): { num: number; absStr: string } {
  const num = Math.round((Number(value) || 0) * 100) / 100
  const whole = Number.isInteger(num)
  const absStr = Math.abs(num).toLocaleString("en-US", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  })
  return { num, absStr }
}

export function formatHkdInt(value: number): string {
  if (amountsHidden) return (Number(value) || 0) < 0 ? `-HK$ ${MASKED_AMOUNT}` : `HK$ ${MASKED_AMOUNT}`
  const { num, absStr } = formatHkdAbs(value)
  return (num < 0 ? "-HK$ " : "HK$ ") + absStr
}

export function formatHkdIntRaw(value: number): string {
  if (amountsHidden) return `HK$ ${MASKED_AMOUNT}`
  return `HK$ ${formatHkdAbs(value).absStr}`
}

export function formatComboNet(net: number): string {
  if (amountsHidden) return `${net >= 0 ? "+" : "-"}HK$ ${MASKED_AMOUNT}`
  return `${net >= 0 ? "+" : ""}${formatHkdIntRaw(net)}`
}

export function formatCompactCalendarHkd(amount: number, signedPrefix: string): string {
  const prefix = signedPrefix || "-"
  if (amountsHidden) return `${prefix}$${MASKED_COMPACT}`
  const abs = Math.abs(Number(amount) || 0)
  if (abs >= 1000) {
    const kVal = (abs / 1000).toFixed(1).replace(/\.0$/, "")
    return `${prefix}$${kVal}k`
  }
  return `${prefix}$${Math.round(abs)}`
}

export function formatTimelineCompactHkd(amount: number): string {
  if (amountsHidden) return `$${MASKED_COMPACT}`
  return `$${Math.round(Number(amount) || 0).toLocaleString("en-US")}`
}

export function formatChartAxisTick(value: number): string {
  if (amountsHidden) return "$••"
  return value === 0 ? "$0k" : `$${Math.round(value / 1000)}k`
}

export function getShortMonthCode(label: string): string {
  const parts = String(label || "Nov 2026").split(" ")
  const mon = (parts[0] || "NOV").slice(0, 3).toUpperCase()
  const yr = (parts[1] || "2026").slice(-2)
  return mon + yr
}

const COMBO_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export function comboMonthTitle(label: string): string {
  return `${label.slice(0, 3)} 20${label.slice(3)}`
}

export function comboLabelToYearMonth(label: string): string | null {
  const mon = String(label || "").slice(0, 3)
  const yy = String(label || "").slice(3)
  const month = COMBO_MONTHS.indexOf(mon)
  if (month < 0 || !/^\d{2}$/.test(yy)) return null
  return `20${yy}-${String(month + 1).padStart(2, "0")}`
}

export function yearMonthToComboLabel(key: string): string | null {
  const [year, month] = String(key || "").split("-")
  const monthIdx = Number.parseInt(month ?? "", 10) - 1
  const yy = String(year || "").slice(-2)
  const mon = COMBO_MONTHS[monthIdx]
  if (!mon || !/^\d{2}$/.test(yy)) return null
  return `${mon}${yy}`
}

export type ComboXAxisMode = "full" | "short" | "digit"

export type ComboYearRun = {
  year: string
  display: string
  startIndex: number
  count: number
}

export function comboXAxisLayout(
  labels: readonly string[],
  plotWidth: number
): {
  mode: ComboXAxisMode
  tickLabels: string[]
  yearRuns: ComboYearRun[]
} {
  if (!labels.length || plotWidth <= 0) {
    return { mode: "full", tickLabels: [...labels], yearRuns: [] }
  }
  const slotWidth = plotWidth / labels.length
  const mode: ComboXAxisMode = slotWidth >= 46 ? "full" : slotWidth >= 30 ? "short" : "digit"

  const tickLabels = labels.map((raw) => {
    if (mode === "full") return raw
    const mon = String(raw || "").slice(0, 3)
    if (mode === "short") return mon || raw
    const idx = COMBO_MONTHS.indexOf(mon)
    return idx >= 0 ? String(idx + 1) : mon || raw
  })

  if (mode === "full") {
    return { mode, tickLabels, yearRuns: [] }
  }

  const runs: { year: string; startIndex: number; count: number }[] = []
  labels.forEach((raw, idx) => {
    const yy = String(raw || "").slice(3)
    const year = /^\d{2}$/.test(yy) ? `20${yy}` : ""
    const prev = runs[runs.length - 1]
    if (prev && prev.year === year) {
      prev.count += 1
    } else {
      runs.push({ year, startIndex: idx, count: 1 })
    }
  })

  const yearRuns: ComboYearRun[] = runs
    .filter((run) => Boolean(run.year))
    .map((run) => ({
      ...run,
      display: run.count * slotWidth >= 38 ? run.year : `'${run.year.slice(-2)}`,
    }))

  return { mode, tickLabels, yearRuns }
}

export function formatSignedHkdInt(value: number): string {
  if (amountsHidden) {
    const num = Number(value) || 0
    if (num > 0) return `+HK$ ${MASKED_AMOUNT}`
    if (num < 0) return `-HK$ ${MASKED_AMOUNT}`
    return `HK$ ${MASKED_AMOUNT}`
  }
  const { num, absStr } = formatHkdAbs(value)
  if (num > 0) return `+HK$ ${absStr}`
  if (num < 0) return `-HK$ ${absStr}`
  return `HK$ ${absStr}`
}

export function formatQuote(ccy: string, value: number): string {
  const code = String(ccy).toUpperCase() === "USD" ? "US$" : "HK$"
  if (amountsHidden) return `${code} ${MASKED_AMOUNT}`
  const abs = Math.abs(Number(value) || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${code} ${abs}`
}

export function formatHkdDec(value: number): string {
  const num = Math.round((Number(value) || 0) * 100) / 100
  if (amountsHidden) return num < 0 ? `-HK$ ${MASKED_AMOUNT}` : `HK$ ${MASKED_AMOUNT}`
  const abs = Math.abs(num).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${num < 0 ? "-HK$ " : "HK$ "}${abs}`
}

export function formatSignedHkdDec(value: number): string {
  const num = Number(value) || 0
  if (amountsHidden) {
    if (num > 0) return `+HK$ ${MASKED_AMOUNT}`
    if (num < 0) return `-HK$ ${MASKED_AMOUNT}`
    return `HK$ ${MASKED_AMOUNT}`
  }
  const abs = Math.abs(num).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  if (num > 0) return `+HK$ ${abs}`
  if (num < 0) return `-HK$ ${abs}`
  return `HK$ ${abs}`
}

export function parseTimestampMs(timestamp?: string | null): number | null {
  const raw = String(timestamp ?? "").trim()
  if (!raw || /^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  let normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw)
    ? raw.replace(" ", "T")
    : raw
  if (/([+-]\d{2})$/.test(normalized)) {
    normalized = `${normalized}:00`
  }
  const ms = Date.parse(normalized)
  return Number.isFinite(ms) ? ms : null
}

export function formatTimeHm(timestamp?: string | null): string | null {
  const ms = parseTimestampMs(timestamp)
  if (ms === null) return null
  const dt = new Date(ms)
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Hong_Kong",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(dt)
  const hh = parts.find((p) => p.type === "hour")?.value
  const mm = parts.find((p) => p.type === "minute")?.value
  return hh && mm ? `${hh === "24" ? "00" : hh}:${mm}` : null
}

export function formatDateHkt(timestamp?: string | null): string | null {
  const ms = parseTimestampMs(timestamp)
  if (ms === null) return null
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(ms))
  const y = parts.find((p) => p.type === "year")?.value
  const m = parts.find((p) => p.type === "month")?.value
  const d = parts.find((p) => p.type === "day")?.value
  return y && m && d ? `${y}-${m}-${d}` : null
}

export function computeInitials(name: string): string {
  const parts = String(name || "Owen Pang")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return "OP"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  const first = parts[0][0] ?? "O"
  const last = parts[parts.length - 1][0] ?? "P"
  return (first + last).toUpperCase()
}

export function parseIsoDate(iso: string): Date {
  const parts = String(iso || "").split("-")
  const y = Number.parseInt(parts[0] ?? "2026", 10) || 2026
  const m = (Number.parseInt(parts[1] ?? "1", 10) || 1) - 1
  const d = Number.parseInt(parts[2] ?? "1", 10) || 1
  return new Date(y, m, d)
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDate(iso)
  dt.setDate(dt.getDate() + (Number(days) || 0))
  return toIsoDate(dt)
}

export function addMonthsIso(iso: string, months: number): string {
  const dt = parseIsoDate(iso)
  const day = dt.getDate()
  const cursor = new Date(dt.getFullYear(), dt.getMonth() + (Number(months) || 0), 1)
  const lastDay = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()
  cursor.setDate(Math.min(day, lastDay))
  return toIsoDate(cursor)
}

export function daysBetweenIso(isoA: string, isoB: string): number {
  const a = parseIsoDate(isoA)
  const b = parseIsoDate(isoB)
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((utcB - utcA) / 86400000)
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Hong_Kong",
  })
}
