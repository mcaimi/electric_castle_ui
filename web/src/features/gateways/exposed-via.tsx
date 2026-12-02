import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Network } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { endpointsQuery, isUsable, modelsQuery, useAcrossGateways, useGateways } from '@/api/gateways'
import type { GwEndpoint, GwModel } from '@/api/gateway-types'
import type { InstanceView } from '@/api/types'
import { ExposeInstanceDialog } from './expose-instance-dialog'
import { normalizeEndpoint } from './gateway-utils'

/** Gateways publishing this instance (matched on the endpoint URL), plus an expose action. */
export function ExposedVia({ backend, instance }: { backend: string; instance: InstanceView }) {
  const { data: gateways = [] } = useGateways()
  const endpoints = useAcrossGateways(gateways, endpointsQuery)
  const models = useAcrossGateways(gateways, modelsQuery)
  const [open, setOpen] = useState(false)

  if (!instance.endpoint) return null
  const url = normalizeEndpoint(instance.endpoint)
  const hits = gateways.flatMap((g, i) => {
    const ep = (endpoints[i]?.data as GwEndpoint[] | undefined)?.find((e) => normalizeEndpoint(e.base_url) === url)
    if (!ep) return []
    const names = ((models[i]?.data as GwModel[] | undefined) ?? [])
      .filter((m) => m.backend_id === ep.id)
      .map((m) => m.public_name)
    return [{ gateway: g, endpoint: ep, names }]
  })
  const canExpose = instance.status === 'running' && gateways.some(isUsable)

  return (
    <div className="space-y-1.5">
      {hits.length === 0 && <span className="text-muted-foreground">Not exposed</span>}
      {hits.map(({ gateway, endpoint, names }) => (
        <div key={gateway.id} className="flex flex-wrap items-center gap-1.5">
          <Link to="/g/$gateway/endpoints" params={{ gateway: gateway.id }} className="font-medium hover:underline">
            {gateway.name}
          </Link>
          {!endpoint.enabled && <Badge variant="outline">disabled</Badge>}
          {names.length ? (
            names.map((n) => (
              <Badge key={n} variant="secondary" className="font-mono text-xs">
                {n}
              </Badge>
            ))
          ) : (
            <span className="text-muted-foreground text-xs">no published models</span>
          )}
        </div>
      ))}
      {canExpose && (
        <Button variant="outline" size="sm" className="h-7" onClick={() => setOpen(true)}>
          <Network /> Expose via gateway
        </Button>
      )}
      <ExposeInstanceDialog open={open} onOpenChange={setOpen} preselect={`${backend}/${instance.id}`} />
    </div>
  )
}
