import { motion, useReducedMotion } from "framer-motion"
import { Badge } from "@/components/ui/badge.tsx"
import { enterFromCorner } from "@/components/dashboard/enter.ts"
import { HoverNote } from "@/components/dashboard/HoverNote.tsx"
import type { TimelineEvent } from "@/lib/dashboard.ts"
import { cn } from "@/lib/utils.ts"

function TimelineGroup({
  title,
  side,
  events,
  empty,
}: {
  title: string
  side: "past" | "upcoming"
  events: readonly TimelineEvent[]
  empty: string
}) {
  const reduce = useReducedMotion()
  const upcoming = side === "upcoming"

  return (
    <div>
      <h3 className="text-sm font-medium text-white">{title}</h3>
      {events.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ol className="relative mt-4 ml-2 border-l border-white/10">
          {events.map((event, index) => (
            <motion.li
              key={event.id}
              className="relative pb-5 pl-6 last:pb-0"
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: reduce ? 0 : 0.35,
                delay: reduce ? 0 : 0.04 * index,
              }}
            >
              <span
                className={cn(
                  "absolute top-1.5 -left-[5px] size-2.5 rounded-full",
                  upcoming ? "bg-orange" : "bg-white/35"
                )}
              />
              <HoverNote
                label={event.detail}
                note={
                  event.note ??
                  `${event.dateLabel} · ${event.title}. Sample date only.`
                }
              >
                <div
                  tabIndex={0}
                  className="rounded-xl px-2 py-1 outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-muted-foreground">
                      {event.dateLabel}
                    </span>
                    <Badge variant="outline" className="border-white/10">
                      {upcoming ? "Upcoming" : "Past"}
                    </Badge>
                    <Badge variant="outline" className="border-white/10">
                      {event.kind === "statement" ? "Statement" : "Due"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-white">{event.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {event.detail}
                  </p>
                </div>
              </HoverNote>
            </motion.li>
          ))}
        </ol>
      )}
    </div>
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

  return (
    <motion.section
      className="ledger-card ledger-hover p-5"
      {...enterFromCorner(reduce, delay)}
    >
      <h2 className="text-lg font-medium text-white">Credit timeline</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Past month and upcoming dues for every sample card, plus bill dates.
      </p>
      <div className="mt-5 grid gap-8">
        <TimelineGroup
          title="Past month"
          side="past"
          events={past}
          empty="No sample events in the past month."
        />
        <TimelineGroup
          title="Upcoming"
          side="upcoming"
          events={upcoming}
          empty="No upcoming sample dues."
        />
      </div>
    </motion.section>
  )
}
