import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronRight, Network, Zap } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState, useNow } from '@/components/common'
import {
  endpointsQuery,
  gatewayFeatures,
  isUsable,
  keysQuery,
  modelsQuery,
  useAcrossGateways,
  useGateways,
  usageQuery,
} from '@/api/gateways'
import type { GatewayStatus, GwKey, GwUsageReport, GwUsageRow } from '@/api/gateway-types'
import { GatewayStateBadge } from './gateway-badges'
import { InferenceEndpoint } from './inference-endpoint'
import { DailyStackedChart, UsageRangeSelect, UsageRankTable, UsageTiles } from './usage-charts'
import {
  dailySeries,
  daysBetween,
  gatewayColor,
  keyState,
  rangeSince,
  rankUsage,
  sumUsage,
  type UsageRange,
} from './gateway-utils'

export function GatewayDashboardPage() {
  const { data: gateways, isPending, error } = useGateways()

  return (
    <div className="mx-auto w-[95%] py-6">
      <div className="mb-8 flex item-center gap-3">
        <div className="bg-primary text-primary-foreground flex size-10 items-center justify-center rounded-lg">
          <Zap className="size-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Gateways</h1>
          <p className="text-muted-foreground text-sm">AI gateways that publish inference endpoints behind their own API keys</p>
        </div>
      </div>
      {error && <ErrorState error={error} className="mb-6" />}
      {gateways?.length === 0 && (
        <p className="text-muted-foreground">
          No gateways configured. Add <code>[[gateways]]</code> entries to the control plane's{' '}
          <code>config.toml</code>.
        </p>
      )}
      {isPending && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-36 rounded-xl" />
          ))}
        </div>
      )}
      {gateways && gateways.length > 0 && (
        <>
          <GatewayCards gateways={gateways} />
          <Telemetry gateways={gateways} />
        </>
      )}
    </div>
  )
}

function GatewayCards({ gateways }: { gateways: GatewayStatus[] }) {
  const endpoints = useAcrossGateways(gateways, endpointsQuery)
  const models = useAcrossGateways(gateways, modelsQuery)
  const keys = useAcrossGateways(gateways, keysQuery)
  const now = useNow(60_000)

  return (
    <section aria-label="Gateways" className="mb-10 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {gateways.map((g, i) => {
        const usable = isUsable(g)
        const count = (n: unknown[] | undefined) => (usable ? (n?.length ?? '…') : '—')
        const activeKeys = (keys[i]?.data as GwKey[] | undefined)?.filter((k) => keyState(k, now) === 'active')
        return (
          <Link key={g.id} to="/g/$gateway" params={{ gateway: g.id }} className="group">
            <Card className="group-hover:border-foreground/20 h-full gap-4 py-4 transition-colors">
              <CardHeader className="flex flex-row items-start justify-between gap-2 px-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white"
                    style={{ backgroundColor: gatewayColor(gateways, g.id) }}
                  >
                    <Network className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <CardTitle className="truncate">{g.name}</CardTitle>
                    <CardDescription className="font-mono text-xs">
                      {g.id}
                      {g.version && ` · v${g.version}`}
                    </CardDescription>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <GatewayStateBadge gateway={g} />
                  <ChevronRight className="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </CardHeader>
              <CardContent className="space-y-3 px-4">
                <div className="flex h-6 min-w-0 items-center">
                  <InferenceEndpoint gateway={g} compact />
                </div>
                {usable ? (
                  <dl className="grid grid-cols-3 gap-2 text-center">
                    {(
                      [
                        ['Endpoints', count(endpoints[i]?.data as unknown[] | undefined)],
                        ['Models', count(models[i]?.data as unknown[] | undefined)],
                        ['Active keys', activeKeys?.length ?? '…'],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label} className="bg-muted/50 rounded-md py-2">
                        <dd className="text-lg font-semibold tabular-nums">{value}</dd>
                        <dt className="text-muted-foreground text-xs">{label}</dt>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-destructive text-sm">{g.error ?? 'Not available'}</p>
                )}
              </CardContent>
            </Card>
          </Link>
        )
      })}
    </section>
  )
}

type Tagged = GwUsageRow & { gateway: string }

function Telemetry({ gateways }: { gateways: GatewayStatus[] }) {
  const [range, setRange] = useState<UsageRange>('7d')
  const [filter, setFilter] = useState<string>('all')
  const since = rangeSince(range)
  const usable = gateways.filter(isUsable)
  const selected = filter === 'all' ? usable : usable.filter((g) => g.id === filter)

  const byDay = useAcrossGateways(selected, (id) => usageQuery(id, { group_by: 'day', since }))
  const byModel = useAcrossGateways(selected, (id) => usageQuery(id, { group_by: 'model', since }))
  const byKey = useAcrossGateways(selected, (id) => usageQuery(id, { group_by: 'key', since }))
  const keys = useAcrossGateways(selected, keysQuery)

  const tag = (results: { data?: unknown }[]): Tagged[] =>
    selected.flatMap((g, i) =>
      ((results[i]?.data as GwUsageReport | undefined)?.data ?? []).map((r) => ({ ...r, gateway: g.id })),
    )
  const dayRows = tag(byDay)
  const modelRows = tag(byModel)
  const keyRows = tag(byKey)
  const loading = byDay.some((r) => r.isPending)
  const failed = [...byDay, ...byModel, ...byKey].find((r) => r.error)?.error

  // Models with the same public name on different gateways are summed.
  const mergedModels = new Map<string, GwUsageRow>()
  for (const r of modelRows) {
    const name = r.model_name ?? '(unknown)'
    const m = mergedModels.get(name)
    mergedModels.set(
      name,
      m
        ? {
            ...m,
            requests: m.requests + r.requests,
            total_tokens: m.total_tokens + r.total_tokens,
            input_tokens: (m.input_tokens ?? 0) + (r.input_tokens ?? 0),
            output_tokens: (m.output_tokens ?? 0) + (r.output_tokens ?? 0),
            cost: m.cost + r.cost,
            unpriced_tokens: m.unpriced_tokens + r.unpriced_tokens,
          }
        : { ...r, model_name: name },
    )
  }

  const keyName = new Map<string, string>()
  selected.forEach((g, i) => {
    for (const k of (keys[i]?.data as GwKey[] | undefined) ?? []) keyName.set(`${g.id}:${k.id}`, k.name)
  })
  const gwName = (id: string) => gateways.find((g) => g.id === id)?.name ?? id

  const series = selected.map((g, i) => ({ key: `g${i}`, label: g.name, color: gatewayColor(gateways, g.id) }))
  const daily = dailySeries(
    dayRows,
    daysBetween(since),
    (r) => `g${selected.findIndex((g) => g.id === r.gateway)}`,
    (r) => r.total_tokens,
  )

  if (usable.length === 0) return null

  return (
    <section aria-label="Telemetry" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Telemetry</h2>
        <div className="flex items-center gap-2">
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger size="sm" className="w-48" aria-label="Gateway">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All gateways</SelectItem>
              {usable.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <UsageRangeSelect value={range} onChange={setRange} />
        </div>
      </div>
      {failed && <ErrorState error={failed} />}
      <UsageTiles
        totals={sumUsage(dayRows)}
        loading={loading}
        media={selected.some((g) => gatewayFeatures(g).media)}
      />
      <DailyStackedChart
        title="Tokens per day"
        description={selected.length > 1 ? 'Stacked by gateway, UTC days' : `${selected[0]?.name}, UTC days`}
        data={daily}
        series={series}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <UsageRankTable
          title="Top models"
          header="Model"
          rows={rankUsage([...mergedModels.values()]).slice(0, 10)}
          label={(r) => <span className="font-mono text-xs">{r.model_name}</span>}
        />
        <UsageRankTable
          title="Top API keys"
          header="Key"
          rows={rankUsage(keyRows).slice(0, 10)}
          label={(r) => {
            const t = r as Tagged
            const name = keyName.get(`${t.gateway}:${t.api_key_id}`) ?? (t.api_key_id == null ? '(no key)' : `#${t.api_key_id}`)
            return (
              <span>
                {name}
                {selected.length > 1 && <span className="text-muted-foreground"> · {gwName(t.gateway)}</span>}
              </span>
            )
          }}
        />
      </div>
    </section>
  )
}
