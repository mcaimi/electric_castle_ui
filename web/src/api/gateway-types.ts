import type { components } from './gateway-schema'

type Schemas = components['schemas']

// Gateway admin API. "Endpoint" is the UI name for a gateway backend (an upstream
// OpenAI-compatible server), to keep it apart from electric_castle backends.
export type GwEndpoint = Schemas['BackendOut']
export type GwEndpointIn = Schemas['BackendIn']
export type GwEndpointPatch = Schemas['BackendPatch']
export type GwDiscoverIn = Schemas['DiscoverIn']
export type GwDiscoverOut = Schemas['DiscoverOut']
export type GwCapability = NonNullable<Schemas['ModelIn']['capabilities']>[number]
/**
 * The output schema types `capabilities` as `string[]`; it holds the same literals as the input.
 * Optional because gateways before 0.2.0 don't send it (see `modelCapabilities`).
 */
export type GwModel = Omit<Schemas['AdminModelOut'], 'capabilities'> & { capabilities?: GwCapability[] }
export type GwModelIn = Schemas['ModelIn']
export type GwModelPatch = Schemas['ModelPatch']
export type GwKey = Schemas['KeyOut']
export type GwKeyIn = Schemas['KeyIn']
export type GwKeyPatch = Schemas['KeyPatch']
export type GwKeyCreated = Schemas['KeyCreatedOut']
export type GwMcpGrant = Schemas['McpGrantIn']
export type GwMcpServer = Schemas['McpServerOut']
export type GwMcpServerIn = Schemas['McpServerIn']
export type GwMcpServerPatch = Schemas['McpServerPatch']
export type GwMcpTool = Schemas['McpToolInfo']
export type GwUsageRow = Schemas['UsageRow']
export type GwUsageReport = Schemas['UsageReport']
export type GwUsageGroup = 'key' | 'model' | 'key_model' | 'day' | 'endpoint'
export type GwUsageEndpoint = 'responses' | 'images.generations' | 'images.edits' | 'audio.speech'

export interface GwUsageQuery {
  group_by: GwUsageGroup
  api_key_id?: number
  model?: string
  endpoint?: GwUsageEndpoint
  since?: string
  until?: string
}

/** A configured gateway as reported by the control plane (never includes the URL or key). */
export interface GatewayStatus {
  id: string
  name: string
  /**
   * Configured address inference clients use (gateway root). Null when not configured;
   * absent from control planes that predate the field.
   */
  public_url?: string | null
  reachable: boolean
  /** The control plane's admin key is accepted by the gateway. */
  authorized: boolean
  version: string | null
  error: string | null
}
