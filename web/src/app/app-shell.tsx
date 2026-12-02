import { useEffect } from 'react'
import { Link, Outlet, useRouter, useRouterState } from '@tanstack/react-router'
import { Network, Server, Zap } from 'lucide-react'
import { ThemeToggleButton } from '@/components/theme-toggle'
import { cn } from '@/lib/utils'

export type Section = 'inference' | 'gateways'

const SECTIONS: { id: Section; label: string; root: '/' | '/g'; icon: typeof Server }[] = [
  { id: 'inference', label: 'Inference', root: '/', icon: Server },
  { id: 'gateways', label: 'Gateways', root: '/g', icon: Network },
]

export function sectionOf(pathname: string): Section {
  return pathname === '/g' || pathname.startsWith('/g/') ? 'gateways' : 'inference'
}

const STORAGE_KEY = 'ec-ui:last-path'

function lastPaths(): Partial<Record<Section, string>> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Record<Section, string>>
  } catch {
    return {}
  }
}

/** Global top bar with the section tabs; each section renders its own layout below it. */
export function AppShell() {
  const router = useRouter()
  const location = useRouterState({ select: (s) => s.location })
  const pathname = location.pathname
  const current = sectionOf(pathname)

  // Remember where the user was in each section, so switching tabs returns there.
  useEffect(() => {
    const paths = lastPaths()
    paths[sectionOf(pathname)] = location.href
    localStorage.setItem(STORAGE_KEY, JSON.stringify(paths))
  }, [pathname, location.href])

  return (
    <div className="flex min-h-svh flex-col">
      <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-20 flex h-(--header-height) shrink-0 items-center gap-4 border-b px-4 backdrop-blur">
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <span className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-md">
            <Zap className="size-3.5" />
          </span>
          <span className="hidden sm:inline">electric_castle</span>
        </Link>
        <nav aria-label="Sections" className="bg-muted text-muted-foreground inline-flex h-8 items-center rounded-lg p-[3px]">
          {SECTIONS.map((s) => {
            const active = s.id === current
            return (
              <Link
                key={s.id}
                to={s.root}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => {
                  // From another section, go back to where the user left it.
                  const last = lastPaths()[s.id]
                  if (!active && last && last !== s.root) {
                    e.preventDefault()
                    router.history.push(last)
                  }
                }}
                className={cn(
                  'inline-flex h-full items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors',
                  active ? 'bg-background text-foreground shadow-sm' : 'hover:text-foreground',
                )}
              >
                <s.icon className="size-4" />
                {s.label}
              </Link>
            )
          })}
        </nav>
        <div className="ml-auto">
          <ThemeToggleButton />
        </div>
      </header>
      <div className="flex flex-1 flex-col">
        <Outlet />
      </div>
    </div>
  )
}
