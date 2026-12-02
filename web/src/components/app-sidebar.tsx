import { Link, useNavigate } from '@tanstack/react-router'
import { Boxes, ChevronsUpDown, Cpu, KeyRound, Layers, LayoutDashboard, ScrollText, Server, Zap } from 'lucide-react'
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
import { useBackends } from '@/api/backends'
import { ReachabilityDot } from '@/components/backend-badges'

/** Places a sidebar under the global top bar instead of over it. */
export const SIDEBAR_BELOW_HEADER = 'top-(--header-height) h-[calc(100svh-var(--header-height))]!'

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
    <Sidebar collapsible="icon" className={SIDEBAR_BELOW_HEADER}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" tooltip="Switch backend">
                  <div className="bg-primary text-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg">
                    <Zap className="size-4" />
                  </div>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{current?.name ?? backendId}</span>
                    <span className="text-muted-foreground truncate text-xs">electric_castle</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-56">
                <DropdownMenuLabel className="text-muted-foreground text-xs">
                  Backends
                </DropdownMenuLabel>
                {backends?.map((b) => (
                  <DropdownMenuItem
                    key={b.id}
                    onSelect={() => navigate({ to: '/b/$backend', params: { backend: b.id } })}
                  >
                    <ReachabilityDot backend={b} />
                    <span className="truncate">{b.name}</span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate({ to: '/' })}>
                  <Server className="size-4" />
                  Fleet overview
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
              {NAV.filter((item) => !('admin' in item) || current?.scopes.includes('admin')).map((item) => (
                <SidebarMenuItem key={item.to}>
                  <Link
                    to={item.to}
                    params={{ backend: backendId }}
                    activeOptions={{ exact: item.exact }}
                  >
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
