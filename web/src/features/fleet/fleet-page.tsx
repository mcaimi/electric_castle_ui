import { Link } from '@tanstack/react-router'
import { Zap } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { BackendBadges } from '@/components/backend-badges'
import { useBackends } from '@/api/backends'
import { useMetricsSummary } from '@/api/queries'
import { formatBytes, formatRatio } from '@/lib/format'
import type { BackendStatus } from '@/api/types'

export function FleetPage() {
  const { data: backends, isPending, error } = useBackends()

  return (
    <div className="mx-auto max-w-6xl p-6">
      <div className="mb-8 flex items-center gap-3">
        <div className="bg-primary text-primary-foreground flex size-10 items-center justify-center rounded-lg">
          <Zap className="size-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">electric_castle</h1>
          <p className="text-muted-foreground text-sm">vLLM managers configured in this console</p>
        </div>
      </div>
      {error && <p className="text-destructive">Cannot reach the console server: {error.message}</p>}
      {backends?.length === 0 && (
        <p className="text-muted-foreground">
          No backends configured. Add <code>[[backends]]</code> entries to <code>config.toml</code>.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isPending &&
          Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-40 rounded-xl" />)}
        {backends?.map((b) => <BackendCard key={b.id} backend={b} />)}
      </div>
    </div>
  )
}

function BackendCard({ backend }: { backend: BackendStatus }) {
  const canRead = backend.reachable && backend.scopes.includes('read')
  const { data: summary } = useMetricsSummary(backend.id, canRead)
  const totals = summary?.totals
  const byStatus = totals?.instances_by_status ?? {}
  const instanceCount = Object.values(byStatus).reduce((a, b) => a + b, 0)
  const reserved = summary?.gpus.length
    ? summary.gpus.reduce((a, g) => a + g.memory_reserved_ratio, 0) / summary.gpus.length
    : null

  return (
    <Link to="/b/$backend" params={{ backend: backend.id }} className="group">
      <Card className="group-hover:border-foreground/20 h-full transition-colors">
        <CardHeader>
          <CardTitle className="truncate">{backend.name}</CardTitle>
          <CardDescription className="font-mono text-xs">{backend.id}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <BackendBadges backend={backend} />
          {backend.error && <p className="text-muted-foreground text-xs">{backend.error}</p>}
          {totals && (
            <dl className="grid grid-cols-3 gap-2 text-sm">
              <Stat label="GPUs" value={String(summary.gpus.length)} />
              <Stat
                label="Instances"
                value={`${byStatus.running ?? 0}/${instanceCount}`}
                hint="running / total"
              />
              <Stat label="Reserved" value={formatRatio(reserved)} />
              <Stat
                label="GPU mem used"
                value={formatBytes(totals.gpu_memory_used_bytes, 0)}
                className="col-span-3"
              />
            </dl>
          )}
        </CardContent>
      </Card>
    </Link>
  )
}

function Stat({
  label,
  value,
  hint,
  className,
}: {
  label: string
  value: string
  hint?: string
  className?: string
}) {
  return (
    <div className={className} title={hint}>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  )
}
