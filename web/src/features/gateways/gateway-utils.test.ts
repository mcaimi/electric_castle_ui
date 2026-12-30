import { describe, expect, it } from 'vitest'
import type { GwEndpoint, GwKey, GwUsageRow } from '@/api/gateway-types'
import type { BackendStatus, InstanceView } from '@/api/types'
import {
  dailySeries,
  daysBetween,
  defaultCapabilities,
  defaultEndpointName,
  endpointLabel,
  isUsageEndpoint,
  modelCapabilities,
  unitPriceLabel,
  unpricedNote,
  unpricedSummary,
  diffFields,
  exposableInstances,
  gatewayColor,
  gatewayState,
  inferenceUrl,
  isLoopback,
  keyState,
  keysNeedingAttention,
  dailyRatio,
  quotaRatio,
  rateLimitSummary,
  linkEndpoints,
  normalizeEndpoint,
  parseHeaders,
  parseOptionalNumber,
  quickStartSnippets,
  rangeSince,
  isUnpriced,
  rankUsage,
  sumUsage,
  toCsv,
} from './gateway-utils'

const row = (over: Partial<GwUsageRow> = {}): GwUsageRow => ({
  api_key_id: null,
  model_name: null,
  day: null,
  requests: 1,
  input_tokens: 10,
  output_tokens: 5,
  cached_tokens: 0,
  tool_calls: 0,
  avg_latency_ms: 100,
  total_tokens: 15,
  cost: 0,
  unpriced_tokens: 0,
  images: 0,
  audio_seconds: 0,
  unpriced_requests: 0,
  ...over,
})

const key = (over: Partial<GwKey> = {}): GwKey => ({
  id: 1,
  name: 'k',
  owner: null,
  prefix: 'ecg_abcd',
  enabled: true,
  allow_all_models: false,
  models: [],
  mcp_servers: [],
  token_quota: null,
  tokens_used: 0,
  rpm_limit: null,
  tpm_limit: null,
  tpd_limit: null,
  tokens_used_today: 0,
  expires_at: null,
  created_at: '2026-01-01T00:00:00Z',
  ...over,
})

const endpoint = (id: number, base_url: string): GwEndpoint => ({
  id,
  name: `e${id}`,
  kind: 'openai_compat',
  base_url,
  has_api_key: false,
  header_names: [],
  timeout_seconds: null,
  enabled: true,
  created_at: '2026-01-01T00:00:00Z',
})

describe('gatewayState', () => {
  it('maps reachability and authorization', () => {
    const g = { id: 'a', name: 'a', version: null, error: null }
    expect(gatewayState(undefined)).toBe('unknown')
    expect(gatewayState({ ...g, reachable: false, authorized: false })).toBe('down')
    expect(gatewayState({ ...g, reachable: true, authorized: false })).toBe('unauthorized')
    expect(gatewayState({ ...g, reachable: true, authorized: true })).toBe('ready')
  })
})

describe('inferenceUrl', () => {
  it('appends /v1 once and handles missing values', () => {
    expect(inferenceUrl({ public_url: 'https://gw.example.com' })).toBe('https://gw.example.com/v1')
    expect(inferenceUrl({ public_url: 'https://gw.example.com/v1/' })).toBe('https://gw.example.com/v1')
    expect(inferenceUrl({ public_url: 'https://h/prefix/' })).toBe('https://h/prefix/v1')
    expect(inferenceUrl({ public_url: null })).toBeNull()
    expect(inferenceUrl({})).toBeNull()
    expect(inferenceUrl(undefined)).toBeNull()
  })
})

describe('gatewayColor', () => {
  it('follows config order and folds past eight', () => {
    const gws = Array.from({ length: 9 }, (_, i) => ({ id: `g${i}` })) as never[]
    expect(gatewayColor(gws, 'g0')).toBe('var(--series-1)')
    expect(gatewayColor(gws, 'g8')).toBe('var(--series-other)')
  })
})

describe('normalizeEndpoint', () => {
  it('ignores case, trailing slashes and /v1', () => {
    expect(normalizeEndpoint('http://Host:8001/v1/')).toBe('http://host:8001')
    expect(normalizeEndpoint('http://host:8001')).toBe('http://host:8001')
    expect(normalizeEndpoint('https://host:443/v1')).toBe('https://host')
    expect(normalizeEndpoint('http://host/proxy/v1')).toBe('http://host/proxy')
  })
})

describe('isLoopback', () => {
  it.each([
    ['http://localhost:8000/v1', true],
    ['http://127.0.0.1:8000', true],
    ['http://127.1.2.3', true],
    ['http://[::1]:8000', true],
    ['http://0.0.0.0:8000', true],
    ['http://10.0.0.5:8000', false],
    ['http://gpu-node.lan:8000', false],
    ['not a url', false],
  ])('%s → %s', (url, expected) => expect(isLoopback(url)).toBe(expected))
})

describe('instances and endpoints', () => {
  const backend = { id: 'node-a', name: 'Node A' } as BackendStatus
  const inst = (name: string, status: string, ep: string | null) =>
    ({ id: name, name, status, endpoint: ep }) as unknown as InstanceView

  it('lists only running instances with an endpoint unless asked', () => {
    const entries = [
      {
        backend,
        instances: [
          inst('b', 'running', 'http://127.0.0.1:8001/v1'),
          inst('a', 'running', 'http://127.0.0.1:8002/v1'),
          inst('c', 'stopped', 'http://127.0.0.1:8003/v1'),
          inst('d', 'running', null),
        ],
      },
    ]
    expect(exposableInstances(entries).map((e) => e.instance.name)).toEqual(['a', 'b'])
    expect(exposableInstances(entries, { runningOnly: false }).map((e) => e.instance.name)).toEqual([
      'a',
      'b',
      'c',
    ])
  })

  it('links endpoints to instances by normalized URL', () => {
    const links = linkEndpoints(
      [endpoint(1, 'http://127.0.0.1:8001'), endpoint(2, 'http://elsewhere/v1')],
      [{ endpoint: 'http://127.0.0.1:8001/v1/', tag: 'x' }],
    )
    expect(links.get(1)?.tag).toBe('x')
    expect(links.has(2)).toBe(false)
  })

  it('builds a safe default endpoint name', () => {
    expect(defaultEndpointName('Mac Pro', 'Llama 3/8B')).toBe('mac-pro-llama-3-8b')
  })
})

describe('keys', () => {
  const now = Date.parse('2026-06-01T00:00:00Z')
  it('derives state', () => {
    expect(keyState(key(), now)).toBe('active')
    expect(keyState(key({ enabled: false }), now)).toBe('disabled')
    expect(keyState(key({ expires_at: '2026-05-01T00:00:00Z' }), now)).toBe('expired')
    expect(keyState(key({ token_quota: 100, tokens_used: 100 }), now)).toBe('exhausted')
    expect(keyState(key({ tpd_limit: 50, tokens_used_today: 50 }), now)).toBe('throttled')
    // An exhausted lifetime quota outranks the daily limit.
    expect(keyState(key({ token_quota: 100, tokens_used: 100, tpd_limit: 50, tokens_used_today: 60 }), now)).toBe(
      'exhausted',
    )
  })

  it('treats a limit of 0 as unlimited', () => {
    expect(keyState(key({ token_quota: 0, tokens_used: 5 }), now)).toBe('active')
    expect(keyState(key({ tpd_limit: 0, tokens_used_today: 5 }), now)).toBe('active')
    expect(quotaRatio(key({ token_quota: 0 }))).toBeNull()
    expect(dailyRatio(key({ tpd_limit: 0 }))).toBeNull()
    expect(rateLimitSummary(key({ rpm_limit: 0, tpm_limit: 0 }), String)).toBeNull()
  })

  it('computes usage ratios and rate summary', () => {
    expect(quotaRatio(key({ token_quota: 200, tokens_used: 50 }))).toBe(0.25)
    expect(dailyRatio(key({ tpd_limit: 100, tokens_used_today: 40 }))).toBe(0.4)
    expect(rateLimitSummary(key({ rpm_limit: 60 }), String)).toBe('60 req/min')
    expect(rateLimitSummary(key({ rpm_limit: 60, tpm_limit: 20000 }), String)).toBe('60 req/min · 20000 tok/min')
  })

  it('flags keys at their daily limit, near a token limit or expiring', () => {
    const out = keysNeedingAttention(
      [
        key({ id: 1, token_quota: 100, tokens_used: 85 }),
        key({ id: 2, expires_at: '2026-06-03T00:00:00Z' }),
        key({ id: 3, token_quota: 100, tokens_used: 10 }),
        key({ id: 4, enabled: false, token_quota: 100, tokens_used: 99 }),
        key({ id: 5, tpd_limit: 100, tokens_used_today: 90 }),
        key({ id: 6, tpd_limit: 100, tokens_used_today: 100 }),
        key({ id: 7, token_quota: 100, tokens_used: 100 }),
      ],
      now,
    )
    expect(out.map((o) => o.key.id)).toEqual([1, 2, 5, 6])
    expect(out[0]!.reasons[0]).toMatch(/85% of lifetime/)
    expect(out[2]!.reasons[0]).toMatch(/90% of daily/)
    expect(out[3]!.reasons[0]).toMatch(/daily token limit reached/)
  })
})

describe('usage', () => {
  it('sums and weights latency by requests', () => {
    const t = sumUsage([row({ requests: 1, avg_latency_ms: 100 }), row({ requests: 3, avg_latency_ms: 200 })])
    expect(t.requests).toBe(4)
    expect(t.total).toBe(30)
    expect(t.avgLatencyMs).toBe(175)
    expect(sumUsage([]).avgLatencyMs).toBeNull()
  })

  it('sums spend and unpriced tokens', () => {
    const t = sumUsage([row({ cost: 0.25 }), row({ cost: 0, unpriced_tokens: 15 }), row({ cost: 0.5 })])
    expect(t.cost).toBe(0.75)
    expect(t.unpricedTokens).toBe(15)
  })

  it('flags rows with no priced token', () => {
    expect(isUnpriced(row({ unpriced_tokens: 15 }))).toBe(true)
    expect(isUnpriced(row({ unpriced_tokens: 5, cost: 0.1 }))).toBe(false)
    expect(isUnpriced(row({ total_tokens: 0 }))).toBe(false)
  })

  it('sums images, audio and unpriced media requests', () => {
    const t = sumUsage([
      row({ total_tokens: 0, images: 3, unpriced_requests: 1 }),
      row({ total_tokens: 0, audio_seconds: 12.5 }),
    ])
    expect(t.images).toBe(3)
    expect(t.audioSeconds).toBe(12.5)
    expect(t.unpricedRequests).toBe(1)
  })

  it('treats media fields missing on older gateways as zero', () => {
    const old = row()
    delete (old as Partial<GwUsageRow>).images
    delete (old as Partial<GwUsageRow>).audio_seconds
    delete (old as Partial<GwUsageRow>).unpriced_requests
    expect(sumUsage([old])).toMatchObject({ images: 0, audioSeconds: 0, unpricedRequests: 0 })
  })

  it('flags media-only rows without a unit price', () => {
    expect(isUnpriced(row({ total_tokens: 0, unpriced_tokens: 0, images: 2, unpriced_requests: 2 }))).toBe(true)
    expect(isUnpriced(row({ total_tokens: 0, images: 2, unpriced_requests: 1, cost: 0.04 }))).toBe(false)
  })

  it('describes what the cost leaves out', () => {
    expect(unpricedSummary({ unpricedTokens: 0, unpricedRequests: 0 })).toBe('At prices when served')
    expect(unpricedSummary({ unpricedTokens: 1500, unpricedRequests: 1 })).toBe(
      '1.5K tokens and 1 media request without a price',
    )
    expect(unpricedNote(row())).toBeNull()
    expect(unpricedNote(row({ unpriced_requests: 2 }))).toBe('2 media requests without a price are not included')
  })

  it('labels usage endpoints', () => {
    expect(endpointLabel('audio.speech')).toBe('Speech')
    expect(endpointLabel('future.thing')).toBe('future.thing')
    expect(isUsageEndpoint('images.edits')).toBe(true)
    expect(isUsageEndpoint('nope')).toBe(false)
  })

  it('treats null token counts as zero', () => {
    expect(sumUsage([row({ input_tokens: null, cached_tokens: null })]).input).toBe(0)
  })

  it('floors the range start to the hour', () => {
    const now = Date.parse('2026-06-10T12:34:56Z')
    expect(rangeSince('24h', now)).toBe('2026-06-09T12:00:00.000Z')
    expect(rangeSince('7d', now)).toBe('2026-06-03T12:00:00.000Z')
  })

  it('lists UTC days inclusively', () => {
    expect(daysBetween('2026-06-08T12:00:00Z', Date.parse('2026-06-10T01:00:00Z'))).toEqual([
      '2026-06-08',
      '2026-06-09',
      '2026-06-10',
    ])
  })

  it('zero-fills daily series', () => {
    const rows = [row({ day: '2026-06-09', total_tokens: 7, model_name: 'a' })]
    const out = dailySeries(rows, ['2026-06-08', '2026-06-09'], (r) => r.model_name!, (r) => r.total_tokens)
    expect(out).toEqual([
      { day: '2026-06-08', a: 0 },
      { day: '2026-06-09', a: 7 },
    ])
  })

  it('ranks by tokens with shares', () => {
    const out = rankUsage([row({ total_tokens: 25, model_name: 'b' }), row({ total_tokens: 75, model_name: 'a' })])
    expect(out.map((r) => [r.model_name, r.share])).toEqual([
      ['a', 0.75],
      ['b', 0.25],
    ])
  })

  it('quotes CSV cells when needed', () => {
    expect(toCsv(['a', 'b'], [['x,y', 'say "hi"'], [null, 3]])).toBe('a,b\n"x,y","say ""hi"""\n,3\n')
  })
})

describe('forms', () => {
  it('diffs only changed fields', () => {
    const before = { name: 'a', models: ['x'], token_quota: null as number | null }
    expect(diffFields(before, { name: 'a', models: ['x'], token_quota: null })).toEqual({})
    expect(diffFields(before, { name: 'b', models: ['x', 'y'] })).toEqual({ name: 'b', models: ['x', 'y'] })
    expect(diffFields<typeof before>({ ...before, token_quota: 5 }, { token_quota: null })).toEqual({ token_quota: null })
  })

  it('parses header lines', () => {
    expect(parseHeaders('X-A: 1\n\nbad line\nAuthorization: Bearer a:b')).toEqual({
      'X-A': '1',
      Authorization: 'Bearer a:b',
    })
    expect(parseHeaders('  ')).toBeNull()
  })

  it('parses optional numbers', () => {
    expect(parseOptionalNumber('')).toBeNull()
    expect(parseOptionalNumber('2.5')).toBe(2.5)
    expect(parseOptionalNumber('2.5', true)).toBe(2)
    expect(parseOptionalNumber('-1')).toBeUndefined()
    expect(parseOptionalNumber('abc')).toBeUndefined()
  })
})

describe('capabilities', () => {
  it('defaults to chat for models from older gateways and sorts canonically', () => {
    expect(modelCapabilities({})).toEqual(['chat'])
    expect(modelCapabilities({ capabilities: [] })).toEqual(['chat'])
    expect(modelCapabilities({ capabilities: ['speech', 'chat'] })).toEqual(['chat', 'speech'])
  })

  it('preselects chat for vLLM instances and nothing for vllm-omni', () => {
    expect(defaultCapabilities('vllm')).toEqual(['chat'])
    expect(defaultCapabilities('vllm-omni')).toEqual([])
  })

  it('formats unit prices', () => {
    expect(unitPriceLabel({ price_per_image: null, price_per_audio_second: null })).toBeNull()
    expect(unitPriceLabel({ price_per_image: 0.04, price_per_audio_second: 0.0002 })).toBe(
      '$0.04/image · $0.0002/audio s',
    )
  })
})

describe('quickStartSnippets', () => {
  const url = 'https://gw.example.com/v1'

  it('calls the Responses API for chat', () => {
    const s = quickStartSnippets(url, 'llama')
    expect(s.curl).toContain(`${url}/responses`)
    expect(s.python).toContain('client.responses.create(model="llama"')
  })

  it('generates images as base64', () => {
    const s = quickStartSnippets(url, 'z-image', 'image')
    expect(s.curl).toContain(`${url}/images/generations`)
    expect(s.curl).toContain('"model": "z-image"')
    expect(s.python).toContain('client.images.generate(model="z-image"')
    expect(s.javascript).toContain('b64_json')
  })

  it('writes speech to a file', () => {
    const s = quickStartSnippets(url, 'tts', 'speech')
    expect(s.curl).toContain(`${url}/audio/speech`)
    expect(s.curl).toContain('--output speech.wav')
    expect(s.python).toContain('stream_to_file("speech.wav")')
    expect(s.javascript).toContain('client.audio.speech.create')
  })
})
