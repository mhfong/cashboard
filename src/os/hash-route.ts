export type HashDocument = {
  pathname: string
  search: string
  hash: string
}

function appRoot(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "")
  return trimmed && trimmed !== "/" ? trimmed : ""
}

// Old document paths such as /cashboard/billing become /cashboard/#/billing.
// The Vite base stays on the document URL. It is not a hash prefix.
export function legacyDocumentToHash(location: HashDocument, baseUrl = "/"): string | null {
  if (location.hash.startsWith("#/")) return null

  const root = appRoot(baseUrl)
  const pathname = location.pathname || "/"
  let route = pathname
  if (root) {
    if (pathname === root || pathname === `${root}/`) return null
    if (!pathname.startsWith(`${root}/`)) return null
    route = pathname.slice(root.length)
  }
  if (route.length > 1 && route.endsWith("/")) route = route.slice(0, -1)
  if (route === "" || route === "/" || route === "/index.html") return null

  return `${root || ""}/${location.search}#${route}`
}

export function installLegacyHashRedirect(
  location: HashDocument,
  history: { replaceState: (data: unknown, unused: string, url?: string | URL | null) => void },
  baseUrl = "/"
): boolean {
  const next = legacyDocumentToHash(location, baseUrl)
  if (!next) return false
  history.replaceState(null, "", next)
  return true
}
