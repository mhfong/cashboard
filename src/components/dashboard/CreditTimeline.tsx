import { useEffect, useRef, useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { Badge } from "@/components/ui/badge.tsx"
import { enterFromCorner } from "@/components/dashboard/enter.ts"
import {
  PanelEmpty,
  PanelSkeleton,
  type DashboardView,
} from "@/components/dashboard/panel-state.tsx"
import { formatDayMonth, type TimelineEvent } from "@/lib/dashboard.ts"
import { cn } from "@/lib/utils.ts"

type PlacedEvent = TimelineEvent & { side: "past" | "upcoming" }

function markerClass(event: PlacedEvent) {
  const color = event.kind === "due" ? "bg-[#e4c15a]" : "bg-[var(--positive)]"
  return cn("relative z-10 size-3 shrink-0 rounded-full", color)
}

function EventMark({
  event,
  index,
  onHover,
}: {
  event: PlacedEvent
  index: number
  onHover: (event: PlacedEvent | null) => void
}) {
  const reduce = useReducedMotion()
  const past = event.side === "past"
  const due = event.kind === "due"
  const note =
    event.note ?? `${event.dateLabel} · ${event.title}. Sample date only.`

  return (
    <motion.li
      className={cn(
        "flex w-40 shrink-0 flex-col gap-2 pr-4",
        past && "opacity-45"
      )}
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reduce ? 0 : 0.35,
        delay: reduce ? 0 : 0.04 * index,
      }}
      onMouseEnter={() => onHover(event)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(event)}
      onBlur={() => onHover(null)}
    >
      <span className={cn("text-xs", past ? "text-white/40" : "text-white/80")}>
        {event.dateLabel}
      </span>
      <span className={markerClass(event)} />
      <div
        tabIndex={0}
        className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        <div className="flex flex-wrap gap-1">
          <Badge variant="outline" className="border-white/10">
            {past ? "Past" : "Upcoming"}
          </Badge>
          <Badge
            variant="outline"
            className={
              due
                ? "border-[#e4c15a]/40 text-[#e4c15a]"
                : "border-positive/40 text-positive"
            }
          >
            {due ? "Due" : "Statement"}
          </Badge>
        </div>
        <p
          className={cn("mt-2 text-sm", past ? "text-white/55" : "text-white")}
        >
          {event.title}
        </p>
        <p className="text-sm text-muted-foreground">{event.detail}</p>
        <p className="sr-only">{note}</p>
      </div>
    </motion.li>
  )
}

export function CreditTimeline({
  past,
  upcoming,
  asOf,
  view = "ready",
  delay = 0,
}: {
  past: readonly TimelineEvent[]
  upcoming: readonly TimelineEvent[]
  asOf: string
  view?: DashboardView
  delay?: number
}) {
  const reduce = useReducedMotion()
  const scrollerRef = useRef<HTMLDivElement>(null)
  const todayRef = useRef<HTMLLIElement>(null)
  const events: PlacedEvent[] = [
    ...past.map((event) => ({ ...event, side: "past" as const })),
    ...upcoming.map((event) => ({ ...event, side: "upcoming" as const })),
  ]
  const [activeId, setActiveId] = useState<string | null>(null)
  const active = events.find((event) => event.id === activeId)
  const activeNote =
    active?.note ??
    (active
      ? `${active.dateLabel} · ${active.title}. Sample date only.`
      : "Hover an event for the sample detail.")
  const showTrack = view === "ready" && events.length > 0

  useEffect(() => {
    const scroller = scrollerRef.current
    const today = todayRef.current
    if (!showTrack || !scroller || !today) return
    const next =
      today.offsetLeft - (scroller.clientWidth - today.offsetWidth) / 2
    scroller.scrollLeft = Math.max(0, next)
  }, [showTrack, events.length])

  return (
    <motion.section
      className="ledger-card ledger-hover p-5"
      {...enterFromCorner(reduce, delay)}
    >
      <h2 className="text-lg font-medium text-white">Credit timeline</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Past events are dimmed. Due dates are yellow. Statement dates are green.
      </p>
      {view === "loading" ? <PanelSkeleton className="mt-4 h-36" /> : null}
      {view === "empty" || (view === "ready" && events.length === 0) ? (
        <PanelEmpty
          title="No data yet"
          detail="Card dues and statement dates will line up here once this preview has them."
        />
      ) : null}
      {showTrack ? (
        <>
          <p className="mt-2 min-h-5 text-xs text-muted-foreground" role="status">
            {activeNote}
          </p>
          <div
            ref={scrollerRef}
            className="mt-4 overflow-x-auto px-4 pb-2"
          >
            <ol className="relative flex min-w-max pt-1 before:pointer-events-none before:absolute before:top-[2.15rem] before:right-4 before:left-4 before:h-px before:bg-white/15">
              {past.map((event, index) => (
                <EventMark
                  key={event.id}
                  event={{ ...event, side: "past" }}
                  index={index}
                  onHover={(next) => setActiveId(next?.id ?? null)}
                />
              ))}
              <li
                ref={todayRef}
                className="relative flex w-14 shrink-0 flex-col items-center px-1"
              >
                <span className="h-4 text-[10px] font-medium tracking-wide text-[#A49CEC]">
                  Today
                </span>
                <span className="relative z-10 flex h-4 items-center">
                  <span className="absolute top-1/2 h-28 w-px -translate-y-1 bg-[#A49CEC]/80" />
                  <span className="size-2 rounded-full bg-[#A49CEC]" />
                </span>
                <span className="mt-2 text-[10px] text-muted-foreground">
                  {formatDayMonth(asOf)}
                </span>
              </li>
              {upcoming.map((event, index) => (
                <EventMark
                  key={event.id}
                  event={{ ...event, side: "upcoming" }}
                  index={past.length + index}
                  onHover={(next) => setActiveId(next?.id ?? null)}
                />
              ))}
            </ol>
          </div>
        </>
      ) : null}
    </motion.section>
  )
}
