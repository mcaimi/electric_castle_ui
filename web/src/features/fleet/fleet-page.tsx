import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useDefaultLayout } from 'react-resizable-panels'
import { useQueries } from '@tanstack/react-query'
import { ChevronRight, Server, Zap } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { BackendBadges } from '@/components/backend-badges'
import { CopyButton, Mono } from '@/components/common'
import { StatusBadge } from '@/components/status-badge'
import { StatusPie } from './status-pie'
import { InstanceDrawer } from './instance-drawer'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { Meter } from '@/components/viz/meter'
import { useBackends } from '@/api/backends'
import { queryKeys, useMetricsSummary } from '@/api/queries'
import { backendClient, unwrap } from '@/api/client'
import { formatBytes, formatNumber, formatRatio } from '@/lib/format'
import { POLL } from '@/lib/poll'
import { useIsMobile } from '@/hooks/use-mobile'
import { aggregateSummaries, type FleetTotals } from '@/lib/fleet-totals'
import type { BackendStatus, InstanceView, MetricsSummary } from '@/api/types'

function canRead(b: BackendStatus) {
  return b.reachable && b.scopes.includes('read')
}

export function FleetPage() {
  const { data: backends, isPending, error } = useBackends()

  return (
    <div className="mx-auto w-[95%] py-6">
      <div className="mb-8 flex items-center gap-3">
        <div className="bg-primary text-primary-foreground flex size-10 items-center justify-center rounded-lg">
          <Zap className="size-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Inference</h1>
          <p className="text-muted-foreground text-sm">vLLM Control Plane for registered EC Nodes</p>
        </div>
      </div>
      {error && <p className="text-destructive">Cannot reach the control plane: {error.message}</p>}
      {backends?.length === 0 && (
        <p className="text-muted-foreground">
          No backends configured. Add <code>[[backends]]</code> entries to <code>config.toml</code>.
        </p>
      )}
      {backends && backends.length > 0 && <FleetInstances backends={backends} />}
      {isPending && (
        <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      )}
      <FleetSplit
        nodes={
          <section aria-label="Nodes" className="space-y-3">
            <h2 className="text-muted-foreground text-sm font-medium">
              Nodes{backends ? ` · ${backends.length}` : ''}
            </h2>
            {isPending &&
              Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
            {backends?.map((b) => <BackendRow key={b.id} backend={b} />)}
          </section>
        }
        resources={
          <aside className="md:sticky md:top-6">
            {backends && backends.length > 0 && <FleetResources backends={backends} />}
            {isPending && <Skeleton className="h-96 rounded-xl" />}
          </aside>
        }
      />
    </div>
  )
}

type FleetInstance = { backend: BackendStatus; instance: InstanceView }

/** Every instance on every readable node, one card each. */
function FleetInstances({ backends }: { backends: BackendStatus[] }) {
  const readable = backends.filter(canRead)
  // Same query keys as useInstances, so these share the cache with the per-node pages.
  const results = useQueries({
    queries: readable.map((b) => ({
      queryKey: queryKeys.instances(b.id),
      queryFn: () =>
        unwrap(backendClient(b.id).GET('/api/v1/instances')).then((r) => r.items),
      refetchInterval: POLL.instanceList,
    })),
  })
  const items: FleetInstance[] = results
    .flatMap((r, i) => (r.data ?? []).map((instance) => ({ backend: readable[i], instance })))
    .sort(
      (a, b) =>
        a.instance.name.localeCompare(b.instance.name) ||
        a.backend.name.localeCompare(b.backend.name),
    )
  const loading = readable.length > 0 && results.every((r) => r.isPending)
  // Track the selection by id and resolve it against live data, so the drawer stays current.
  const [selected, setSelected] = useState<{ backendId: string; instanceId: string } | null>(null)
  const target =
    (selected &&
      items.find(
        (i) => i.backend.id === selected.backendId && i.instance.id === selected.instanceId,
      )) ||
    null

  return (
    <section aria-label="Instances" className="mb-8 space-y-3">
      <h2 className="text-muted-foreground text-sm font-medium">
        Instances{loading ? '' : ` · ${items.length}`}
      </h2>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[7fr_3fr]">
        <div className="min-w-0">
          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {Array.from({ length: 3 }, (_, i) => (
                <Skeleton key={i} className="h-28 rounded-xl" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="text-muted-foreground text-sm">No instances on any reachable node.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {items.map(({ backend, instance }) => (
                <InstanceCard
                  key={`${backend.id}/${instance.id}`}
                  backend={backend}
                  instance={instance}
                  onOpen={() => setSelected({ backendId: backend.id, instanceId: instance.id })}
                />
              ))}
            </div>
          )}
        </div>
        <aside className="min-w-0">
          {loading ? (
            <Skeleton className="h-96 rounded-xl" />
          ) : (
            <StatusPie statuses={items.map((i) => i.instance.status)} />
          )}
        </aside>
      </div>
      <InstanceDrawer target={target} onClose={() => setSelected(null)} />
    </section>
  )
}

function InstanceCard({
  backend,
  instance,
  onOpen,
}: {
  backend: BackendStatus
  instance: InstanceView
  onOpen: () => void
}) {
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="flex flex-row items-start justify-between gap-2 px-4">
        <button
          type="button"
          onClick={onOpen}
          className="min-w-0 truncate text-left font-bold hover:underline"
          title={instance.name}
        >
          {instance.name}
        </button>
        <span title={instance.status_reason ?? undefined} className="shrink-0">
          <StatusBadge status={instance.status} />
        </span>
      </CardHeader>
      <CardContent className="space-y-1.5 px-4 text-sm">
        <div className="flex min-h-7 items-center gap-1">
          {instance.endpoint ? (
            <>
              <Mono className="truncate">{instance.endpoint}</Mono>
              <CopyButton value={instance.endpoint} label="Copy endpoint" />
            </>
          ) : (
            <span className="text-muted-foreground text-xs">No endpoint</span>
          )}
        </div>
        <Link
          to="/b/$backend"
          params={{ backend: backend.id }}
          className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-xs"
        >
          <Server className="size-3.5" />
          <span className="truncate">{backend.name}</span>
        </Link>
      </CardContent>
    </Card>
  )
}

// Panels clip by default; keep overflow visible so the resources card can stick while scrolling.
const VISIBLE = { overflow: 'visible' } as const

/** Side-by-side, user-resizable on desktop (layout remembered); stacked on small screens. */
function FleetSplit({ nodes, resources }: { nodes: ReactNode; resources: ReactNode }) {
  const isMobile = useIsMobile()
  const layout = useDefaultLayout({ id: 'fleet-split', storage: localStorage })
  if (isMobile) {
    return (
      <div className="space-y-6">
        {nodes}
        {resources}
      </div>
    )
  }
  return (
    <ResizablePanelGroup
      orientation="horizontal"
      style={VISIBLE}
      defaultLayout={layout.defaultLayout}
      onLayoutChanged={layout.onLayoutChanged}
    >
      <ResizablePanel id="nodes" defaultSize="40" minSize="25" style={VISIBLE}>
        <div className="pr-3">{nodes}</div>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel id="resources" defaultSize="60" minSize="30" style={VISIBLE}>
        <div className="h-full pl-3">{resources}</div>
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}

function BackendRow({ backend }: { backend: BackendStatus }) {
  const { data: summary } = useMetricsSummary(backend.id, canRead(backend))
  const totals = summary?.totals
  const byStatus = totals?.instances_by_status ?? {}
  const instanceCount = Object.values(byStatus).reduce((a, b) => a + b, 0)
  const memRatio =
    totals && totals.gpu_memory_total_bytes > 0
      ? totals.gpu_memory_used_bytes / totals.gpu_memory_total_bytes
      : null

  return (
    <Link to="/b/$backend" params={{ backend: backend.id }} className="group block">
      <Card className="group-hover:border-foreground/20 gap-0 py-4 transition-colors">
        <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4">
          <div className="min-w-40 flex-1">
            <div className="truncate font-medium">{backend.name}</div>
            <div className="text-muted-foreground truncate font-mono text-xs">{backend.id}</div>
            {backend.error && (
              <p className="text-muted-foreground mt-1 truncate text-xs" title={backend.error}>
                {backend.error}
              </p>
            )}
          </div>
          {totals && (
            <dl className="flex items-center gap-6 text-sm">
              <Stat label="GPUs" value={String(summary.gpus.length)} />
              <Stat
                label="Instances"
                value={`${byStatus.running ?? 0}/${instanceCount}`}
                hint="running / total"
              />
              <div className="w-32" title={`${formatBytes(totals.gpu_memory_used_bytes, 0)} of ${formatBytes(totals.gpu_memory_total_bytes, 0)}`}>
                <dt className="text-muted-foreground text-xs">GPU mem {formatRatio(memRatio)}</dt>
                <dd className="pt-1.5">
                  <Meter value={memRatio} label={`${backend.name} GPU memory used`} />
                </dd>
              </div>
            </dl>
          )}
          <div className="flex items-center gap-2">
            <BackendBadges backend={backend} />
            <ChevronRight className="text-muted-foreground group-hover:text-foreground size-4 transition-colors" />
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}

function FleetResources({ backends }: { backends: BackendStatus[] }) {
  const readable = backends.filter(canRead)
  // Same query keys as the per-row hooks, so these share the cache and polling.
  const results = useQueries({
    queries: readable.map((b) => ({
      queryKey: queryKeys.summary(b.id),
      queryFn: () => unwrap(backendClient(b.id).GET('/api/v1/metrics/summary')),
      refetchInterval: POLL.live,
    })),
  })
  const summaries = results.map((r) => r.data).filter((d): d is MetricsSummary => d != null)
  const loading = readable.length > 0 && summaries.length === 0 && results.some((r) => r.isPending)
  const t = aggregateSummaries(summaries)
  const reachable = backends.filter((b) => b.reachable).length

  return (
    <Card>
      <CardHeader>
        <CardTitle>Fleet resources</CardTitle>
        <CardDescription>
          {reachable} of {backends.length} reachable · {t.reporting} reporting metrics
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? <Skeleton className="h-72" /> : <ResourceBreakdown t={t} />}
      </CardContent>
    </Card>
  )
}

function ResourceBreakdown({ t }: { t: FleetTotals }) {
  const usedRatio = t.memoryTotal > 0 ? t.memoryUsed / t.memoryTotal : null
  const reservedRatio = t.memoryTotal > 0 ? t.memoryReserved / t.memoryTotal : null
  const running = t.instancesByStatus.running ?? 0
  const otherStatuses = Object.entries(t.instancesByStatus)
    .filter(([s, n]) => s !== 'running' && n > 0)
    .sort((a, b) => b[1] - a[1])

  return (
    <div className="space-y-6">
      <ResourceMeter
        label="GPU memory used"
        ratio={usedRatio}
        detail={`${formatBytes(t.memoryUsed, 0)} of ${formatBytes(t.memoryTotal, 0)}`}
        free={`${formatBytes(Math.max(0, t.memoryTotal - t.memoryUsed), 0)} free`}
      />
      <ResourceMeter
        label="GPU memory reserved"
        ratio={reservedRatio}
        detail={`${formatBytes(t.memoryReserved, 0)} of ${formatBytes(t.memoryTotal, 0)}`}
        free={`${formatBytes(Math.max(0, t.memoryTotal - t.memoryReserved), 0)} available`}
      />
      <ResourceMeter
        label="GPU utilization"
        ratio={t.utilization}
        detail={`mean over ${t.gpus} GPU${t.gpus === 1 ? '' : 's'}`}
        thresholds={null}
      />

      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-t pt-5 text-sm">
        <Stat label="GPUs" value={String(t.gpus)} big />
        <Stat
          label="Power draw"
          value={t.powerWatts == null ? '—' : `${formatNumber(t.powerWatts, 0)} W`}
          big
        />
        <Stat
          label="Instances running"
          value={`${running} of ${t.instances}`}
          sub={otherStatuses.map(([s, n]) => `${n} ${s}`).join(' · ') || undefined}
          big
        />
        <Stat
          label="Requests in flight"
          value={formatNumber(t.requestsRunning, 0)}
          sub={`${formatNumber(t.requestsWaiting, 0)} waiting`}
          big
        />
        <Stat
          label="Generation"
          value={`${formatNumber(t.generationTokensPerS, 1)} tok/s`}
          big
        />
        <Stat label="Prompt" value={`${formatNumber(t.promptTokensPerS, 1)} tok/s`} big />
      </dl>
    </div>
  )
}

function ResourceMeter({
  label,
  ratio,
  detail,
  free,
  thresholds,
}: {
  label: string
  ratio: number | null
  detail: string
  free?: string
  thresholds?: { warning: number; critical: number } | null
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-lg font-semibold tabular-nums">{formatRatio(ratio)}</span>
      </div>
      <Meter value={ratio} label={label} thresholds={thresholds} />
      <div className="text-muted-foreground flex justify-between gap-2 text-xs tabular-nums">
        <span>{detail}</span>
        {free && <span>{free}</span>}
      </div>
    </div>
  )
}

function Stat({
  label,
  value,
  hint,
  sub,
  big,
}: {
  label: string
  value: string
  hint?: string
  sub?: string
  big?: boolean
}) {
  return (
    <div title={hint}>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className={big ? 'text-lg font-semibold tabular-nums' : 'font-medium tabular-nums'}>
        {value}
      </dd>
      {sub && <dd className="text-muted-foreground text-xs">{sub}</dd>}
    </div>
  )
}
