import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { ChevronRight, Thermometer, Zap } from 'lucide-react'
import { useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ErrorState, KeyValues, Mono, RelativeTime } from '@/components/common'
import { PageHeader } from '@/components/page-header'
import { Meter } from '@/components/viz/meter'
import { SegmentLegend } from '@/components/viz/segmented-bar'
import { useGpu, useGpus, useInstances } from '@/api/queries'
import { formatBytes, formatNumber, formatRatio } from '@/lib/format'
import { seriesColorMap } from '@/lib/instance-colors'
import { GpuMemoryBar, gpuListLegend } from './gpu-memory-bar'
import { RemoveGpuButton } from './remove-gpu-button'

export function useInstanceColors(backend: string) {
  const { data: instances } = useInstances(backend)
  return useMemo(() => seriesColorMap(instances ?? []), [instances])
}

export function GpusPage() {
  const { backend } = useParams({ from: '/b/$backend' })
  const { data: gpus, isPending, error } = useGpus(backend)
  const colors = useInstanceColors(backend)

  return (
    <>
      <PageHeader
        title="GPUs"
        description="Memory reserved by each instance, memory held by unmanaged processes, and live telemetry."
      />
      {error && <ErrorState error={error} />}
      {isPending && <Skeleton className="h-64 rounded-xl" />}
      {gpus && (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>GPU</TableHead>
                <TableHead className="min-w-64">Memory</TableHead>
                <TableHead className="w-40">Utilization</TableHead>
                <TableHead className="text-right">Power</TableHead>
                <TableHead className="text-right">Temp</TableHead>
                <TableHead className="w-16" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {gpus.map((g) => {
                const t = g.telemetry
                return (
                  <TableRow key={g.uuid} className={g.present ? undefined : 'opacity-60'}>
                    <TableCell className="tabular-nums">{g.index}</TableCell>
                    <TableCell>
                      <Link
                        to="/b/$backend/gpus/$uuid"
                        params={{ backend, uuid: g.uuid }}
                        className="font-medium hover:underline"
                      >
                        {g.name}
                      </Link>
                      <div className="text-muted-foreground flex items-center gap-2 text-xs">
                        <span>{g.vendor}</span>
                        {!g.present && <Badge variant="destructive">missing</Badge>}
                        {g.mig_enabled && <Badge variant="outline">MIG</Badge>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1.5">
                        <GpuMemoryBar gpu={g} colors={colors} />
                        <div className="text-muted-foreground flex justify-between text-xs tabular-nums">
                          <span>
                            {formatRatio(g.reserved_fraction)} reserved
                            {t && ` · ${formatBytes(t.memory_used_bytes)} used`}
                          </span>
                          <span>{formatBytes(g.memory_total_bytes, 0)}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1.5">
                        <Meter value={t?.utilization_ratio} label="Utilization" thresholds={null} />
                        <div className="text-muted-foreground text-xs tabular-nums">
                          {formatRatio(t?.utilization_ratio)}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {t?.power_watts != null ? `${formatNumber(t.power_watts, 0)} W` : '—'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {t?.temperature_celsius != null
                        ? `${formatNumber(t.temperature_celsius, 0)} °C`
                        : '—'}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <RemoveGpuButton backend={backend} gpu={g} variant="icon" />
                        <Link to="/b/$backend/gpus/$uuid" params={{ backend, uuid: g.uuid }}>
                          <ChevronRight className="text-muted-foreground size-4" />
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <div className="border-t px-4 py-3">
            <SegmentLegend segments={gpuListLegend(gpus, colors)} />
          </div>
        </Card>
      )}
    </>
  )
}

export function GpuDetailPage() {
  const { backend, uuid } = useParams({ from: '/b/$backend/gpus/$uuid' })
  const { data: gpu, isPending, error } = useGpu(backend, uuid)
  const colors = useInstanceColors(backend)
  const navigate = useNavigate()

  if (error) return <ErrorState error={error} />
  if (isPending || !gpu) return <Skeleton className="h-96 rounded-xl" />
  const t = gpu.telemetry

  return (
    <>
      <PageHeader
        title={`GPU ${gpu.index} · ${gpu.name}`}
        description={<Mono>{gpu.uuid}</Mono>}
        actions={
          !gpu.present && (
            <div className="flex items-center gap-2">
              <Badge variant="destructive">Not detected at last startup</Badge>
              <RemoveGpuButton
                backend={backend}
                gpu={gpu}
                afterRemove={() => navigate({ to: '/b/$backend/gpus', params: { backend } })}
              />
            </div>
          )
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Memory</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <GpuMemoryBar gpu={gpu} colors={colors} variant="tall" legend />
            <KeyValues
              items={[
                ['Total', formatBytes(gpu.memory_total_bytes)],
                ['Reserved', `${formatRatio(gpu.reserved_fraction, 1)} of total`],
                ['Used (measured)', t ? `${formatBytes(t.memory_used_bytes)} · ${formatRatio(t.memory_used_ratio)}` : null],
                ['Unmanaged', gpu.foreign_memory_bytes != null ? formatBytes(gpu.foreign_memory_bytes) : 'not attributable'],
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Telemetry</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {t ? (
              <>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Utilization</span>
                    <span className="tabular-nums">{formatRatio(t.utilization_ratio)}</span>
                  </div>
                  <Meter value={t.utilization_ratio} label="Utilization" thresholds={null} />
                </div>
                <KeyValues
                  items={[
                    ['Power', t.power_watts != null ? <span className="inline-flex items-center gap-1"><Zap className="size-3.5" />{formatNumber(t.power_watts, 0)} W</span> : null],
                    ['Temperature', t.temperature_celsius != null ? <span className="inline-flex items-center gap-1"><Thermometer className="size-3.5" />{formatNumber(t.temperature_celsius, 0)} °C</span> : null],
                    ['Sampled', <RelativeTime iso={t.sampled_at} />],
                  ]}
                />
              </>
            ) : (
              <p className="text-muted-foreground text-sm">No telemetry for this GPU.</p>
            )}
            <KeyValues
              items={[
                ['Vendor', gpu.vendor],
                ['PCI bus', <Mono>{gpu.pci_bus_id}</Mono>],
                ['Node', gpu.node_id],
                ['MIG', gpu.mig_enabled ? 'enabled' : 'disabled'],
                ['Last seen', <RelativeTime iso={gpu.last_seen} />],
              ]}
            />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2 py-0">
          <CardHeader className="pt-6">
            <CardTitle>Reservations</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Instance</TableHead>
                <TableHead className="text-right">Fraction</TableHead>
                <TableHead className="text-right">Memory</TableHead>
                <TableHead>Mode</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {gpu.reservations.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-muted-foreground text-center">
                    No reservations
                  </TableCell>
                </TableRow>
              )}
              {gpu.reservations.map((r) => (
                <TableRow key={r.instance_id}>
                  <TableCell>
                    <span className="inline-flex items-center gap-2">
                      <span
                        aria-hidden
                        className="inline-block size-2.5 rounded-[3px]"
                        style={{ backgroundColor: colors.get(r.instance_id) ?? 'var(--series-other)' }}
                      />
                      <Link
                        to="/b/$backend/instances/$ref"
                        params={{ backend, ref: r.instance_name }}
                        className="hover:underline"
                      >
                        {r.instance_name}
                      </Link>
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatRatio(r.memory_fraction, 1)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatBytes(r.memory_fraction * gpu.memory_total_bytes)}
                  </TableCell>
                  <TableCell>{r.exclusive ? 'exclusive' : 'shared'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        <Card className="py-0">
          <CardHeader className="pt-6">
            <CardTitle>Processes</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>PID</TableHead>
                <TableHead className="text-right">Memory</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {gpu.processes.length === 0 && (
                <TableRow>
                  <TableCell colSpan={2} className="text-muted-foreground text-center">
                    No processes
                  </TableCell>
                </TableRow>
              )}
              {gpu.processes.map((p) => (
                <TableRow key={p.pid}>
                  <TableCell className="font-mono text-xs">{p.pid}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {p.used_bytes != null ? formatBytes(p.used_bytes) : 'n/a'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    </>
  )
}
