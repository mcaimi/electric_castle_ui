import createClient, { type Client } from 'openapi-fetch'
import type { paths } from './gateway-schema'
import { ApiError, parseErrorBody } from './client'
import type { GatewayStatus } from './gateway-types'

export type GatewayClient = Client<paths>

const clients = new Map<string, GatewayClient>()

/**
 * Typed admin client for one gateway, routed through the control plane, which injects the
 * admin key. Only `/admin/*` paths are reachable this way.
 */
export function gatewayClient(gatewayId: string): GatewayClient {
  let client = clients.get(gatewayId)
  if (!client) {
    client = createClient<paths>({ baseUrl: `/ui-api/gateways/${encodeURIComponent(gatewayId)}` })
    clients.set(gatewayId, client)
  }
  return client
}

export async function fetchGateways(): Promise<GatewayStatus[]> {
  const response = await fetch('/ui-api/gateways')
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new ApiError(response.status, parseErrorBody(body))
  }
  return (await response.json()) as GatewayStatus[]
}
