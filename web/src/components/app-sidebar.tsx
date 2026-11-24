import { useNavigate } from '@tanstack/react-router'
import { ChevronsUpDown, Server, Zap } from 'lucide-react'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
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
import { ThemeToggle } from '@/components/theme-toggle'

export function AppSidebar({ backendId }: { backendId: string }) {
  const { data: backends } = useBackends()
  const navigate = useNavigate()
  const current = backends?.find((b) => b.id === backendId)

  return (
    <Sidebar collapsible="icon">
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
      <SidebarContent />
      <SidebarFooter>
        <ThemeToggle />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
