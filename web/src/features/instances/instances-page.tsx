import { useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CopyButton, ErrorState, Mono, RelativeTime } from '@/components/common'
import { PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import { useInstances } from '@/api/queries'
import type { InstanceStatus, InstanceView } from '@/api/types'
import { STATUS_STYLES } from '@/lib/status'
import { seriesColorMap } from '@/lib/instance-colors'
import { InstanceActions, useCanWrite } from './instance-actions'
import { cn } from '@/lib/utils'
import { placementSummary } from '@/lib/placement'
import { Badge } from '@/components/ui/badge'
import { useRuntimeEngines } from '@/features/runtimes/use-runtime-engines'

const SERVING = new Set<InstanceStatus>(['running', 'starting', 'unhealthy'])

export function filterInstances(
  items: readonly InstanceView[],
  query: string,
  status: InstanceStatus | 'all',
): InstanceView[] {
  const q = query.trim().toLowerCase()
  return items
    .filter((i) => status === 'all' || i.status === status)
    .filter(
      (i) =>
        !q ||
        i.name.toLowerCase().includes(q) ||
        i.spec.model.toLowerCase().includes(q) ||
        (i.spec.served_model_name ?? '').toLowerCase().includes(q),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function InstancesPage() {
  const { backend } = useParams({ from: '/b/$backend' })
  const { data, isPending, error } = useInstances(backend)
  const engines = useRuntimeEngines(backend)
  const canWrite = useCanWrite(backend)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<InstanceStatus | 'all'>('all')
  const colors = useMemo(() => seriesColorMap(data ?? []), [data])
  const rows = useMemo(() => filterInstances(data ?? [], query, status), [data, query, status])

  return (
    <>
      <PageHeader
        title="Instances"
        description="vLLM instances managed by this backend."
        actions={
          canWrite && (
            <Button asChild>
              <Link to="/b/$backend/instances/new" params={{ backend }}>
                <Plus /> New instance
              </Link>
            </Button>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            placeholder="Search name or model"
            className="pl-8"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search instances"
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as InstanceStatus | 'all')}>
          <SelectTrigger className="w-40" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {(Object.keys(STATUS_STYLES) as InstanceStatus[]).map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_STYLES[s].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {data && (
          <span className="text-muted-foreground ml-auto text-sm">
            {rows.length} of {data.length}
          </span>
        )}
      </div>
      {error && <ErrorState error={error} />}
      {isPending && <Skeleton className="h-64 rounded-xl" />}
      {data && (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Placement</TableHead>
                <TableHead>Endpoint</TableHead>
                <TableHead className="text-right">Restarts</TableHead>
                <TableHead>Up</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground h-24 text-center">
                    {data.length === 0 ? 'No instances yet.' : 'No instances match the filters.'}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((inst) => (
                <TableRow key={inst.id}>
                  <TableCell className="max-w-72">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className="inline-block size-2.5 shrink-0 rounded-[3px]"
                        style={{ backgroundColor: colors.get(inst.id) }}
                      />
                      <Link
                        to="/b/$backend/instances/$ref"
                        params={{ backend, ref: inst.name }}
                        className="truncate font-medium hover:underline"
                      >
                        {inst.name}
                      </Link>
                    </div>
                    <div className="text-muted-foreground flex items-center gap-1.5 pl-4.5 text-xs">
                      <span className="truncate" title={inst.spec.model}>
                        {inst.spec.model}
                      </span>
                      {engines.get(inst.spec.runtime_profile) === 'vllm-omni' && (
                        <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[10px] font-normal">
                          omni
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {inst.status_reason ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex">
                            <StatusBadge status={inst.status} />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-sm">{inst.status_reason}</TooltipContent>
                      </Tooltip>
                    ) : (
                      <StatusBadge status={inst.status} />
                    )}
                    {inst.desired_state === 'stopped' && inst.status !== 'stopped' && (
                      <div className="text-muted-foreground mt-1 text-xs">→ stopping</div>
                    )}
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">{placementSummary(inst)}</TableCell>
                  <TableCell>
                    {inst.endpoint ? (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1',
                          !SERVING.has(inst.status) && 'text-muted-foreground opacity-60',
                        )}
                        title={SERVING.has(inst.status) ? undefined : 'Not serving'}
                      >
                        <Mono>{inst.endpoint}</Mono>
                        <CopyButton value={inst.endpoint} label="Copy endpoint" />
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{inst.restart_count}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {inst.status === 'running' ? (
                      <RelativeTime iso={inst.running_since} suffix="" />
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <InstanceActions backend={backend} instance={inst} variant="menu" />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  )
}
