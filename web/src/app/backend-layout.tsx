import { Outlet, useParams } from '@tanstack/react-router'
import { AppSidebar } from '@/components/app-sidebar'
import { BackendBadges } from '@/components/backend-badges'
import { useBackend, useBackends } from '@/api/backends'
import { SidebarLayout } from '@/app/sidebar-layout'

export function BackendLayout() {
  const { backend: backendId } = useParams({ from: '/b/$backend' })
  const { isSuccess } = useBackends()
  const backend = useBackend(backendId)

  return (
    <SidebarLayout
      sidebar={<AppSidebar backendId={backendId} />}
      title={backend?.name ?? backendId}
      badges={<BackendBadges backend={backend} />}
      notFound={
        isSuccess && !backend ? `No backend named “${backendId}” is configured.` : undefined
      }
    >
      <Outlet />
    </SidebarLayout>
  )
}
