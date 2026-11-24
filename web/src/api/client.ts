import createClient, { type Client } from 'openapi-fetch'
import type { paths } from './schema'
import type { BackendStatus, ErrorBody } from './types'

/** Error carrying the electric_castle envelope (also used by the console server). */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: Record<string, unknown>

  constructor(status: number, body: Partial<ErrorBody> | undefined) {
    super(body?.message ?? `HTTP ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.code = body?.code ?? 'http_error'
    this.details = (body?.details as Record<string, unknown> | undefined) ?? {}
  }
}

export type BackendClient = Client<paths>

const clients = new Map<string, BackendClient>()

/** Typed client for one backend, routed through the console server's proxy. */
export function backendClient(backendId: string): BackendClient {
  let client = clients.get(backendId)
  if (!client) {
    client = createClient<paths>({ baseUrl: `/ui-api/backends/${encodeURIComponent(backendId)}` })
    clients.set(backendId, client)
  }
  return client
}

/** Unwrap an openapi-fetch result, throwing ApiError on failure. */
export async function unwrap<T>(
  promise: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await promise
  if (!response.ok) {
    const body = (error as { error?: ErrorBody } | undefined)?.error
    throw new ApiError(response.status, body)
  }
  return data as T
}

export async function fetchBackends(): Promise<BackendStatus[]> {
  const response = await fetch('/ui-api/backends')
  if (!response.ok) throw new ApiError(response.status, undefined)
  return (await response.json()) as BackendStatus[]
}
