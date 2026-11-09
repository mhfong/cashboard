import { useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { Badge } from "@/components/ui/badge.tsx"
import { enterFromCorner } from "@/components/dashboard/enter.ts"
import type { TimelineEvent } from "@/lib/dashboard.ts"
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
  delay = 0,
}: {
  past: readonly TimelineEvent[]
  upcoming: readonly TimelineEvent[]
  delay?: number
}) {
  const reduce = useReducedMotion()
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

  return (
    <motion.section
      className="ledger-card ledger-hover p-5"
      {...enterFromCorner(reduce, delay)}
    >
      <h2 className="text-lg font-medium text-white">Credit timeline</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Past events are dimmed. Due dates are yellow. Statement dates are green.
      </p>
      <p className="mt-2 min-h-5 text-xs text-muted-foreground" role="status">
        {activeNote}
      </p>
      {events.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          No sample credit events.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto pb-2">
          <ol className="relative flex min-w-max pt-1 before:absolute before:top-[2.15rem] before:right-0 before:left-0 before:h-px before:bg-white/15">
            {events.map((event, index) => (
              <EventMark
                key={event.id}
                event={event}
                index={index}
                onHover={(next) => setActiveId(next?.id ?? null)}
              />
            ))}
          </ol>
        </div>
      )}
    </motion.section>
  )
}
