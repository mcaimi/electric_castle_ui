import { Cell, Label, Pie, PieChart } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import type { InstanceStatus } from '@/api/types'
import { STATUS_STYLES, type StatusTone } from '@/lib/status'

const TONE_COLORS: Record<StatusTone, string> = {
  success: 'var(--status-good)',
  info: 'var(--viz-accent)',
  warning: 'var(--status-warning)',
  alert: 'var(--status-serious)',
  neutral: 'var(--series-other)',
  danger: 'var(--status-critical)',
}

// Slice order around the ring: same-tone statuses sit together, and the two warm
// tones (warning, serious) are kept apart so they never share an edge.
const ORDER: InstanceStatus[] = [
  'running',
  'starting',
  'scheduled',
  'pending',
  'backoff',
  'stopping',
  'stopped',
  'unhealthy',
  'failed',
]

const config = Object.fromEntries(
  ORDER.map((s) => [s, { label: STATUS_STYLES[s].label, color: TONE_COLORS[STATUS_STYLES[s].tone] }]),
) satisfies ChartConfig

function statusCounts(statuses: readonly InstanceStatus[]) {
  const counts = new Map<InstanceStatus, number>()
  for (const s of statuses) counts.set(s, (counts.get(s) ?? 0) + 1)
  return ORDER.filter((s) => counts.has(s)).map((status) => ({
    status,
    count: counts.get(status)!,
  }))
}

export function StatusPie({ statuses }: { statuses: readonly InstanceStatus[] }) {
  const data = statusCounts(statuses)
  const total = statuses.length

  return (
    <Card className="gap-4 py-4">
      <CardHeader className="px-4">
        <CardTitle>Instances by status</CardTitle>
        <CardDescription>Across all reachable nodes</CardDescription>
      </CardHeader>
      <CardContent className="px-4">
        {total === 0 ? (
          <p className="text-muted-foreground text-sm">No instances.</p>
        ) : (
          <>
            <ChartContainer config={config} className="mx-auto aspect-square max-h-48">
              <PieChart accessibilityLayer>
                <ChartTooltip content={<ChartTooltipContent nameKey="status" hideLabel />} />
                <Pie
                  data={data}
                  dataKey="count"
                  nameKey="status"
                  innerRadius="62%"
                  outerRadius="95%"
                  stroke="var(--card)"
                  strokeWidth={data.length > 1 ? 2 : 0}
                  isAnimationActive={false}
                >
                  {data.map((d) => (
                    <Cell key={d.status} fill={`var(--color-${d.status})`} />
                  ))}
                  <Label
                    content={({ viewBox }) => {
                      if (!viewBox || !('cx' in viewBox)) return null
                      return (
                        <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                          <tspan
                            x={viewBox.cx}
                            y={viewBox.cy}
                            className="fill-foreground text-2xl font-semibold tabular-nums"
                          >
                            {total}
                          </tspan>
                          <tspan
                            x={viewBox.cx}
                            y={(viewBox.cy ?? 0) + 20}
                            className="fill-muted-foreground text-xs"
                          >
                            instance{total === 1 ? '' : 's'}
                          </tspan>
                        </text>
                      )
                    }}
                  />
                </Pie>
              </PieChart>
            </ChartContainer>
            <ul className="mt-4 space-y-1.5 text-sm" aria-label="Instances by status">
              {data.map((d) => (
                <li key={d.status} className="flex items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-[3px]"
                    style={{ backgroundColor: config[d.status].color }}
                    aria-hidden
                  />
                  <span className="flex-1">{config[d.status].label}</span>
                  <span className="tabular-nums">{d.count}</span>
                  <span className="text-muted-foreground w-10 text-right text-xs tabular-nums">
                    {Math.round((d.count / total) * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}
