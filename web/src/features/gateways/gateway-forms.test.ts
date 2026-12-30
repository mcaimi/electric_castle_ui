import { describe, expect, it } from 'vitest'
import {
  endpointFormSchema,
  keyFormSchema,
  defaultModelValues,
  mcpFormSchema,
  modelFormSchema,
  modelPayload,
  toLocalInput,
  URL_PATTERN,
} from './gateway-forms'

describe('URL_PATTERN', () => {
  it.each(['https://host:8000/v1', 'http://localhost', 'https://10.0.0.1/mcp'])('accepts %s', (url) => {
    expect(URL_PATTERN.test(url)).toBe(true)
  })

  it.each(['ftp://host', 'https://', 'host:8000', ''])('rejects %s', (url) => {
    expect(URL_PATTERN.test(url)).toBe(false)
  })
})

describe('endpointFormSchema', () => {
  const valid = { name: 'up', base_url: 'https://host:8000/v1', api_key: '', headers: '', timeout: '1.5', enabled: true }

  it('accepts a valid form', () => {
    expect(endpointFormSchema.safeParse(valid).success).toBe(true)
  })

  it('accepts a blank timeout (gateway default)', () => {
    expect(endpointFormSchema.safeParse({ ...valid, timeout: '' }).success).toBe(true)
  })

  it('rejects a blank name', () => {
    expect(endpointFormSchema.safeParse({ ...valid, name: '  ' }).success).toBe(false)
  })

  it('rejects a non-http(s) URL and one with spaces', () => {
    expect(endpointFormSchema.safeParse({ ...valid, base_url: 'ftp://host' }).success).toBe(false)
    expect(endpointFormSchema.safeParse({ ...valid, base_url: 'https://ho st' }).success).toBe(false)
  })

  it('rejects negative and non-numeric timeouts', () => {
    expect(endpointFormSchema.safeParse({ ...valid, timeout: '-1' }).success).toBe(false)
    expect(endpointFormSchema.safeParse({ ...valid, timeout: 'soon' }).success).toBe(false)
  })
})

describe('modelFormSchema', () => {
  const valid = {
    public_name: 'big-model',
    endpoint_id: '3',
    upstream_name: 'meta/Llama-3',
    capabilities: ['chat' as const],
    context_window: '8192',
    input_price: '0.5',
    output_price: '',
    image_price: '',
    audio_price: '',
    enabled: false,
  }

  it('accepts a valid form with blank optional numbers', () => {
    expect(modelFormSchema.safeParse(valid).success).toBe(true)
  })

  it('rejects a blank public name or upstream', () => {
    expect(modelFormSchema.safeParse({ ...valid, public_name: '' }).success).toBe(false)
    expect(modelFormSchema.safeParse({ ...valid, upstream_name: ' ' }).success).toBe(false)
  })

  it('truncates fractional context windows (pre-existing behavior) but rejects negative', () => {
    const r = modelFormSchema.safeParse({ ...valid, context_window: '3.5' })
    expect(r.success).toBe(true)
    expect(r.success && r.data.context_window).toBe('3.5')
    expect(modelFormSchema.safeParse({ ...valid, context_window: '-1' }).success).toBe(false)
  })

  it('rejects negative prices', () => {
    expect(modelFormSchema.safeParse({ ...valid, input_price: '-0.5' }).success).toBe(false)
    expect(modelFormSchema.safeParse({ ...valid, image_price: '-1' }).success).toBe(false)
    expect(modelFormSchema.safeParse({ ...valid, audio_price: 'x' }).success).toBe(false)
  })

  it('requires at least one capability', () => {
    expect(modelFormSchema.safeParse({ ...valid, capabilities: [] }).success).toBe(false)
    expect(modelFormSchema.safeParse({ ...valid, capabilities: ['image', 'speech'] }).success).toBe(true)
  })

  it('seeds capabilities and unit prices from the model', () => {
    const v = defaultModelValues(
      {
        id: 1,
        public_name: 'tts',
        backend_id: 2,
        upstream_name: 'u',
        context_window: null,
        input_price_per_mtok: null,
        output_price_per_mtok: null,
        price_per_image: null,
        price_per_audio_second: 0.0002,
        capabilities: ['speech'],
        enabled: true,
        created_at: '2026-01-01T00:00:00Z',
      },
      [],
    )
    expect(v.capabilities).toEqual(['speech'])
    expect(v.audio_price).toBe('0.0002')
    // Gateways before 0.2.0 send no capabilities: every model is a chat model.
    expect(defaultModelValues(null, []).capabilities).toEqual(['chat'])
  })
})

describe('modelPayload', () => {
  const values = {
    public_name: ' img ',
    endpoint_id: '3',
    upstream_name: 'z-image',
    capabilities: ['image' as const, 'chat' as const],
    context_window: '',
    input_price: '0.5',
    output_price: '',
    image_price: '0.04',
    audio_price: '0.001',
    enabled: true,
  }

  it('sends capabilities in canonical order and keeps prices of unticked capabilities', () => {
    expect(modelPayload(values, true)).toEqual({
      public_name: 'img',
      backend_id: 3,
      upstream_name: 'z-image',
      context_window: null,
      input_price_per_mtok: 0.5,
      output_price_per_mtok: null,
      enabled: true,
      capabilities: ['chat', 'image'],
      price_per_image: 0.04,
      price_per_audio_second: 0.001,
    })
  })

  it('leaves capability and unit-price fields out for gateways before 0.2.0', () => {
    const p = modelPayload(values, false)
    expect(p).not.toHaveProperty('capabilities')
    expect(p).not.toHaveProperty('price_per_image')
    expect(p).not.toHaveProperty('price_per_audio_second')
  })
})

describe('keyFormSchema', () => {
  const valid = {
    name: 'ci',
    owner: '',
    all_models: false,
    models: ['big-model'],
    mcp_servers: [{ label: 'tools', allowed_tools: ['a'] }],
    quota: '1000',
    rpm: '',
    tpm: '20000',
    tpd: '',
    expires: '',
  }

  it('accepts a valid form', () => {
    expect(keyFormSchema.safeParse(valid).success).toBe(true)
  })

  it('rejects a blank name', () => {
    expect(keyFormSchema.safeParse({ ...valid, name: '' }).success).toBe(false)
  })

  it('accepts blank (unlimited) and truncates fractional limits; rejects negative', () => {
    expect(keyFormSchema.safeParse({ ...valid, quota: '', rpm: '' }).success).toBe(true)
    expect(keyFormSchema.safeParse({ ...valid, quota: '1.5' }).success).toBe(true) // truncates to 1
    expect(keyFormSchema.safeParse({ ...valid, rpm: '-2' }).success).toBe(false)
    expect(keyFormSchema.safeParse({ ...valid, tpm: '-1' }).success).toBe(false)
    expect(keyFormSchema.safeParse({ ...valid, tpd: 'abc' }).success).toBe(false)
    expect(keyFormSchema.safeParse({ ...valid, tpm: '0', tpd: '500000' }).success).toBe(true)
  })
})

describe('mcpFormSchema', () => {
  const valid = { label: 'tools', url: 'https://host/mcp', description: '', headers: '', enabled: true }

  it('accepts a valid form', () => {
    expect(mcpFormSchema.safeParse(valid).success).toBe(true)
  })

  it('rejects a blank label and a non-http(s) URL', () => {
    expect(mcpFormSchema.safeParse({ ...valid, label: ' ' }).success).toBe(false)
    expect(mcpFormSchema.safeParse({ ...valid, url: 'http://' }).success).toBe(false)
  })
})

describe('toLocalInput', () => {
  it('maps null to the empty string', () => {
    expect(toLocalInput(null)).toBe('')
  })

  it('produces a datetime-local value (minute precision, no timezone suffix)', () => {
    expect(toLocalInput('2026-01-02T03:04:05Z')).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  })
})
