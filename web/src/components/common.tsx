import { useEffect, useState, type ReactNode } from 'react'
import { AlertTriangle, Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatDuration, secondsSince } from '@/lib/format'
import { cn } from '@/lib/utils'

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-6"
          aria-label={label}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            void navigator.clipboard?.writeText(value).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1200)
            })
          }}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{copied ? 'Copied' : label}</TooltipContent>
    </Tooltip>
  )
}

/** Re-renders every `intervalMs` so relative times and countdowns stay current. */
export function useNow(intervalMs = 1_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

export function RelativeTime({ iso, suffix = ' ago' }: { iso: string | null | undefined; suffix?: string }) {
  const now = useNow(5_000)
  const s = secondsSince(iso, now)
  if (s == null) return <span className="text-muted-foreground">—</span>
  return (
    <time dateTime={iso!} title={new Date(iso!).toLocaleString()}>
      {s < 5 ? 'just now' : `${formatDuration(s)}${suffix}`}
    </time>
  )
}

export function Countdown({ until }: { until: string }) {
  const now = useNow(1_000)
  const left = Math.max(0, (Date.parse(until) - now) / 1000)
  return <span className="tabular-nums">{left > 0 ? `in ${formatDuration(left)}` : 'now'}</span>
}

export function ErrorState({ error, className }: { error: Error; className?: string }) {
  return (
    <div
      role="alert"
      className={cn(
        'border-destructive/30 bg-destructive/5 text-destructive flex items-start gap-2 rounded-lg border p-4 text-sm',
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>{error.message}</span>
    </div>
  )
}

export function KeyValues({ items, className }: { items: [string, ReactNode][]; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm', className)}>
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="min-w-0 break-words">{v ?? <span className="text-muted-foreground">—</span>}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('font-mono text-xs', className)}>{children}</span>
}
