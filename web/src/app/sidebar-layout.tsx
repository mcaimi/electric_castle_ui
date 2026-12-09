import type { ReactNode } from 'react'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Separator } from '@/components/ui/separator'
import { NotFound } from '@/components/not-found'

/**
 * Shared shell for the per-target sections (backend, gateway): section sidebar,
 * a header with the target's name and status badges, and the page body.
 */
export function SidebarLayout({
  sidebar,
  title,
  id,
  badges,
  notFound,
  children,
}: {
  /** The section's sidebar element. */
  sidebar: ReactNode
  /** Target name; callers fall back to the raw id while the target list loads. */
  title: string
  /** Raw target id, shown in mono next to the title. */
  id?: string
  /** Status badges, right-aligned in the header. */
  badges: ReactNode
  /** When set, the shell is replaced by a NotFound page carrying this message. */
  notFound?: string
  children: ReactNode
}) {
  if (notFound) return <NotFound message={notFound} />

  return (
    <SidebarProvider className="min-h-[calc(100svh-var(--header-height))]">
      {sidebar}
      <SidebarInset>
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
          <span className="font-medium">{title}</span>
          {id && <span className="text-muted-foreground font-mono text-xs">{id}</span>}
          <div className="ml-auto">{badges}</div>
        </header>
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  )
}
