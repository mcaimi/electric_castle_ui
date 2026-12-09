import { Outlet, useParams } from '@tanstack/react-router'
import { SidebarLayout } from '@/app/sidebar-layout'
import { isUsable, useGateway, useGateways } from '@/api/gateways'
import { GatewaySidebar } from '@/features/gateways/gateway-sidebar'
import { GatewayStateBadge } from '@/features/gateways/gateway-badges'
import { GatewayUnavailable } from '@/features/gateways/gateway-common'

export function GatewayLayout() {
  const { gateway: gatewayId } = useParams({ from: '/g/$gateway' })
  const { isSuccess } = useGateways()
  const gateway = useGateway(gatewayId)

  return (
    <SidebarLayout
      sidebar={<GatewaySidebar gatewayId={gatewayId} />}
      title={gateway?.name ?? gatewayId}
      id={gatewayId}
      badges={<GatewayStateBadge gateway={gateway} />}
      notFound={
        isSuccess && !gateway ? `No gateway named “${gatewayId}” is configured.` : undefined
      }
    >
      {gateway && !isUsable(gateway) ? <GatewayUnavailable gateway={gateway} /> : <Outlet />}
    </SidebarLayout>
  )
}
