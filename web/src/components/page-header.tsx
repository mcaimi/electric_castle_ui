import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-muted-foreground mt-1 text-sm">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

/** Stand-in for a view that is not built yet. */
export function Placeholder({ children }: { children: ReactNode }) {
  return (
    <div className="text-muted-foreground flex min-h-48 items-center justify-center rounded-lg border border-dashed p-8 text-sm">
      {children}
    </div>
  )
}
