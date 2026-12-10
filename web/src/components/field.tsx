import type { ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** Labeled form field showing an error message, otherwise the hint, under the control. */
export function Field({
  label,
  error,
  hint,
  className,
  children,
}: {
  label: string
  error?: string
  hint?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label className={cn(error && 'text-destructive')}>{label}</Label>
      {children}
      {error ? <FieldMessage>{error}</FieldMessage> : hint && <p className="text-muted-foreground text-xs">{hint}</p>}
    </div>
  )
}

export function FieldMessage({ children }: { children: ReactNode }) {
  return <p className="text-destructive text-xs">{children}</p>
}
