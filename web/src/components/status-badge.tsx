import { Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { statusStyle, TONE_CLASSES } from '@/lib/status'
import { cn } from '@/lib/utils'
import type { InstanceStatus } from '@/api/types'

export function StatusBadge({ status }: { status: InstanceStatus }) {
  const style = statusStyle(status)
  return (
    <Badge variant="outline" className={cn('gap-1', TONE_CLASSES[style.tone])}>
      {style.transitional && <Loader2 className="size-3 animate-spin" />}
      {style.label}
    </Badge>
  )
}
