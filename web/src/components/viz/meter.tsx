import { cn } from '@/lib/utils'

export type Severity = 'normal' | 'warning' | 'critical'

export function severityFor(
  ratio: number,
  thresholds: { warning: number; critical: number } | null,
): Severity {
  if (!thresholds) return 'normal'
  if (ratio >= thresholds.critical) return 'critical'
  if (ratio >= thresholds.warning) return 'warning'
  return 'normal'
}

const FILL: Record<Severity, string> = {
  normal: 'var(--viz-accent)',
  warning: 'var(--status-warning)',
  critical: 'var(--status-critical)',
}

/**
 * A single ratio against its limit. The fill carries severity; the track is a lighter step of
 * the accent ramp so the bar reads as one object.
 */
export function Meter({
  value,
  label,
  thresholds = { warning: 0.8, critical: 0.95 },
  className,
}: {
  value: number | null | undefined
  label: string
  thresholds?: { warning: number; critical: number } | null
  className?: string
}) {
  const ratio = value == null || !Number.isFinite(value) ? null : Math.min(1, Math.max(0, value))
  const severity = ratio == null ? 'normal' : severityFor(ratio, thresholds)
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={ratio == null ? undefined : Math.round(ratio * 100)}
      className={cn(
        'h-2 w-full overflow-hidden rounded-full',
        ratio == null ? 'bg-muted' : 'bg-[var(--viz-accent-track)]',
        className,
      )}
    >
      {ratio != null && ratio > 0 && (
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${ratio * 100}%`, backgroundColor: FILL[severity] }}
        />
      )}
    </div>
  )
}
