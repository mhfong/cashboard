import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { DATA, type LedgerRow } from "@/obsidian/config.ts"
import {
  assessHealth,
  nextRisk,
  placeEvents,
  type PieMode,
  type RiskLevel,
  type TimelineEvent,
} from "@/obsidian/model.ts"

export type Timeframe = "1M" | "6M" | "1Y" | "ALL"
export type DonutView = "category" | "assets"

type ObsidianValue = {
  timeframe: Timeframe
  setTimeframe: (value: Timeframe) => void
  rangeDays: 30 | 90
  setRangeDays: (value: 30 | 90) => void
  replay: number
  replayInit: () => void
  riskOverride: RiskLevel | null
  simulateNext: () => void
  paletteOpen: boolean
  setPaletteOpen: (open: boolean) => void
  selectedEventId: string | null
  pulseEventId: string | null
  focusEvent: (id: string) => void
  donutMode: PieMode
  setDonutMode: (mode: PieMode) => void
  donutView: DonutView
  setDonutView: (view: DonutView) => void
  extraEvents: TimelineEvent[]
  extraLedger: LedgerRow[]
  pushAudit: (title: string, detail: string) => void
  health: ReturnType<typeof assessHealth>
  placed: ReturnType<typeof placeEvents>
}

const ObsidianContext = createContext<ObsidianValue | null>(null)

export function ObsidianProvider({ children }: { children: ReactNode }) {
  const [timeframe, setTimeframe] = useState<Timeframe>("6M")
  const [rangeDays, setRangeDays] = useState<30 | 90>(90)
  const [replay, setReplay] = useState(0)
  const [riskOverride, setRiskOverride] = useState<RiskLevel | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)
  const [pulseEventId, setPulseEventId] = useState<string | null>(null)
  const [donutMode, setDonutMode] = useState<PieMode>("donut")
  const [donutView, setDonutView] = useState<DonutView>("category")
  const [extraEvents, setExtraEvents] = useState<TimelineEvent[]>([])
  const [extraLedger, setExtraLedger] = useState<LedgerRow[]>([])

  const placed = useMemo(
    () => placeEvents([...DATA.timeline, ...extraEvents], DATA.asOf, rangeDays),
    [extraEvents, rangeDays]
  )
  const health = useMemo(
    () => assessHealth(placed.events, placed.nowPct, riskOverride),
    [placed, riskOverride]
  )

  const value = useMemo<ObsidianValue>(
    () => ({
      timeframe,
      setTimeframe,
      rangeDays,
      setRangeDays,
      replay,
      replayInit: () => setReplay((current) => current + 1),
      riskOverride,
      simulateNext: () => {
        setRiskOverride((current) => nextRisk(current ?? health.level))
      },
      paletteOpen,
      setPaletteOpen,
      selectedEventId,
      pulseEventId,
      focusEvent: (id: string) => {
        setSelectedEventId(id)
        setPulseEventId(id)
        document.getElementById("comp-08")?.scrollIntoView({ behavior: "smooth", block: "center" })
        window.setTimeout(() => setPulseEventId((current) => (current === id ? null : current)), 1500)
      },
      donutMode,
      setDonutMode,
      donutView,
      setDonutView,
      extraEvents,
      extraLedger,
      pushAudit: (title: string, detail: string) => {
        const id = `audit-${Date.now()}`
        setExtraLedger((rows) => [
          { id, timestamp: "9 Nov", title, category: "Account", status: "Logged", amount: 0 },
          ...rows,
        ])
        setExtraEvents((events) => [
          ...events,
          {
            id,
            lane: "cards",
            title,
            detail,
            date: "2026-11-10",
            severity: "nominal",
          },
        ])
      },
      health,
      placed,
    }),
    [
      timeframe,
      rangeDays,
      replay,
      riskOverride,
      paletteOpen,
      selectedEventId,
      pulseEventId,
      donutMode,
      donutView,
      extraEvents,
      extraLedger,
      health,
      placed,
    ]
  )

  return <ObsidianContext.Provider value={value}>{children}</ObsidianContext.Provider>
}

export function useObsidian() {
  const value = useContext(ObsidianContext)
  if (!value) throw new Error("useObsidian must be used within ObsidianProvider")
  return value
}
