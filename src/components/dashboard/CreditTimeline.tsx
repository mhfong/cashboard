import { Badge } from "@/components/ui/badge.tsx"
import type { TimelineEvent } from "@/lib/dashboard.ts"

function EventColumn({
  title,
  events,
  empty,
}: {
  title: string
  events: readonly TimelineEvent[]
  empty: string
}) {
  return (
    <div>
      <h3 className="text-sm font-medium text-white">{title}</h3>
      {events.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2">
          {events.map((event) => (
            <li
              key={event.id}
              className="flex items-start gap-3 border-b border-white/8 py-3 last:border-0"
            >
              <span className="w-14 shrink-0 text-sm text-muted-foreground">
                {event.dateLabel}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-white">{event.title}</span>
                <span className="block text-sm text-muted-foreground">
                  {event.detail}
                </span>
              </span>
              <Badge variant="outline" className="border-white/10">
                {event.kind === "statement" ? "Statement" : "Due"}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function CreditTimeline({
  past,
  upcoming,
}: {
  past: readonly TimelineEvent[]
  upcoming: readonly TimelineEvent[]
}) {
  return (
    <section className="ledger-card p-5">
      <h2 className="text-lg font-medium text-white">Credit timeline</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Past month, upcoming dues, and statement dates. Sample only.
      </p>
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <EventColumn
          title="Past month"
          events={past}
          empty="No sample events in the past month."
        />
        <EventColumn
          title="Upcoming"
          events={upcoming}
          empty="No upcoming sample dues."
        />
      </div>
    </section>
  )
}
