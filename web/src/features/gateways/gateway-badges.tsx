import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { GatewayStatus } from '@/api/gateway-types'
import { GATEWAY_STATE_LABEL, gatewayState, type GatewayState } from './gateway-utils'

const DOT: Record<GatewayState, string> = {
  ready: 'bg-emerald-500',
  unauthorized: 'bg-red-500',
  down: 'bg-red-500',
  unknown: 'bg-muted-foreground/40',
}

export function GatewayDot({ gateway }: { gateway: GatewayStatus | undefined }) {
  const state = gatewayState(gateway)
  return (
    <span
      aria-label={GATEWAY_STATE_LABEL[state]}
      className={cn('inline-block size-2 shrink-0 rounded-full', DOT[state])}
    />
  )
}

export function GatewayStateBadge({ gateway }: { gateway: GatewayStatus | undefined }) {
  const state = gatewayState(gateway)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" className="gap-1.5">
          <GatewayDot gateway={gateway} />
          {GATEWAY_STATE_LABEL[state]}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        {gateway?.error ?? (gateway?.version ? `AI gateway ${gateway.version}` : '…')}
      </TooltipContent>
    </Tooltip>
  )
}
