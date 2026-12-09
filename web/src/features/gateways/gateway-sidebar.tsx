import { useNavigate } from '@tanstack/react-router'
import {
  BarChart3,
  Cable,
  KeyRound,
  LayoutDashboard,
  Network,
  Package,
  Wrench,
} from 'lucide-react'
import { useGateways } from '@/api/gateways'
import { SectionSidebar } from '@/components/section-sidebar'
import { GatewayDot } from './gateway-badges'

const NAV = [
  { to: '/g/$gateway', label: 'Overview', icon: LayoutDashboard, exact: true },
  { to: '/g/$gateway/endpoints', label: 'Endpoints', icon: Cable, exact: false },
  { to: '/g/$gateway/models', label: 'Models', icon: Package, exact: false },
  { to: '/g/$gateway/keys', label: 'API keys', icon: KeyRound, exact: false },
  { to: '/g/$gateway/usage', label: 'Usage', icon: BarChart3, exact: false },
  { to: '/g/$gateway/mcp', label: 'MCP servers', icon: Wrench, exact: false },
] as const

export function GatewaySidebar({ gatewayId }: { gatewayId: string }) {
  const { data: gateways } = useGateways()
  const navigate = useNavigate()
  const current = gateways?.find((g) => g.id === gatewayId)

  return (
    <SectionSidebar
      param="gateway"
      id={gatewayId}
      currentName={current?.name}
      switcher={{ icon: Network, subtitle: 'AI gateway', label: 'Switch gateway' }}
      list={{
        label: 'Gateways',
        targets: gateways?.map((g) => ({
          id: g.id,
          name: g.name,
          dot: <GatewayDot gateway={g} />,
        })),
      }}
      onSwitch={(id) => navigate({ to: '/g/$gateway', params: { gateway: id } })}
      overview={{ to: '/g', label: 'All gateways', icon: LayoutDashboard }}
      onOverview={() => navigate({ to: '/g' })}
      nav={NAV}
    />
  )
}
