import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { ChevronsUpDown } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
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

/** Places a sidebar under the global top bar instead of over it. */
export const SIDEBAR_BELOW_HEADER = 'top-(--header-height) h-[calc(100svh-var(--header-height))]!'

/** Any registered route path. Call sites pass literal paths, so typos still fail typecheck. */
type RouteTo = LinkProps['to']

export interface SectionNavItem {
  to: RouteTo
  label: string
  icon: LucideIcon
  /** Match only this exact path, not its children. */
  exact?: boolean
  /** Only show when the current target has admin scope. */
  admin?: boolean
}

/** One row of the switcher dropdown. */
export interface SectionTarget {
  id: string
  name: string
  /** Availability dot for this target. */
  dot: ReactNode
}

interface SectionSidebarProps {
  /** Route param carrying the target id, e.g. 'backend' or 'gateway'. */
  param: string
  /** The current target's id. */
  id: string
  /** The current target's name; falls back to the raw id. */
  currentName?: string
  /** Whether the current target has admin scope (gates `admin` nav items). */
  admin?: boolean
  /** The switcher button: section icon, subtitle, tooltip. */
  switcher: { icon: LucideIcon; subtitle: string; label: string }
  /** The switcher dropdown: section label and all targets. */
  list: { label: string; targets: SectionTarget[] | undefined }
  /** Navigate to another target (typed at the call site). */
  onSwitch: (id: string) => void
  /** The section's overview page entry in the dropdown. */
  overview: { to: RouteTo; label: string; icon: LucideIcon }
  onOverview: () => void
  nav: readonly SectionNavItem[]
}

/**
 * Sidebar chrome shared by the backend and gateway sections: a target switcher
 * dropdown on top, the section's nav list below.
 */
export function SectionSidebar({
  param,
  id,
  currentName,
  admin,
  switcher,
  list,
  onSwitch,
  overview,
  onOverview,
  nav,
}: SectionSidebarProps) {
  // The nav routes are validated against the registered router at the call sites;
  // the dynamic param key is beyond Link's per-route params typing, so assert once.
  const linkProps = (to: RouteTo) => ({ to, params: { [param]: id } }) as LinkProps

  return (
    <Sidebar collapsible="icon" className={SIDEBAR_BELOW_HEADER}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" tooltip={switcher.label}>
                  <div className="bg-primary text-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg">
                    <switcher.icon className="size-4" />
                  </div>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{currentName ?? id}</span>
                    <span className="text-muted-foreground truncate text-xs">
                      {switcher.subtitle}
                    </span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-56">
                <DropdownMenuLabel className="text-muted-foreground text-xs">
                  {list.label}
                </DropdownMenuLabel>
                {list.targets?.map((t) => (
                  <DropdownMenuItem key={t.id} onSelect={() => onSwitch(t.id)}>
                    {t.dot}
                    <span className="truncate">{t.name}</span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onOverview}>
                  <overview.icon className="size-4" />
                  {overview.label}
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
              {nav
                .filter((item) => !item.admin || admin)
                .map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <Link {...linkProps(item.to)} activeOptions={{ exact: item.exact }}>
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
