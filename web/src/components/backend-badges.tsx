import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { BackendStatus } from '@/api/types'

type Health = 'ok' | 'degraded' | 'down' | 'unknown'

export function backendHealth(backend: BackendStatus | undefined): Health {
  if (!backend) return 'unknown'
  if (!backend.reachable) return 'down'
  if (!backend.ready || backend.error) return 'degraded'
  return 'ok'
}

const DOT: Record<Health, string> = {
  ok: 'bg-emerald-500',
  degraded: 'bg-amber-500',
  down: 'bg-red-500',
  unknown: 'bg-muted-foreground/40',
}

const LABEL: Record<Health, string> = {
  ok: 'Ready',
  degraded: 'Degraded',
  down: 'Unreachable',
  unknown: 'Checking…',
}

export function ReachabilityDot({ backend }: { backend: BackendStatus | undefined }) {
  const health = backendHealth(backend)
  return (
    <span
      aria-label={LABEL[health]}
      className={cn('inline-block size-2 shrink-0 rounded-full', DOT[health])}
    />
  )
}

export function BackendBadges({ backend }: { backend: BackendStatus | undefined }) {
  const health = backendHealth(backend)
  const topScope = backend?.scopes.at(-1)
  return (
    <div className="flex items-center gap-2">
      {topScope && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="outline" className="font-mono text-xs">
              {topScope}
            </Badge>
          </TooltipTrigger>
          <TooltipContent>API key scope on this backend</TooltipContent>
        </Tooltip>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="gap-1.5">
            <ReachabilityDot backend={backend} />
            {LABEL[health]}
          </Badge>
        </TooltipTrigger>
        <TooltipContent>
          {backend?.error ?? (backend?.version ? `electric_castle ${backend.version}` : '…')}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}
