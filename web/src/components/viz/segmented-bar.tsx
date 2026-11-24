import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export interface Segment {
  key: string
  label: string
  value: number
  /** CSS color for the fill; ignored when `className` provides one. */
  color?: string
  className?: string
  /** Formatted amount for tooltips and labels. */
  display?: string
  /** Text inside a tall block must be near-black on light fills (yellow). */
  darkText?: boolean
}

/** Smallest share a tall block needs before it prints its label (keeps text from clipping). */
const LABEL_MIN_SHARE = 0.14

/**
 * One whole split into parts. `thin` (8px, no text) sits beside rows that already give the
 * figures; `tall` (28px) prints each part's share inside its block when it fits. The
 * remainder of `total` is drawn as the empty track.
 */
export function SegmentedBar({
  segments,
  total,
  variant = 'thin',
  label,
  className,
}: {
  segments: Segment[]
  total: number
  variant?: 'thin' | 'tall'
  label: string
  className?: string
}) {
  const visible = segments.filter((s) => s.value > 0)
  const used = visible.reduce((a, s) => a + s.value, 0)
  const free = Math.max(0, total - used)
  const tall = variant === 'tall'
  const pct = (v: number) => (total > 0 ? (v / total) * 100 : 0)
  const summary = visible
    .map((s) => `${s.label} ${s.display ?? ''} (${pct(s.value).toFixed(0)}%)`)
    .join(', ')

  return (
    <div
      role="img"
      aria-label={`${label}: ${summary || 'empty'}`}
      className={cn('flex w-full gap-[2px]', tall ? 'h-7' : 'h-2', className)}
    >
      {visible.map((s) => {
        const share = total > 0 ? s.value / total : 0
        return (
          <Tooltip key={s.key}>
            <TooltipTrigger asChild>
              <div
                tabIndex={0}
                className={cn(
                  'flex min-w-[3px] items-center overflow-visible outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  tall ? 'rounded-[4px] px-2' : 'rounded-full',
                  s.className,
                )}
                style={{ width: `${pct(s.value)}%`, backgroundColor: s.className ? undefined : s.color }}
              >
                {tall && share >= LABEL_MIN_SHARE && (
                  <span
                    className={cn(
                      'truncate text-xs font-medium',
                      s.darkText ? 'text-[#0b0b0b]' : 'text-white',
                    )}
                  >
                    {(share * 100).toFixed(0)}%
                  </span>
                )}
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <span className="font-medium">{s.label}</span>
              {s.display && <span className="ml-2 tabular-nums">{s.display}</span>}
              <span className="text-background/70 ml-2">{(share * 100).toFixed(1)}%</span>
            </TooltipContent>
          </Tooltip>
        )
      })}
      {free > 0 && (
        <div
          aria-hidden
          className={cn('bg-[var(--viz-track)]', tall ? 'rounded-[4px]' : 'rounded-full')}
          style={{ width: `${pct(free)}%` }}
        />
      )}
    </div>
  )
}

/** Legend for a segmented bar: names only, in block order, with a swatch beside each. */
export function SegmentLegend({ segments, className }: { segments: Segment[]; className?: string }) {
  return (
    <ul className={cn('text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs', className)}>
      {segments.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={cn('inline-block size-2.5 rounded-[3px]', s.className)}
            style={{ backgroundColor: s.className ? undefined : s.color }}
          />
          {s.label}
        </li>
      ))}
    </ul>
  )
}
