import { Link, useNavigate } from '@tanstack/react-router'
import {
  BarChart3,
  ChevronsUpDown,
  Cable,
  KeyRound,
  LayoutDashboard,
  Network,
  Package,
  Wrench,
} from 'lucide-react'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui/sidebar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SIDEBAR_BELOW_HEADER } from '@/components/app-sidebar'
import { useGateways } from '@/api/gateways'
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
    <Sidebar collapsible="icon" className={SIDEBAR_BELOW_HEADER}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" tooltip="Switch gateway">
                  <div className="bg-primary text-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg">
                    <Network className="size-4" />
                  </div>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{current?.name ?? gatewayId}</span>
                    <span className="text-muted-foreground truncate text-xs">AI gateway</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-56">
                <DropdownMenuLabel className="text-muted-foreground text-xs">Gateways</DropdownMenuLabel>
                {gateways?.map((g) => (
                  <DropdownMenuItem
                    key={g.id}
                    onSelect={() => navigate({ to: '/g/$gateway', params: { gateway: g.id } })}
                  >
                    <GatewayDot gateway={g} />
                    <span className="truncate">{g.name}</span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate({ to: '/g' })}>
                  <LayoutDashboard className="size-4" />
                  All gateways
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((item) => (
                <SidebarMenuItem key={item.to}>
                  <Link to={item.to} params={{ gateway: gatewayId }} activeOptions={{ exact: item.exact }}>
                    {({ isActive }) => (
                      <SidebarMenuButton isActive={isActive} tooltip={item.label}>
                        <item.icon />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                    )}
                  </Link>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  )
}
