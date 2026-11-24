import { useMemo } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ErrorState, RelativeTime } from '@/components/common'
import { PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import { Meter } from '@/components/viz/meter'
import { StatTile } from '@/components/viz/stat-tile'
import { useGpus, useInstances, useMetricsSummary } from '@/api/queries'
import type { InstanceStatus } from '@/api/types'
import { formatBytes, formatNumber, formatRatio } from '@/lib/format'
import { seriesColorMap } from '@/lib/instance-colors'
import { PROBLEM_STATUSES, STATUS_STYLES } from '@/lib/status'
import { GpuMemoryBar, gpuListLegend } from '@/features/gpus/gpu-memory-bar'
import { SegmentLegend } from '@/components/viz/segmented-bar'

export function DashboardPage() {
  const { backend } = useParams({ from: '/b/$backend' })
  const summary = useMetricsSummary(backend)
  const { data: instances } = useInstances(backend)
  const { data: gpus } = useGpus(backend)
  const colors = useMemo(() => seriesColorMap(instances ?? []), [instances])

  if (summary.error) return <ErrorState error={summary.error} />
  const s = summary.data
  const totals = s?.totals
  const byStatus = totals?.instances_by_status ?? {}
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0)
  const memRatio = totals && totals.gpu_memory_total_bytes > 0
    ? totals.gpu_memory_used_bytes / totals.gpu_memory_total_bytes
    : null
  const problems = (instances ?? [])
    .filter((i) => PROBLEM_STATUSES.includes(i.status))
    .sort((a, b) => PROBLEM_STATUSES.indexOf(a.status) - PROBLEM_STATUSES.indexOf(b.status))
  const busiest = [...(s?.instances ?? [])]
    .filter((m) => m.pids?.length)
    .sort((a, b) => (b.generation_tokens_per_s ?? 0) - (a.generation_tokens_per_s ?? 0))

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={
          s ? (
            <>
              Node <span className="font-medium">{s.node_id}</span> · sampled{' '}
              <RelativeTime iso={s.sampled_at} />
            </>
          ) : null
        }
      />
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {!totals ? (
            Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)
          ) : (
            <>
              <StatTile
                label="Instances running"
                value={`${byStatus.running ?? 0} of ${total}`}
                sub={statusBreakdown(byStatus)}
              />
              <StatTile
                label="GPU memory used"
                value={formatRatio(memRatio)}
                sub={`${formatBytes(totals.gpu_memory_used_bytes, 0)} of ${formatBytes(totals.gpu_memory_total_bytes, 0)}`}
              >
                <Meter value={memRatio} label="GPU memory used" />
              </StatTile>
              <StatTile
                label="Requests in flight"
                value={formatNumber(totals.requests_running, 0)}
                sub={`${formatNumber(totals.requests_waiting, 0)} waiting`}
              />
              <StatTile
                label="Generation throughput"
                value={`${formatNumber(totals.generation_tokens_per_s, 1)} tok/s`}
                sub={`Prompt ${formatNumber(totals.prompt_tokens_per_s, 1)} tok/s`}
              />
            </>
          )}
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>GPUs</CardTitle>
              <CardAction>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/b/$backend/gpus" params={{ backend }}>
                    Details <ArrowRight />
                  </Link>
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="space-y-5">
              {!gpus && <Skeleton className="h-32" />}
              {gpus?.map((g) => (
                <div key={g.uuid} className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <Link
                      to="/b/$backend/gpus/$uuid"
                      params={{ backend, uuid: g.uuid }}
                      className="font-medium hover:underline"
                    >
                      GPU {g.index} · {g.name}
                    </Link>
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {formatRatio(g.reserved_fraction)} reserved · {formatRatio(g.telemetry?.utilization_ratio)} util
                    </span>
                  </div>
                  <GpuMemoryBar gpu={g} colors={colors} />
                </div>
              ))}
              {gpus && gpus.length > 0 && <SegmentLegend segments={gpuListLegend(gpus, colors)} />}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Needs attention</CardTitle>
            </CardHeader>
            <CardContent>
              {instances && problems.length === 0 && (
                <p className="text-muted-foreground flex items-center gap-2 text-sm">
                  <CheckCircle2 className="size-4 text-[var(--status-good)]" /> All instances are
                  healthy or intentionally stopped.
                </p>
              )}
              <ul className="divide-y">
                {problems.map((i) => (
                  <li key={i.id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                    <div className="min-w-0">
                      <Link
                        to="/b/$backend/instances/$ref"
                        params={{ backend, ref: i.name }}
                        className="font-medium hover:underline"
                      >
                        {i.name}
                      </Link>
                      {i.status_reason && (
                        <p className="text-muted-foreground mt-0.5 text-xs break-words">{i.status_reason}</p>
                      )}
                    </div>
                    <StatusBadge status={i.status} />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        <Card className="py-0">
          <CardHeader className="pt-6">
            <CardTitle>Serving</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Instance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Gen tok/s</TableHead>
                <TableHead className="text-right">Running</TableHead>
                <TableHead className="text-right">Waiting</TableHead>
                <TableHead className="w-40">KV cache</TableHead>
                <TableHead className="text-right">GPU memory</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {busiest.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground h-16 text-center">
                    No instance has a running process.
                  </TableCell>
                </TableRow>
              )}
              {busiest.map((m) => (
                <TableRow key={m.instance_id}>
                  <TableCell>
                    <span className="inline-flex items-center gap-2">
                      <span
                        aria-hidden
                        className="inline-block size-2.5 rounded-[3px]"
                        style={{ backgroundColor: colors.get(m.instance_id) }}
                      />
                      <Link
                        to="/b/$backend/instances/$ref"
                        params={{ backend, ref: m.name }}
                        className="font-medium hover:underline"
                      >
                        {m.name}
                      </Link>
                    </span>
                  </TableCell>
                  <TableCell>
                    {m.status in STATUS_STYLES ? <StatusBadge status={m.status as InstanceStatus} /> : m.status}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(m.generation_tokens_per_s, 1)}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.vllm?.requests_running ?? '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.vllm?.requests_waiting ?? '—'}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Meter value={m.vllm?.kv_cache_usage_ratio} label={`${m.name} KV cache`} />
                      <span className="text-muted-foreground w-10 text-right text-xs tabular-nums">
                        {formatRatio(m.vllm?.kv_cache_usage_ratio)}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatBytes(m.gpu_memory_bytes)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    </>
  )
}

function statusBreakdown(byStatus: Record<string, number>): string {
  const parts = Object.entries(byStatus)
    .filter(([k, n]) => n > 0 && k !== 'running')
    .map(([k, n]) => `${n} ${STATUS_STYLES[k as InstanceStatus]?.label.toLowerCase() ?? k}`)
  return parts.length ? parts.join(' · ') : 'all running'
}
