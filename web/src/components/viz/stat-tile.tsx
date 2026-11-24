import type { ReactNode } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/** Label + value (+ optional supporting line or figure). The number is the chart. */
export function StatTile({
  label,
  value,
  sub,
  children,
  className,
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <Card className={cn('gap-0 py-4', className)}>
      <CardContent className="space-y-1 px-4">
        <div className="text-muted-foreground text-xs">{label}</div>
        <div className="text-2xl font-semibold tracking-tight">{value}</div>
        {sub && <div className="text-muted-foreground text-xs">{sub}</div>}
        {children && <div className="pt-2">{children}</div>}
      </CardContent>
    </Card>
  )
}
