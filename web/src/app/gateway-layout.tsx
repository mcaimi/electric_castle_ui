import { Outlet, useParams } from '@tanstack/react-router'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Separator } from '@/components/ui/separator'
import { NotFound } from '@/components/not-found'
import { isUsable, useGateway, useGateways } from '@/api/gateways'
import { GatewaySidebar } from '@/features/gateways/gateway-sidebar'
import { GatewayStateBadge } from '@/features/gateways/gateway-badges'
import { GatewayUnavailable } from '@/features/gateways/gateway-common'

export function GatewayLayout() {
  const { gateway: gatewayId } = useParams({ from: '/g/$gateway' })
  const { isSuccess } = useGateways()
  const gateway = useGateway(gatewayId)

  if (isSuccess && !gateway) {
    return <NotFound message={`No gateway named “${gatewayId}” is configured.`} />
  }

  return (
    <SidebarProvider className="min-h-[calc(100svh-var(--header-height))]">
      <GatewaySidebar gatewayId={gatewayId} />
      <SidebarInset>
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
          <span className="font-medium">{gateway?.name ?? gatewayId}</span>
          <span className="text-muted-foreground font-mono text-xs">{gatewayId}</span>
          <div className="ml-auto">
            <GatewayStateBadge gateway={gateway} />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">
          {gateway && !isUsable(gateway) ? <GatewayUnavailable gateway={gateway} /> : <Outlet />}
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
