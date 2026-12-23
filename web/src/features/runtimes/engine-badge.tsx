import { Badge } from '@/components/ui/badge'
import type { RuntimeEngine } from '@/api/types'
import { cn } from '@/lib/utils'
import { ENGINE_LABEL } from './runtime-utils'

/** Outline badge naming a runtime engine. */
export function EngineBadge({ engine, className }: { engine: RuntimeEngine; className?: string }) {
  return (
    <Badge variant="outline" className={cn('font-normal', className)}>
      {ENGINE_LABEL[engine]}
    </Badge>
  )
}
