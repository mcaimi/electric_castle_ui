import { useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { KeyValues, useNow } from '@/components/common'
import { PageHeader } from '@/components/page-header'
import { StatTile } from '@/components/viz/stat-tile'
import { useGateway, useGwEndpoints, useGwKeys, useGwMcpServers, useGwModels } from '@/api/gateways'
import { GatewayStateBadge } from './gateway-badges'
import { InferenceEndpoint, QuickStart } from './inference-endpoint'
import { UsageRangeSelect } from './usage-charts'
import { GatewayTelemetry } from './gateway-usage'
import { keyState, keysNeedingAttention, type UsageRange } from './gateway-utils'

export function GatewayOverviewPage() {
  const { gateway: id } = useParams({ from: '/g/$gateway' })
  const gateway = useGateway(id)
  const endpoints = useGwEndpoints(id)
  const models = useGwModels(id)
  const keys = useGwKeys(id)
  const mcp = useGwMcpServers(id)
  const [range, setRange] = useState<UsageRange>('7d')
  const now = useNow(60_000)
  const attention = keysNeedingAttention(keys.data ?? [], now)
  const count = (q: { data?: unknown[] }) => (q.data ? q.data.length : '…')

  return (
    <>
      <PageHeader title="Overview" description="Status, configuration and recent traffic of this gateway." />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Link to="/g/$gateway/endpoints" params={{ gateway: id }}>
          <StatTile label="Endpoints" value={count(endpoints)} sub={`${endpoints.data?.filter((e) => e.enabled).length ?? '…'} enabled`} />
        </Link>
        <Link to="/g/$gateway/models" params={{ gateway: id }}>
          <StatTile label="Published models" value={count(models)} sub={`${models.data?.filter((m) => m.enabled).length ?? '…'} enabled`} />
        </Link>
        <Link to="/g/$gateway/keys" params={{ gateway: id }}>
          <StatTile
            label="API keys"
            value={count(keys)}
            sub={`${keys.data?.filter((k) => keyState(k, now) === 'active').length ?? '…'} active`}
          />
        </Link>
        <Link to="/g/$gateway/mcp" params={{ gateway: id }}>
          <StatTile label="MCP servers" value={count(mcp)} sub={`${mcp.data?.filter((m) => m.enabled).length ?? '…'} enabled`} />
        </Link>
      </div>
      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="gap-4 py-4">
          <CardHeader className="px-4">
            <CardTitle>Gateway</CardTitle>
          </CardHeader>
          <CardContent className="px-4">
            <KeyValues
              items={[
                ['Name', gateway?.name],
                ['Inference endpoint', <InferenceEndpoint gateway={gateway} />],
                ['Id', <span className="font-mono text-xs">{id}</span>],
                ['Version', gateway?.version],
                ['State', <GatewayStateBadge gateway={gateway} />],
                ['Access', 'Admin (single static key)'],
              ]}
            />
          </CardContent>
        </Card>
        <Card className="gap-4 py-4 lg:col-span-2">
          <CardHeader className="px-4">
            <CardTitle>Keys needing attention</CardTitle>
            <CardDescription>Keys at their daily limit, near a token limit or expiring within a week</CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            {attention.length === 0 ? (
              <p className="text-muted-foreground text-sm">Nothing to report.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {attention.map(({ key, reasons }) => (
                  <li key={key.id} className="flex items-center gap-2">
                    <AlertTriangle className="size-4 shrink-0 text-amber-500" />
                    <span className="font-medium">{key.name}</span>
                    <span className="text-muted-foreground">{reasons.join(', ')}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      {gateway && (
        <div className="mb-6">
          <QuickStart gateway={gateway} models={models.data} />
        </div>
      )}
      <GatewayTelemetry
        gateway={id}
        range={range}
        actions={<UsageRangeSelect value={range} onChange={setRange} />}
      />
    </>
  )
}
