import { z } from 'zod'
import type { GwEndpoint, GwKey, GwMcpGrant, GwMcpServer, GwModel } from '@/api/gateway-types'
import { parseOptionalNumber } from './gateway-utils'

/*
 * Form state and validation for the gateway CRUD dialogs, following the
 * instance-form idiom: values keep raw strings so "blank" (= unset) is
 * representable, and a zod schema carries the per-field messages. Payload
 * assembly (trimming, number parsing, header parsing) happens at submit.
 */

/** Any http(s) URL without spaces — shared by the endpoint and MCP dialogs. */
export const URL_PATTERN = /^https?:\/\/\S+$/

const required = (v: string) => v.trim().length > 0
const optionalNumber = (v: string) => parseOptionalNumber(v) !== undefined
// Note: parseOptionalNumber truncates fractional input (pre-existing gateway behavior),
// so this only rejects negative and non-numeric values.
const optionalInt = (v: string) => parseOptionalNumber(v, true) !== undefined

// --- endpoint ----------------------------------------------------------------

export interface EndpointFormValues {
  name: string
  base_url: string
  api_key: string
  headers: string
  timeout: string
  enabled: boolean
}

export function defaultEndpointValues(endpoint: GwEndpoint | null): EndpointFormValues {
  return {
    name: endpoint?.name ?? '',
    base_url: endpoint?.base_url ?? '',
    api_key: '',
    headers: '',
    timeout: endpoint?.timeout_seconds?.toString() ?? '',
    enabled: endpoint?.enabled ?? true,
  }
}

export const endpointFormSchema = z.object({
  name: z.string().refine(required, 'Required'),
  base_url: z.string().refine((v) => URL_PATTERN.test(v.trim()), 'Must be an http(s) URL'),
  api_key: z.string(),
  headers: z.string(),
  timeout: z.string().refine(optionalNumber, 'Must be a non-negative number'),
  enabled: z.boolean(),
})

// --- model -------------------------------------------------------------------

export interface ModelFormValues {
  public_name: string
  endpoint_id: string
  upstream_name: string
  context_window: string
  input_price: string
  output_price: string
  enabled: boolean
}

export function defaultModelValues(model: GwModel | null, endpoints: GwEndpoint[]): ModelFormValues {
  return {
    public_name: model?.public_name ?? '',
    endpoint_id: String(model?.backend_id ?? endpoints[0]?.id ?? ''),
    upstream_name: model?.upstream_name ?? '',
    context_window: model?.context_window?.toString() ?? '',
    input_price: model?.input_price_per_mtok?.toString() ?? '',
    output_price: model?.output_price_per_mtok?.toString() ?? '',
    enabled: model?.enabled ?? true,
  }
}

export const modelFormSchema = z.object({
  public_name: z.string().refine(required, 'Required'),
  endpoint_id: z.string().min(1, 'Required'),
  upstream_name: z.string().refine(required, 'Required'),
  context_window: z.string().refine(optionalInt, 'Must be a non-negative number'),
  input_price: z.string().refine(optionalNumber, 'Must be a non-negative number'),
  output_price: z.string().refine(optionalNumber, 'Must be a non-negative number'),
  enabled: z.boolean(),
})

// --- API key -----------------------------------------------------------------

export interface KeyFormValues {
  name: string
  owner: string
  all_models: boolean
  models: string[]
  mcp_servers: GwMcpGrant[]
  quota: string
  rpm: string
  expires: string
}

export function defaultKeyValues(apiKey: GwKey | null): KeyFormValues {
  return {
    name: apiKey?.name ?? '',
    owner: apiKey?.owner ?? '',
    all_models: apiKey?.allow_all_models ?? false,
    models: apiKey?.models ?? [],
    mcp_servers: (apiKey?.mcp_servers ?? []).flatMap((g) =>
      g.label ? [{ label: g.label, allowed_tools: g.allowed_tools }] : [],
    ),
    quota: apiKey?.token_quota?.toString() ?? '',
    rpm: apiKey?.rpm_limit?.toString() ?? '',
    expires: toLocalInput(apiKey?.expires_at ?? null),
  }
}

export const keyFormSchema = z.object({
  name: z.string().refine(required, 'Required'),
  owner: z.string(),
  all_models: z.boolean(),
  models: z.array(z.string()),
  mcp_servers: z.array(z.object({ label: z.string(), allowed_tools: z.array(z.string()) })),
  quota: z.string().refine(optionalInt, 'Must be a non-negative number'),
  rpm: z.string().refine(optionalInt, 'Must be a non-negative number'),
  expires: z.string(),
})

/** ISO → value for `<input type="datetime-local">` in local time. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

// --- MCP server --------------------------------------------------------------

export interface McpFormValues {
  label: string
  url: string
  description: string
  headers: string
  enabled: boolean
}

export function defaultMcpValues(server: GwMcpServer | null): McpFormValues {
  return {
    label: server?.label ?? '',
    url: server?.url ?? '',
    description: server?.description ?? '',
    headers: '',
    enabled: server?.enabled ?? true,
  }
}

export const mcpFormSchema = z.object({
  label: z.string().refine(required, 'Required'),
  url: z.string().refine((v) => URL_PATTERN.test(v.trim()), 'Must be an http(s) URL'),
  description: z.string(),
  headers: z.string(),
  enabled: z.boolean(),
})
