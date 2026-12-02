import { Outlet, useParams } from '@tanstack/react-router'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Separator } from '@/components/ui/separator'
import { AppSidebar } from '@/components/app-sidebar'
import { BackendBadges } from '@/components/backend-badges'
import { useBackend, useBackends } from '@/api/backends'
import { NotFound } from '@/components/not-found'

export function BackendLayout() {
  const { backend: backendId } = useParams({ from: '/b/$backend' })
  const { isSuccess } = useBackends()
  const backend = useBackend(backendId)

  if (isSuccess && !backend) {
    return <NotFound message={`No backend named “${backendId}” is configured.`} />
  }

  return (
    <SidebarProvider className="min-h-[calc(100svh-var(--header-height))]">
      <AppSidebar backendId={backendId} />
      <SidebarInset>
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
          <span className="font-medium">{backend?.name ?? backendId}</span>
          <div className="ml-auto">
            <BackendBadges backend={backend} />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
