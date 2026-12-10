import { describe, expect, it } from 'vitest'
import {
  endpointFormSchema,
  keyFormSchema,
  mcpFormSchema,
  modelFormSchema,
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
    context_window: '8192',
    input_price: '0.5',
    output_price: '',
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
