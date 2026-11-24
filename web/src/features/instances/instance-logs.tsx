import { useEffect, useRef, useState } from 'react'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { ErrorState } from '@/components/common'
import { ApiError } from '@/api/client'
import { useInstanceLogs, useInstanceRuns } from '@/api/queries'
import { cn } from '@/lib/utils'

const TAILS = [200, 1000, 5000, 10000]

export function InstanceLogs({ backend, instanceRef }: { backend: string; instanceRef: string }) {
  const [tail, setTail] = useState(200)
  const [run, setRun] = useState<number | undefined>(undefined)
  const [follow, setFollow] = useState(true)
  const { data: runs } = useInstanceRuns(backend, instanceRef)
  const { data, error, isFetching } = useInstanceLogs(backend, instanceRef, {
    tail,
    run,
    follow: follow && run === undefined,
  })
  const viewport = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!follow) return
    const el = viewport.current?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')
    if (el) el.scrollTop = el.scrollHeight
  }, [data, follow])

  const noRun = error instanceof ApiError && error.code === 'run_not_found'

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Label className="text-muted-foreground font-normal">Run</Label>
          <Select
            value={run === undefined ? 'latest' : String(run)}
            onValueChange={(v) => setRun(v === 'latest' ? undefined : Number(v))}
          >
            <SelectTrigger className="w-36" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="latest">Latest</SelectItem>
              {runs?.map((r) => (
                <SelectItem key={r.run_no} value={String(r.run_no)}>
                  Run #{r.run_no}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-muted-foreground font-normal">Lines</Label>
          <Select value={String(tail)} onValueChange={(v) => setTail(Number(v))}>
            <SelectTrigger className="w-28" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TAILS.map((t) => (
                <SelectItem key={t} value={String(t)}>
                  {t.toLocaleString()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="follow" checked={follow} onCheckedChange={setFollow} disabled={run !== undefined} />
          <Label htmlFor="follow" className="font-normal">
            Follow
          </Label>
        </div>
        <span className="text-muted-foreground ml-auto text-xs">
          {data?.run_no != null && `run #${data.run_no} · `}
          {data && `${data.lines.length} lines`}
          {isFetching && ' · refreshing'}
        </span>
      </div>
      {error && !noRun && <ErrorState error={error} />}
      <div ref={viewport}>
        <ScrollArea className="bg-muted/40 h-[60vh] rounded-lg border">
          <pre className={cn('p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all')}>
            {noRun || data?.lines.length === 0 ? (
              <span className="text-muted-foreground">No output.</span>
            ) : (
              data?.lines.join('\n')
            )}
          </pre>
        </ScrollArea>
      </div>
    </div>
  )
}
