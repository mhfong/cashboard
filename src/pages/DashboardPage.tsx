import { useSearchParams } from "react-router"
import { readDashboardView } from "@/components/dashboard/panel-state.tsx"
import { ObsidianBoard } from "@/obsidian/board.tsx"

export function DashboardPage() {
  const [params] = useSearchParams()
  const view = readDashboardView(params.get("view"))
  return (
    <section>
      <p className="mb-4 max-w-2xl text-sm text-[#94a3b8]">
        Sample figures for layout only. Nothing here moves money.
      </p>
      <ObsidianBoard view={view} />
    </section>
  )
}
