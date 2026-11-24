import { useMemo, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { ChevronDown, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ErrorState } from '@/components/common'
import { EventsTable, shortType } from '@/components/events-table'
import { PageHeader } from '@/components/page-header'
import { EVENT_KEEP, EVENT_TYPES, useBackendEvents, type EventFilter } from '@/api/events'
import { useInstances } from '@/api/queries'

export const RANGES = [
  { key: '1h', label: 'Last hour', seconds: 3_600 },
  { key: '6h', label: 'Last 6 hours', seconds: 21_600 },
  { key: '24h', label: 'Last 24 hours', seconds: 86_400 },
  { key: '7d', label: 'Last 7 days', seconds: 604_800 },
  { key: '30d', label: 'Last 30 days', seconds: 2_592_000 },
] as const
type RangeKey = (typeof RANGES)[number]['key']

/** The lower bound is fixed when the range is picked, so the query key stays stable while polling. */
export function sinceFor(range: RangeKey, now = Date.now()): string {
  const r = RANGES.find((x) => x.key === range)!
  return new Date(now - r.seconds * 1000).toISOString()
}

export function EventsPage() {
  const { backend } = useParams({ from: '/b/$backend' })
  const { data: instances } = useInstances(backend)
  const [instanceId, setInstanceId] = useState<string | null>(null)
  const [types, setTypes] = useState<string[]>([])
  const [range, setRange] = useState<RangeKey>('24h')
  const [since, setSince] = useState(() => sinceFor('24h'))
  const [live, setLive] = useState(true)

  const filter: EventFilter = useMemo(() => ({ instanceId, types, since }), [instanceId, types, since])
  const { data, error, isPending, isFetching } = useBackendEvents(backend, filter, live)
  const names = useMemo(() => new Map((instances ?? []).map((i) => [i.id, i.name])), [instances])
  const sortedInstances = useMemo(
    () => [...(instances ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [instances],
  )

  const toggleType = (t: string, on: boolean) =>
    setTypes((cur) => (on ? [...cur, t] : cur.filter((x) => x !== t)))

  return (
    <>
      <PageHeader title="Events" description="Lifecycle, scheduling and supervision events from this backend." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select
          value={range}
          onValueChange={(v) => {
            setRange(v as RangeKey)
            setSince(sinceFor(v as RangeKey))
          }}
        >
          <SelectTrigger className="w-40" aria-label="Time range">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RANGES.map((r) => (
              <SelectItem key={r.key} value={r.key}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={instanceId ?? 'all'} onValueChange={(v) => setInstanceId(v === 'all' ? null : v)}>
          <SelectTrigger className="w-48" aria-label="Instance">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All instances</SelectItem>
            {sortedInstances.map((i) => (
              <SelectItem key={i.id} value={i.id}>
                {i.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="font-normal">
              {types.length === 0
                ? 'All event types'
                : types.length === 1
                  ? shortType(types[0])
                  : `${types.length} event types`}
              <ChevronDown className="text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60">
            <DropdownMenuLabel className="text-muted-foreground text-xs">Event types</DropdownMenuLabel>
            {EVENT_TYPES.map((t) => (
              <DropdownMenuCheckboxItem
                key={t}
                checked={types.includes(t)}
                onCheckedChange={(c) => toggleType(t, c === true)}
                onSelect={(e) => e.preventDefault()}
                className="font-mono text-xs"
              >
                {t}
              </DropdownMenuCheckboxItem>
            ))}
            {types.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setTypes([])}>Clear selection</DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="ml-auto flex items-center gap-4">
          <span className="text-muted-foreground flex items-center gap-1.5 text-sm">
            {data?.catchingUp && (
              <>
                <Loader2 className="size-3.5 animate-spin" /> loading history ·
              </>
            )}
            {data && `${data.events.length.toLocaleString()} ${data.events.length === 1 ? 'event' : 'events'}`}
            {data && data.events.length >= EVENT_KEEP && ' (newest shown)'}
          </span>
          <div className="flex items-center gap-2">
            <Switch id="live" checked={live} onCheckedChange={setLive} />
            <Label htmlFor="live" className="font-normal">
              Live
              {live && isFetching && !data?.catchingUp && <span className="sr-only"> (refreshing)</span>}
            </Label>
          </div>
        </div>
      </div>
      {error && <ErrorState error={error} className="mb-4" />}
      {isPending ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : (
        data && (
          <EventsTable
            events={data.events}
            backend={backend}
            instances={names}
            empty="No events match the filters in this time range."
          />
        )
      )}
    </>
  )
}
