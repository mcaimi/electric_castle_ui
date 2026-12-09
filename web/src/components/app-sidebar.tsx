import { useNavigate } from '@tanstack/react-router'
import { Boxes, Cpu, KeyRound, Layers, LayoutDashboard, ScrollText, Server, Zap } from 'lucide-react'
import { useBackends } from '@/api/backends'
import { ReachabilityDot } from '@/components/backend-badges'
import { SectionSidebar } from '@/components/section-sidebar'

const NAV = [
  { to: '/b/$backend', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { to: '/b/$backend/gpus', label: 'GPUs', icon: Cpu, exact: false },
  { to: '/b/$backend/instances', label: 'Instances', icon: Boxes, exact: false },
  { to: '/b/$backend/runtimes', label: 'Runtimes', icon: Layers, exact: false },
  { to: '/b/$backend/events', label: 'Events', icon: ScrollText, exact: false },
  { to: '/b/$backend/api-keys', label: 'API keys', icon: KeyRound, exact: false, admin: true },
] as const

export function AppSidebar({ backendId }: { backendId: string }) {
  const { data: backends } = useBackends()
  const navigate = useNavigate()
  const current = backends?.find((b) => b.id === backendId)

  return (
    <SectionSidebar
      param="backend"
      id={backendId}
      currentName={current?.name}
      admin={current?.scopes.includes('admin')}
      switcher={{ icon: Zap, subtitle: 'electric_castle', label: 'Switch backend' }}
      list={{
        label: 'Backends',
        targets: backends?.map((b) => ({
          id: b.id,
          name: b.name,
          dot: <ReachabilityDot backend={b} />,
        })),
      }}
      onSwitch={(id) => navigate({ to: '/b/$backend', params: { backend: id } })}
      overview={{ to: '/', label: 'Fleet overview', icon: Server }}
      onOverview={() => navigate({ to: '/' })}
      nav={NAV}
    />
  )
}
