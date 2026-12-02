import createClient, { type Client } from 'openapi-fetch'
import type { paths } from './schema'
import type { BackendStatus, ErrorBody } from './types'

/**
 * Normalize an error envelope. electric_castle and the control plane send
 * `{error: {code, message, details}}`; gateways send the OpenAI shape
 * `{error: {message, type, code, param}}`, where `code` may be null.
 */
export function parseErrorBody(payload: unknown): Partial<ErrorBody> | undefined {
  if (!payload || typeof payload !== 'object') return undefined
  const err = (payload as { error?: unknown }).error
  if (!err || typeof err !== 'object') return undefined
  const e = err as Record<string, unknown>
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)
  const details =
    e.details && typeof e.details === 'object'
      ? (e.details as Record<string, unknown>)
      : str(e.param)
        ? { param: e.param }
        : undefined
  return {
    message: str(e.message),
    code: str(e.code) ?? str(e.type),
    details,
  } as Partial<ErrorBody>
}

/** Error carrying a normalized error envelope (see `parseErrorBody`). */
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

/** Typed client for one backend, routed through the control plane's proxy. */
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
  if (!response.ok) throw new ApiError(response.status, parseErrorBody(error))
  return data as T
}

export async function fetchBackends(): Promise<BackendStatus[]> {
  const response = await fetch('/ui-api/backends')
  if (!response.ok) throw new ApiError(response.status, undefined)
  return (await response.json()) as BackendStatus[]
}
