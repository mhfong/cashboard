import { useEffect, useState } from "react"
import { Outlet, useNavigate } from "react-router"
import { CommandPalette } from "@/components/os/CommandPalette.tsx"
import { MobileFab } from "@/components/os/MobileFab.tsx"
import { ShellHeader } from "@/components/layout/ShellHeader.tsx"
import { Sidebar } from "@/components/layout/Sidebar.tsx"
import { useOs } from "@/os/store.tsx"

export function AppShell() {
  const navigate = useNavigate()
  const {
    paletteOpen,
    setPaletteOpen,
    setTxDrawerId,
    setCardModal,
    setTxModal,
    setDeleteTxId,
    resetPageFilters,
    viewEpoch,
    signOut,
  } = useOs()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setPaletteOpen(!paletteOpen)
      } else if (event.key === "Escape") {
        setPaletteOpen(false)
        setTxDrawerId(null)
        setCardModal(null)
        setTxModal(null)
        setDeleteTxId(null)
        setMenuOpen(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [paletteOpen, setPaletteOpen, setTxDrawerId, setCardModal, setTxModal, setDeleteTxId])

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-canvas text-[#e2e8f0]">
      {menuOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <Sidebar
        className={menuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        onNavigate={() => {
          resetPageFilters()
          setMenuOpen(false)
        }}
        onLogout={() => {
          void signOut().then(() => navigate("/login"))
        }}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <ShellHeader onMenu={() => setMenuOpen(true)} />
        <Outlet key={viewEpoch} />
      </div>
      <MobileFab />
      <CommandPalette />
    </div>
  )
}
