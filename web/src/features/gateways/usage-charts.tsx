import { useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { Table2, BarChart3 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { StatTile } from '@/components/viz/stat-tile'
import { cn } from '@/lib/utils'
import { formatAudioSeconds, formatCompact, formatCurrency, formatNumber } from '@/lib/format'
import type { GwUsageRow } from '@/api/gateway-types'
import { isUnpriced, unpricedNote, unpricedSummary, USAGE_RANGES, type UsageRange, type UsageTotals } from './gateway-utils'

export function UsageRangeSelect({
  value,
  onChange,
}: {
  value: UsageRange
  onChange: (v: UsageRange) => void
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as UsageRange)}>
      <SelectTrigger size="sm" className="w-40" aria-label="Time range">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {USAGE_RANGES.map((r) => (
          <SelectItem key={r.value} value={r.value}>
            {r.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function UsageTiles({
  totals,
  loading,
  media = false,
}: {
  totals: UsageTotals
  loading?: boolean
  /** Show image and audio tiles (gateway 0.2.0). */
  media?: boolean
}) {
  const dash = loading ? '…' : undefined
  return (
    <div className={cn('grid grid-cols-2 gap-4', media ? 'lg:grid-cols-4 2xl:grid-cols-7' : 'lg:grid-cols-5')}>
      <StatTile label="Requests" value={dash ?? formatCompact(totals.requests)} />
      <StatTile label="Spend" value={dash ?? formatCurrency(totals.cost)} sub={!loading && unpricedSummary(totals)} />
      <StatTile
        label="Tokens"
        value={dash ?? formatCompact(totals.total)}
        sub={
          !loading &&
          `${formatCompact(totals.input)} in · ${formatCompact(totals.output)} out · ${formatCompact(totals.cached)} cached`
        }
      />
      {media && <StatTile label="Images" value={dash ?? formatCompact(totals.images)} sub={!loading && 'Generated and edited'} />}
      {media && <StatTile label="Audio" value={dash ?? formatAudioSeconds(totals.audioSeconds)} sub={!loading && 'Generated speech'} />}
      <StatTile label="Tool calls" value={dash ?? formatCompact(totals.toolCalls)} />
      <StatTile
        label="Avg latency"
        value={dash ?? (totals.avgLatencyMs == null ? '—' : `${formatNumber(totals.avgLatencyMs, 0)} ms`)}
        sub={!loading && 'Weighted by requests'}
      />
    </div>
  )
}

export interface Series {
  /** CSS-safe key (used as a data key and a `--color-*` variable). */
  key: string
  label: string
  color: string
}

/**
 * Stacked bars per day, one segment per series. Comes with a legend, a hover tooltip and a
 * table view of the same numbers.
 */
export function DailyStackedChart({
  title,
  description,
  data,
  series,
  actions,
  unit = 'tokens',
  format = (v) => formatNumber(v, 0),
  formatAxis = formatCompact,
}: {
  title: string
  description?: ReactNode
  data: { day: string; [k: string]: number | string }[]
  series: Series[]
  actions?: ReactNode
  unit?: string
  /** Exact value in the tooltip and the table view. */
  format?: (v: number) => string
  /** Short value on the Y axis. */
  formatAxis?: (v: number) => string
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const config = Object.fromEntries(series.map((s) => [s.key, { label: s.label, color: s.color }])) satisfies ChartConfig
  const empty = data.every((d) => series.every((s) => !d[s.key]))
  const dayLabel = (d: string) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })

  return (
    <Card className="gap-4 py-4">
      <CardHeader className="flex flex-row items-start justify-between gap-2 px-4">
        <div className="space-y-1">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <div className="flex items-center gap-2">
          {actions}
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            value={view}
            onValueChange={(v) => v && setView(v as 'chart' | 'table')}
          >
            <ToggleGroupItem value="chart" aria-label="Chart view">
              <BarChart3 />
            </ToggleGroupItem>
            <ToggleGroupItem value="table" aria-label="Table view">
              <Table2 />
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </CardHeader>
      <CardContent className="px-4">
        {empty ? (
          <p className="text-muted-foreground flex h-48 items-center justify-center text-sm">
            No usage in this period.
          </p>
        ) : view === 'chart' ? (
          <ChartContainer config={config} className="aspect-auto h-64 w-full">
            <BarChart data={data} accessibilityLayer barCategoryGap="20%">
              <CartesianGrid vertical={false} strokeOpacity={0.5} />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={24}
                tickFormatter={dayLabel}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={48}
                tickFormatter={(v: number) => formatAxis(v)}
              />
              <ChartTooltip
                cursor={{ fillOpacity: 0.3 }}
                content={
                  <ChartTooltipContent
                    labelFormatter={(d) => dayLabel(String(d))}
                    formatter={(value, name) => (
                      <div className="flex w-full items-center gap-2">
                        <span
                          className="size-2.5 shrink-0 rounded-[2px]"
                          style={{ backgroundColor: `var(--color-${String(name)})` }}
                        />
                        <span className="text-muted-foreground flex-1">{config[String(name)]?.label}</span>
                        <span className="font-mono tabular-nums">{format(Number(value))}</span>
                      </div>
                    )}
                  />
                }
              />
              {series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
              {series.map((s, i) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  stackId="a"
                  fill={`var(--color-${s.key})`}
                  // A surface-colored edge separates stacked segments; only the top is rounded.
                  stroke="var(--card)"
                  strokeWidth={2}
                  radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
                  maxBarSize={32}
                />
              ))}
            </BarChart>
          </ChartContainer>
        ) : (
          <div className="max-h-64 overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Day (UTC)</TableHead>
                  {series.map((s) => (
                    <TableHead key={s.key} className="text-right">
                      {s.label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((d) => (
                  <TableRow key={d.day}>
                    <TableCell className="font-mono text-xs">{d.day}</TableCell>
                    {series.map((s) => (
                      <TableCell key={s.key} className="text-right tabular-nums">
                        {format(Number(d[s.key] ?? 0))}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <p className="sr-only">Values are {unit} per UTC day.</p>
      </CardContent>
    </Card>
  )
}

/** Rows ranked by tokens with a share bar; the bar is the accent hue (magnitude, not identity). */
export function UsageRankTable({
  title,
  description,
  rows,
  label,
  header,
  emptyText = 'No usage in this period.',
  onRowClick,
}: {
  title: string
  description?: ReactNode
  rows: (GwUsageRow & { share: number })[]
  label: (r: GwUsageRow) => ReactNode
  header: string
  emptyText?: string
  onRowClick?: (r: GwUsageRow) => void
}) {
  const totalTokens = rows.reduce((n, r) => n + r.total_tokens, 0)
  const totalRequests = rows.reduce((n, r) => n + r.requests, 0)
  const totalCost = rows.reduce((n, r) => n + r.cost, 0)
  return (
    <Card className="gap-2 py-4">
      <CardHeader className="px-4">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">{header}</TableHead>
              <TableHead className="text-right">Requests</TableHead>
              <TableHead className="text-right">Tokens</TableHead>
              <TableHead className="text-right">Spend</TableHead>
              <TableHead className="w-32 pr-4">Share</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground h-16 text-center">
                  {emptyText}
                </TableCell>
              </TableRow>
            )}
            {rows.map((r, i) => (
              <TableRow
                key={i}
                className={onRowClick ? 'cursor-pointer' : undefined}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
              >
                <TableCell className="max-w-56 truncate pl-4">{label(r)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCompact(r.requests)}</TableCell>
                <TableCell className="text-right tabular-nums" title={formatNumber(r.total_tokens, 0)}>
                  {formatCompact(r.total_tokens)}
                </TableCell>
                <SpendCell row={r} />
                <TableCell className="pr-4">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--viz-accent-track)]">
                      <div
                        className="h-full rounded-full bg-[var(--viz-accent)]"
                        style={{ width: `${r.share * 100}%` }}
                      />
                    </div>
                    <span className="text-muted-foreground w-9 text-right text-xs tabular-nums">
                      {Math.round(r.share * 100)}%
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          {rows.length > 1 && (
            <TableFooter>
              <TableRow>
                <TableCell className="pl-4">Total</TableCell>
                <TableCell className="text-right tabular-nums">{formatCompact(totalRequests)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCompact(totalTokens)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCurrency(totalCost)}</TableCell>
                <TableCell className="pr-4" />
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </CardContent>
    </Card>
  )
}

/** Spend for one usage row: a dash when nothing was priced, a hint when only part was. */
export function SpendCell({ row, className }: { row: GwUsageRow; className?: string }) {
  const unpriced = isUnpriced(row)
  const note = unpriced ? null : unpricedNote(row)
  const partial = note != null
  return (
    <TableCell
      className={cn('text-right tabular-nums', className)}
      title={unpriced ? 'No price set for this model' : (note ?? undefined)}
    >
      {unpriced ? '—' : `${formatCurrency(row.cost)}${partial ? '*' : ''}`}
    </TableCell>
  )
}
