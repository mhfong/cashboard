import { useEffect } from "react"

export function PageTitle({ title }: { title: string }) {
  useEffect(() => {
    document.title = `${title} · CashBoard`
  }, [title])
  return null
}

export function PageHeading({
  title,
  detail,
}: {
  title: string
  detail?: string
}) {
  return (
    <header className="mb-5">
      <PageTitle title={title} />
      <h1 className="text-[1.65rem] font-medium tracking-tight text-white">
        {title}
      </h1>
      {detail ? (
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{detail}</p>
      ) : null}
    </header>
  )
}
