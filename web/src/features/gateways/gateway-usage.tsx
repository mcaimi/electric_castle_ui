import { useState } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { Download, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ErrorState } from '@/components/common'
import { PageHeader } from '@/components/page-header'
import { useGatewayFeatures, useGwKeys, useGwModels, useGwUsage } from '@/api/gateways'
import type { GwKey, GwUsageEndpoint, GwUsageQuery, GwUsageRow } from '@/api/gateway-types'
import { formatAudioSeconds, formatCompact, formatCurrency, formatNumber } from '@/lib/format'
import { DailyStackedChart, SpendCell, UsageRangeSelect, UsageRankTable, UsageTiles, type Series } from './usage-charts'
import {
  dailySeries,
  daysBetween,
  endpointLabel,
  rangeSince,
  rankUsage,
  sumUsage,
  toCsv,
  USAGE_ENDPOINTS,
  type UsageRange,
} from './gateway-utils'

// Input and output are disjoint parts of a request's tokens; cached is a subset of input,
// so it is not stacked on top (it would double count).
const TOKEN_SERIES: Series[] = [
  { key: 'input', label: 'Input', color: 'var(--series-1)' },
  { key: 'output', label: 'Output', color: 'var(--series-2)' },
]

const SPEND_SERIES: Series[] = [{ key: 'cost', label: 'Spend', color: 'var(--series-1)' }]
const IMAGE_SERIES: Series[] = [{ key: 'images', label: 'Images', color: 'var(--series-1)' }]
const AUDIO_SERIES: Series[] = [{ key: 'audio', label: 'Audio', color: 'var(--series-1)' }]

/** Axis ticks: whole dollars once the scale allows it, cents below. */
const formatCurrencyAxis = (v: number) => (Math.abs(v) >= 10 ? `$${formatCompact(v)}` : formatCurrency(v))

function keyLabel(keys: GwKey[] | undefined, id: number | null | undefined): string {
  if (id == null) return '(no key)'
  return keys?.find((k) => k.id === id)?.name ?? `#${id}`
}

/** Tiles + tokens per day for one gateway, with optional key/model filters. */
export function GatewayTelemetry({
  gateway,
  range,
  filters = {},
  actions,
}: {
  gateway: string
  range: UsageRange
  filters?: Pick<GwUsageQuery, 'api_key_id' | 'model' | 'endpoint'>
  actions?: React.ReactNode
}) {
  const since = rangeSince(range)
  const { media } = useGatewayFeatures(gateway)
  const day = useGwUsage(gateway, { group_by: 'day', since, ...filters })
  const rows = day.data?.data ?? []
  const data = dailySeries(
    rows.flatMap((r) => [
      { ...r, _s: 'input', _v: r.input_tokens ?? 0 },
      { ...r, _s: 'output', _v: r.output_tokens ?? 0 },
    ]),
    daysBetween(since),
    (r) => r._s,
    (r) => r._v,
  )
  const spend = dailySeries(rows, daysBetween(since), () => 'cost', (r) => r.cost)
  const totals = sumUsage(rows)
  // Media charts only when the range has any: most gateways serve chat only.
  const images = media && totals.images > 0 ? dailySeries(rows, daysBetween(since), () => 'images', (r) => r.images ?? 0) : null
  const audio =
    media && totals.audioSeconds > 0 ? dailySeries(rows, daysBetween(since), () => 'audio', (r) => r.audio_seconds ?? 0) : null
  return (
    <div className="space-y-4">
      {day.error && <ErrorState error={day.error} />}
      <UsageTiles totals={totals} loading={day.isPending} media={media} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <DailyStackedChart
          title="Tokens per day"
          description="Input and output tokens, UTC days"
          data={data}
          series={TOKEN_SERIES}
          actions={actions}
        />
        <DailyStackedChart
          title="Spend per day"
          description="USD at the model prices when served, UTC days"
          data={spend}
          series={SPEND_SERIES}
          unit="US dollars"
          format={formatCurrency}
          formatAxis={formatCurrencyAxis}
        />
        {images && (
          <DailyStackedChart
            title="Images per day"
            description="Generated and edited images, UTC days"
            data={images}
            series={IMAGE_SERIES}
            unit="images"
          />
        )}
        {audio && (
          <DailyStackedChart
            title="Audio per day"
            description="Seconds of generated speech, UTC days"
            data={audio}
            series={AUDIO_SERIES}
            unit="seconds"
            format={formatAudioSeconds}
          />
        )}
      </div>
    </div>
  )
}

export function GatewayUsagePage() {
  const { gateway } = useParams({ from: '/g/$gateway' })
  const search = useSearch({ from: '/g/$gateway/usage' })
  const navigate = useNavigate({ from: '/g/$gateway/usage' })
  const [range, setRange] = useState<UsageRange>('30d')
  const since = rangeSince(range)
  const { media } = useGatewayFeatures(gateway)
  const filters = { api_key_id: search.key, model: search.model, endpoint: media ? search.endpoint : undefined }
  const setFilter = (next: { key?: number; model?: string; endpoint?: GwUsageEndpoint }) =>
    void navigate({ search: (s) => ({ ...s, ...next }), replace: true })

  const keys = useGwKeys(gateway)
  const models = useGwModels(gateway)
  const byModel = useGwUsage(gateway, { group_by: 'model', since, ...filters })
  const byKey = useGwUsage(gateway, { group_by: 'key', since, ...filters })
  const byKeyModel = useGwUsage(gateway, { group_by: 'key_model', since, ...filters })
  const byEndpoint = useGwUsage(gateway, { group_by: 'endpoint', since, ...filters }, media)
  const matrix = rankUsage(byKeyModel.data?.data ?? [])

  const exportCsv = () => {
    const csv = toCsv(
      [
        'api_key_id',
        'key',
        'model',
        'requests',
        'input_tokens',
        'output_tokens',
        'cached_tokens',
        'total_tokens',
        'unpriced_tokens',
        'cost_usd',
        'tool_calls',
        'avg_latency_ms',
        ...(media ? ['images', 'audio_seconds', 'unpriced_requests'] : []),
      ],
      matrix.map((r) => [
        r.api_key_id,
        keyLabel(keys.data, r.api_key_id),
        r.model_name,
        r.requests,
        r.input_tokens,
        r.output_tokens,
        r.cached_tokens,
        r.total_tokens,
        r.unpriced_tokens,
        r.cost,
        r.tool_calls,
        Math.round(r.avg_latency_ms),
        ...(media ? [r.images ?? 0, r.audio_seconds ?? 0, r.unpriced_requests ?? 0] : []),
      ]),
    )
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${gateway}-usage-${range}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  // Model names come from the usage itself too: a deleted model still has history.
  const modelNames = [
    ...new Set([...(models.data ?? []).map((m) => m.public_name), ...(byModel.data?.data ?? []).map((r) => r.model_name ?? '')]),
  ]
    .filter(Boolean)
    .sort()

  return (
    <>
      <PageHeader
        title="Usage"
        description={
          media
            ? 'Tokens, images, audio and spend recorded by this gateway, per API key, model and endpoint.'
            : 'Token metrics recorded by this gateway, per API key and model.'
        }
        actions={
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={matrix.length === 0}>
            <Download /> CSV
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <UsageRangeSelect value={range} onChange={setRange} />
        <Select
          value={search.key == null ? 'all' : String(search.key)}
          onValueChange={(v) => setFilter({ key: v === 'all' ? undefined : Number(v) })}
        >
          <SelectTrigger size="sm" className="w-48" aria-label="API key">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All keys</SelectItem>
            {(keys.data ?? []).map((k) => (
              <SelectItem key={k.id} value={String(k.id)}>
                {k.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={search.model ?? 'all'} onValueChange={(v) => setFilter({ model: v === 'all' ? undefined : v })}>
          <SelectTrigger size="sm" className="w-56" aria-label="Model">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All models</SelectItem>
            {modelNames.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {media && (
          <Select
            value={search.endpoint ?? 'all'}
            onValueChange={(v) => setFilter({ endpoint: v === 'all' ? undefined : (v as GwUsageEndpoint) })}
          >
            <SelectTrigger size="sm" className="w-48" aria-label="Endpoint">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All endpoints</SelectItem>
              {USAGE_ENDPOINTS.map((e) => (
                <SelectItem key={e.value} value={e.value}>
                  {e.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {(search.key != null || search.model || filters.endpoint) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setFilter({ key: undefined, model: undefined, endpoint: undefined })}
          >
            <X /> Clear filters
          </Button>
        )}
      </div>
      <div className="space-y-4">
        <GatewayTelemetry gateway={gateway} range={range} filters={filters} />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <UsageRankTable
            title="By model"
            header="Model"
            rows={rankUsage(byModel.data?.data ?? [])}
            label={(r) => <span className="font-mono text-xs">{r.model_name ?? '(unknown)'}</span>}
            onRowClick={(r) => r.model_name && setFilter({ model: r.model_name })}
          />
          <UsageRankTable
            title="By API key"
            header="Key"
            rows={rankUsage(byKey.data?.data ?? [])}
            label={(r) => keyLabel(keys.data, r.api_key_id)}
            onRowClick={(r) => r.api_key_id != null && setFilter({ key: r.api_key_id })}
          />
        </div>
        {media && (
          <EndpointTable
            rows={byEndpoint.data?.data ?? []}
            onRowClick={(r) => {
              const endpoint = USAGE_ENDPOINTS.find((e) => e.value === r.endpoint)?.value
              if (endpoint) setFilter({ endpoint })
            }}
          />
        )}
        <KeyModelTable rows={matrix} keys={keys.data} media={media} />
      </div>
    </>
  )
}

function EndpointTable({ rows, onRowClick }: { rows: GwUsageRow[]; onRowClick: (r: GwUsageRow) => void }) {
  const sorted = [...rows].sort((a, b) => b.requests - a.requests)
  return (
    <Card className="gap-2 py-4">
      <CardHeader className="px-4">
        <CardTitle>By endpoint</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Endpoint</TableHead>
              <TableHead className="text-right">Requests</TableHead>
              <TableHead className="text-right">Tokens</TableHead>
              <TableHead className="text-right">Images</TableHead>
              <TableHead className="text-right">Audio</TableHead>
              <TableHead className="pr-4 text-right">Spend</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-muted-foreground h-16 text-center">
                  No usage in this period.
                </TableCell>
              </TableRow>
            )}
            {sorted.map((r) => (
              <TableRow key={r.endpoint ?? '-'} className="cursor-pointer" onClick={() => onRowClick(r)}>
                <TableCell className="pl-4">{endpointLabel(r.endpoint)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCompact(r.requests)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCompact(r.total_tokens)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCompact(r.images ?? 0)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatAudioSeconds(r.audio_seconds ?? 0)}</TableCell>
                <SpendCell row={r} className="pr-4" />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

function KeyModelTable({ rows, keys, media }: { rows: GwUsageRow[]; keys: GwKey[] | undefined; media: boolean }) {
  // Media columns only when some row has media; most usage is chat.
  const showImages = media && rows.some((r) => (r.images ?? 0) > 0)
  const showAudio = media && rows.some((r) => (r.audio_seconds ?? 0) > 0)
  const columns = 9 + Number(showImages) + Number(showAudio)
  return (
    <Card className="gap-2 py-4">
      <CardHeader className="px-4">
        <CardTitle>Key × model</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Key</TableHead>
              <TableHead>Model</TableHead>
              <TableHead className="text-right">Requests</TableHead>
              <TableHead className="text-right">Input</TableHead>
              <TableHead className="text-right">Output</TableHead>
              <TableHead className="text-right">Cached</TableHead>
              {showImages && <TableHead className="text-right">Images</TableHead>}
              {showAudio && <TableHead className="text-right">Audio</TableHead>}
              <TableHead className="text-right">Spend</TableHead>
              <TableHead className="text-right">Tool calls</TableHead>
              <TableHead className="pr-4 text-right">Avg latency</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={columns} className="text-muted-foreground h-16 text-center">
                  No usage in this period.
                </TableCell>
              </TableRow>
            )}
            {rows.map((r, i) => (
              <TableRow key={i}>
                <TableCell className="pl-4">{keyLabel(keys, r.api_key_id)}</TableCell>
                <TableCell className="font-mono text-xs">{r.model_name ?? '(unknown)'}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCompact(r.requests)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCompact(r.input_tokens)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCompact(r.output_tokens)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCompact(r.cached_tokens)}</TableCell>
                {showImages && <TableCell className="text-right tabular-nums">{formatCompact(r.images ?? 0)}</TableCell>}
                {showAudio && (
                  <TableCell className="text-right tabular-nums">{formatAudioSeconds(r.audio_seconds ?? 0)}</TableCell>
                )}
                <SpendCell row={r} />
                <TableCell className="text-right tabular-nums">{formatCompact(r.tool_calls)}</TableCell>
                <TableCell className="pr-4 text-right tabular-nums">{formatNumber(r.avg_latency_ms, 0)} ms</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
