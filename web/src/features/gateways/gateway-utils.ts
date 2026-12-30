import type { BackendStatus, InstanceView, RuntimeEngine } from '@/api/types'
import type {
  GatewayStatus,
  GwCapability,
  GwEndpoint,
  GwKey,
  GwModel,
  GwUsageEndpoint,
  GwUsageRow,
} from '@/api/gateway-types'
import { canon } from '@/lib/diff'
import { formatCompact, formatNumber } from '@/lib/format'

// --- model capabilities ------------------------------------------------------

export const CAPABILITIES: readonly GwCapability[] = ['chat', 'image', 'speech']

export const CAPABILITY_LABEL: Record<GwCapability, string> = { chat: 'Chat', image: 'Image', speech: 'Speech' }

export function sortCapabilities(caps: readonly GwCapability[]): GwCapability[] {
  return CAPABILITIES.filter((c) => caps.includes(c))
}

/** A model's capabilities in canonical order; gateways before 0.2.0 only serve chat. */
export function modelCapabilities(m: Pick<GwModel, 'capabilities'> | undefined): GwCapability[] {
  return sortCapabilities(m?.capabilities?.length ? m.capabilities : ['chat'])
}

/**
 * Capabilities preselected when publishing an instance. vLLM serves chat; a vllm-omni model may
 * do chat, images or speech and the manager doesn't say which, so the user has to pick.
 */
export function defaultCapabilities(engine: RuntimeEngine): GwCapability[] {
  return engine === 'vllm-omni' ? [] : ['chat']
}

/** Current gateway behaviour: token limits don't meter media, but a tripped token limit blocks it. */
export const TOKEN_QUOTA_MEDIA_HINT =
  'Token limits count chat tokens only. Image and speech requests count toward requests per minute and are refused once any token limit is reached.'

/** How the gateway applies a key's limits. */
export const KEY_LIMITS_HINT =
  'Checked in this order on every request; blank or 0 means no limit. Exceeding a limit returns 429. Token limits are checked before a request runs, so the request that crosses a limit still completes.'

export const OMNI_CAPABILITY_HINT =
  'vLLM-Omni instance: pick what the model serves. Omni chat (Qwen3-Omni): Chat · image diffusion: Image · TTS: Speech.'

export const IMAGE_TIMEOUT_HINT =
  "Image generation can outlast the gateway's default upstream timeout (120s). Blank: gateway default."

/** `$0.04/image · $0.0002/audio s`, or null when the model has no unit price. */
export function unitPriceLabel(m: Pick<GwModel, 'price_per_image' | 'price_per_audio_second'>): string | null {
  const parts: string[] = []
  if (m.price_per_image != null) parts.push(`$${formatNumber(m.price_per_image, 4)}/image`)
  if (m.price_per_audio_second != null) parts.push(`$${formatNumber(m.price_per_audio_second, 6)}/audio s`)
  return parts.length ? parts.join(' · ') : null
}

// --- gateway state -------------------------------------------------------------

export type GatewayState = 'ready' | 'unauthorized' | 'down' | 'unknown'

export function gatewayState(g: GatewayStatus | undefined): GatewayState {
  if (!g) return 'unknown'
  if (!g.reachable) return 'down'
  if (!g.authorized) return 'unauthorized'
  return 'ready'
}

/** OpenAI-compatible base URL for clients (`<public_url>/v1`), or null when not configured. */
export function inferenceUrl(g: Pick<GatewayStatus, 'public_url'> | undefined): string | null {
  const root = g?.public_url?.trim()
  if (!root) return null
  return `${root.replace(/\/+$/, '').replace(/\/v1$/, '')}/v1`
}

export const GATEWAY_STATE_LABEL: Record<GatewayState, string> = {
  ready: 'Ready',
  unauthorized: 'Admin key rejected',
  down: 'Unreachable',
  unknown: 'Checking…',
}

/** Stable categorical color per gateway: config order, never rank in a filtered view. */
export function gatewayColor(gateways: readonly GatewayStatus[], id: string): string {
  const i = gateways.findIndex((g) => g.id === id)
  return i >= 0 && i < 8 ? `var(--series-${i + 1})` : 'var(--series-other)'
}

// --- endpoints and instances ------------------------------------------------------

/**
 * Canonical form of an OpenAI-compatible base URL, for matching a gateway endpoint against
 * an instance's `endpoint`: lowercase scheme and host, default ports dropped, trailing
 * slashes and a trailing `/v1` removed.
 */
export function normalizeEndpoint(url: string): string {
  try {
    const u = new URL(url.trim())
    let path = u.pathname.replace(/\/+$/, '')
    if (path.endsWith('/v1')) path = path.slice(0, -3)
    return `${u.protocol}//${u.host}${path}`.toLowerCase()
  } catch {
    return url.trim().replace(/\/+$/, '').replace(/\/v1$/, '').toLowerCase()
  }
}

/** The host only resolves on the machine running the instance. */
export function isLoopback(url: string): boolean {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return false
  }
  host = host.replace(/^\[|\]$/g, '')
  return (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host === '::' ||
    /^127\.\d+\.\d+\.\d+$/.test(host)
  )
}

export interface ExposableInstance {
  backend: BackendStatus
  instance: InstanceView
  /** Non-null for every entry: instances without an endpoint are not exposable. */
  endpoint: string
}

/** Instances with an endpoint (running ones only by default), in backend then name order. */
export function exposableInstances(
  entries: { backend: BackendStatus; instances: InstanceView[] | undefined }[],
  { runningOnly = true } = {},
): ExposableInstance[] {
  const out: ExposableInstance[] = []
  for (const { backend, instances } of entries) {
    for (const instance of instances ?? []) {
      if ((!runningOnly || instance.status === 'running') && instance.endpoint) {
        out.push({ backend, instance, endpoint: instance.endpoint })
      }
    }
  }
  return out.sort(
    (a, b) =>
      a.backend.name.localeCompare(b.backend.name) || a.instance.name.localeCompare(b.instance.name),
  )
}

/** Gateway endpoint id → the instance serving it (matched on the normalized URL). */
export function linkEndpoints<T extends { endpoint: string }>(
  endpoints: GwEndpoint[],
  instances: T[],
): Map<number, T> {
  const byUrl = new Map<string, T>()
  for (const i of instances) byUrl.set(normalizeEndpoint(i.endpoint), i)
  const out = new Map<number, T>()
  for (const e of endpoints) {
    const hit = byUrl.get(normalizeEndpoint(e.base_url))
    if (hit) out.set(e.id, hit)
  }
  return out
}

/** Normalized base URLs already registered on a gateway. */
export function exposedUrls(endpoints: GwEndpoint[] | undefined): Set<string> {
  return new Set((endpoints ?? []).map((e) => normalizeEndpoint(e.base_url)))
}

/** Gateway endpoint names must be unique; a readable default for an instance. */
export function defaultEndpointName(backendId: string, instanceName: string): string {
  return `${backendId}-${instanceName}`.toLowerCase().replace(/[^a-z0-9._-]+/g, '-')
}

// --- API keys ----------------------------------------------------------------------

export type KeyState = 'active' | 'disabled' | 'expired' | 'exhausted' | 'throttled'

/** A limit of null or 0 disables that gate. */
function limitOf(v: number | null | undefined): number | null {
  return v != null && v > 0 ? v : null
}

export function keyState(k: GwKey, now = Date.now()): KeyState {
  if (!k.enabled) return 'disabled'
  if (k.expires_at && Date.parse(k.expires_at) <= now) return 'expired'
  const quota = limitOf(k.token_quota)
  if (quota != null && k.tokens_used >= quota) return 'exhausted'
  const daily = limitOf(k.tpd_limit)
  if (daily != null && k.tokens_used_today >= daily) return 'throttled'
  return 'active'
}

/** Share of the lifetime token quota used, or null when there is no quota. */
export function quotaRatio(k: GwKey): number | null {
  const quota = limitOf(k.token_quota)
  return quota == null ? null : k.tokens_used / quota
}

/** Share of today's (UTC) token limit used, or null when there is no daily limit. */
export function dailyRatio(k: GwKey): number | null {
  const daily = limitOf(k.tpd_limit)
  return daily == null ? null : k.tokens_used_today / daily
}

/** Compact summary of the per-minute limits, e.g. "60 req/min · 20K tok/min"; null when neither is set. */
export function rateLimitSummary(k: GwKey, compact: (n: number) => string): string | null {
  const parts: string[] = []
  const rpm = limitOf(k.rpm_limit)
  const tpm = limitOf(k.tpm_limit)
  if (rpm != null) parts.push(`${compact(rpm)} req/min`)
  if (tpm != null) parts.push(`${compact(tpm)} tok/min`)
  return parts.length ? parts.join(' · ') : null
}

const WEEK_MS = 7 * 24 * 3600 * 1000

/**
 * Keys that have stopped or are about to stop working: daily limit reached, quota or daily
 * limit ≥ 80%, or expiring within a week.
 */
export function keysNeedingAttention(keys: GwKey[], now = Date.now()) {
  return keys.flatMap((k) => {
    const state = keyState(k, now)
    if (state === 'throttled') return [{ key: k, reasons: ['daily token limit reached, resets 00:00 UTC'] }]
    if (state !== 'active') return []
    const reasons: string[] = []
    const q = quotaRatio(k)
    if (q != null && q >= 0.8) reasons.push(`${Math.round(q * 100)}% of lifetime token quota used`)
    const d = dailyRatio(k)
    if (d != null && d >= 0.8) reasons.push(`${Math.round(d * 100)}% of daily token limit used`)
    if (k.expires_at && Date.parse(k.expires_at) - now < WEEK_MS) reasons.push('expires soon')
    return reasons.length ? [{ key: k, reasons }] : []
  })
}

// --- usage ---------------------------------------------------------------------------

export const USAGE_ENDPOINTS: { value: GwUsageEndpoint; label: string }[] = [
  { value: 'responses', label: 'Responses' },
  { value: 'images.generations', label: 'Image generations' },
  { value: 'images.edits', label: 'Image edits' },
  { value: 'audio.speech', label: 'Speech' },
]

export function isUsageEndpoint(v: unknown): v is GwUsageEndpoint {
  return USAGE_ENDPOINTS.some((e) => e.value === v)
}

export function endpointLabel(v: string | null | undefined): string {
  return USAGE_ENDPOINTS.find((e) => e.value === v)?.label ?? v ?? '(unknown)'
}

/** Spend tile sub-text: what the cost leaves out. */
export function unpricedSummary(t: Pick<UsageTotals, 'unpricedTokens' | 'unpricedRequests'>): string {
  const parts: string[] = []
  if (t.unpricedTokens > 0) parts.push(`${formatCompact(t.unpricedTokens)} tokens`)
  if (t.unpricedRequests > 0) {
    parts.push(`${formatCompact(t.unpricedRequests)} media request${t.unpricedRequests === 1 ? '' : 's'}`)
  }
  return parts.length ? `${parts.join(' and ')} without a price` : 'At prices when served'
}

export interface UsageTotals {
  requests: number
  input: number
  output: number
  cached: number
  total: number
  toolCalls: number
  /** USD, at the model prices in effect when each request was served. */
  cost: number
  /** Tokens of requests whose model had no price; not reflected in `cost`. */
  unpricedTokens: number
  /** Generated images (gateway 0.2.0; 0 on older gateways). */
  images: number
  /** Seconds of generated audio. */
  audioSeconds: number
  /** Image/speech requests whose model had no unit price; not reflected in `cost`. */
  unpricedRequests: number
  /** Request-weighted mean across rows; null without requests. */
  avgLatencyMs: number | null
}

export function sumUsage(rows: readonly GwUsageRow[]): UsageTotals {
  let requests = 0
  let input = 0
  let output = 0
  let cached = 0
  let total = 0
  let toolCalls = 0
  let cost = 0
  let unpricedTokens = 0
  let images = 0
  let audioSeconds = 0
  let unpricedRequests = 0
  let latencyWeight = 0
  for (const r of rows) {
    requests += r.requests
    input += r.input_tokens ?? 0
    output += r.output_tokens ?? 0
    cached += r.cached_tokens ?? 0
    total += r.total_tokens
    toolCalls += r.tool_calls ?? 0
    cost += r.cost
    unpricedTokens += r.unpriced_tokens
    images += r.images ?? 0
    audioSeconds += r.audio_seconds ?? 0
    unpricedRequests += r.unpriced_requests ?? 0
    latencyWeight += r.avg_latency_ms * r.requests
  }
  return {
    requests,
    input,
    output,
    cached,
    total,
    toolCalls,
    cost,
    unpricedTokens,
    images,
    audioSeconds,
    unpricedRequests,
    avgLatencyMs: requests > 0 ? latencyWeight / requests : null,
  }
}

export type UsageRange = '24h' | '7d' | '30d' | '90d'

export const USAGE_RANGES: { value: UsageRange; label: string; days: number }[] = [
  { value: '24h', label: 'Last 24 hours', days: 1 },
  { value: '7d', label: 'Last 7 days', days: 7 },
  { value: '30d', label: 'Last 30 days', days: 30 },
  { value: '90d', label: 'Last 90 days', days: 90 },
]

/**
 * Lower bound for a range, floored to the hour so the query key (and the cache) stays stable
 * between polls instead of changing every render.
 */
export function rangeSince(range: UsageRange, now = Date.now()): string {
  const days = USAGE_RANGES.find((r) => r.value === range)?.days ?? 7
  const hour = 3600 * 1000
  return new Date(Math.floor((now - days * 24 * hour) / hour) * hour).toISOString()
}

/** UTC calendar days from `since` to `now`, inclusive, as `YYYY-MM-DD`. */
export function daysBetween(since: string, now = Date.now()): string[] {
  const start = new Date(since)
  const d = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
  const out: string[] = []
  for (let t = d; t <= now; t += 24 * 3600 * 1000) out.push(new Date(t).toISOString().slice(0, 10))
  return out
}

/** The `day` column may be a date or a timestamp; keep the calendar day. */
export function dayOf(row: GwUsageRow): string | null {
  return row.day ? row.day.slice(0, 10) : null
}

/**
 * One row per day with a value per series (`seriesOf` picks the series name, `valueOf` the
 * number), zero-filled so gaps read as zero instead of being interpolated across.
 */
export function dailySeries<R extends GwUsageRow>(
  rows: readonly R[],
  days: string[],
  seriesOf: (r: R) => string,
  valueOf: (r: R) => number,
): { day: string; [series: string]: number | string }[] {
  const byDay = new Map<string, Record<string, number>>()
  for (const day of days) byDay.set(day, {})
  for (const r of rows) {
    const day = dayOf(r)
    if (!day) continue
    const slot = byDay.get(day) ?? {}
    const s = seriesOf(r)
    slot[s] = (slot[s] ?? 0) + valueOf(r)
    byDay.set(day, slot)
  }
  const series = new Set(rows.map(seriesOf))
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, values]) => {
      const row: { day: string; [series: string]: number | string } = { day }
      for (const s of series) row[s] = values[s] ?? 0
      return row
    })
}

/** Rows sorted by total tokens, largest first, with each row's share of the total. */
export function rankUsage<R extends GwUsageRow>(rows: readonly R[]): (R & { share: number })[] {
  const total = rows.reduce((n, r) => n + r.total_tokens, 0)
  return [...rows]
    .sort((a, b) => b.total_tokens - a.total_tokens || b.requests - a.requests)
    .map((r) => ({ ...r, share: total > 0 ? r.total_tokens / total : 0 }))
}

/** No token of the row was priced: its spend is unknown rather than zero. */
/**
 * Nothing in the row has a price: all its tokens are unpriced, or (media-only rows) it has
 * unpriced image/speech requests and no cost at all.
 */
export function isUnpriced(
  r: Pick<GwUsageRow, 'total_tokens' | 'unpriced_tokens' | 'cost'> & Partial<Pick<GwUsageRow, 'unpriced_requests'>>,
): boolean {
  if (r.total_tokens > 0) return r.unpriced_tokens >= r.total_tokens
  return (r.unpriced_requests ?? 0) > 0 && !r.cost
}

/** What a partially priced row's cost leaves out, or null when everything is priced. */
export function unpricedNote(r: Pick<GwUsageRow, 'unpriced_tokens'> & Partial<Pick<GwUsageRow, 'unpriced_requests'>>): string | null {
  const parts: string[] = []
  if (r.unpriced_tokens > 0) parts.push(`${formatNumber(r.unpriced_tokens, 0)} tokens`)
  if ((r.unpriced_requests ?? 0) > 0) parts.push(`${formatNumber(r.unpriced_requests, 0)} media requests`)
  return parts.length ? `${parts.join(' and ')} without a price are not included` : null
}

/** CSV with a header row; values containing separators or quotes are quoted. */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\n') + '\n'
}

// --- forms ------------------------------------------------------------------------------

/** Changed fields only, compared by canonical JSON value; `undefined` in `after` means "leave as is". */
export function diffFields<T extends object>(before: T, after: Partial<T>): Partial<T> {
  const patch: Partial<T> = {}
  for (const key of Object.keys(after) as (keyof T)[]) {
    const b = after[key]
    if (b === undefined) continue
    if (canon(before[key] ?? null) !== canon(b ?? null)) patch[key] = b
  }
  return patch
}

/** `KEY: value` lines → header map. Blank lines are skipped; returns null when empty. */
export function parseHeaders(text: string): Record<string, string> | null {
  const out: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const i = line.indexOf(':')
    if (i <= 0) continue
    const k = line.slice(0, i).trim()
    const v = line.slice(i + 1).trim()
    if (k) out[k] = v
  }
  return Object.keys(out).length ? out : null
}

/** Blank → null, otherwise a finite number (or undefined when invalid). */
export function parseOptionalNumber(text: string, integer = false): number | null | undefined {
  const t = text.trim()
  if (!t) return null
  const n = Number(t)
  if (!Number.isFinite(n) || n < 0) return undefined
  return integer ? Math.trunc(n) : n
}

// --- client quick start ---------------------------------------------------------------

export type SnippetLang = 'curl' | 'python' | 'javascript'

/**
 * Minimal calls against a gateway for one capability (Responses, Images or Speech); the key
 * stays a placeholder.
 */
export function quickStartSnippets(
  baseUrl: string,
  model: string,
  capability: GwCapability = 'chat',
): Record<SnippetLang, string> {
  if (capability === 'image') {
    return {
      curl: `curl ${baseUrl}/images/generations \\
  -H "Authorization: Bearer $ECG_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model": "${model}", "prompt": "A castle at dusk", "size": "1024x1024"}' \\
  | jq -r '.data[0].b64_json' | base64 --decode > image.png`,
      python: `import base64
from openai import OpenAI

client = OpenAI(base_url="${baseUrl}", api_key="ecg_...")
result = client.images.generate(model="${model}", prompt="A castle at dusk", size="1024x1024")
with open("image.png", "wb") as f:
    f.write(base64.b64decode(result.data[0].b64_json))`,
      javascript: `import fs from "node:fs";
import OpenAI from "openai";

const client = new OpenAI({ baseURL: "${baseUrl}", apiKey: "ecg_..." });
const result = await client.images.generate({ model: "${model}", prompt: "A castle at dusk", size: "1024x1024" });
fs.writeFileSync("image.png", Buffer.from(result.data[0].b64_json, "base64"));`,
    }
  }
  if (capability === 'speech') {
    return {
      curl: `curl ${baseUrl}/audio/speech \\
  -H "Authorization: Bearer $ECG_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model": "${model}", "input": "Hello!", "response_format": "wav"}' \\
  --output speech.wav`,
      python: `from openai import OpenAI

client = OpenAI(base_url="${baseUrl}", api_key="ecg_...")
with client.audio.speech.with_streaming_response.create(
    model="${model}",
    voice="default",  # voice names depend on the model
    input="Hello!",
    response_format="wav",
) as response:
    response.stream_to_file("speech.wav")`,
      javascript: `import fs from "node:fs";
import OpenAI from "openai";

const client = new OpenAI({ baseURL: "${baseUrl}", apiKey: "ecg_..." });
const response = await client.audio.speech.create({
  model: "${model}",
  voice: "default", // voice names depend on the model
  input: "Hello!",
  response_format: "wav",
});
fs.writeFileSync("speech.wav", Buffer.from(await response.arrayBuffer()));`,
    }
  }
  return {
    curl: `curl ${baseUrl}/responses \\
  -H "Authorization: Bearer $ECG_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model": "${model}", "input": "Hello!"}'`,
    python: `from openai import OpenAI

client = OpenAI(base_url="${baseUrl}", api_key="ecg_...")
response = client.responses.create(model="${model}", input="Hello!")
print(response.output_text)`,
    javascript: `import OpenAI from "openai";

const client = new OpenAI({ baseURL: "${baseUrl}", apiKey: "ecg_..." });
const response = await client.responses.create({ model: "${model}", input: "Hello!" });
console.log(response.output_text);`,
  }
}
