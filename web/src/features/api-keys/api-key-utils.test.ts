import { isOwnKey, sortKeys, topScope } from './api-key-utils'
import type { ApiKeyView } from '@/api/types'

const key = (id: string, created_at: string, revoked_at: string | null = null): ApiKeyView => ({
  id,
  name: id,
  prefix: id,
  scopes: ['read'],
  created_at,
  last_used_at: null,
  revoked_at,
})

describe('api key helpers', () => {
  it('finds the top scope', () => {
    expect(topScope(['read', 'admin'])).toBe('admin')
    expect(topScope(['write'])).toBe('write')
    expect(topScope([])).toBeNull()
  })

  it('recognises the console key by prefix', () => {
    expect(isOwnKey({ prefix: '5a4db0c5' }, '5a4db0c5')).toBe(true)
    expect(isOwnKey({ prefix: '5a4db0c5' }, null)).toBe(false)
  })

  it('sorts active newest-first, revoked last', () => {
    const sorted = sortKeys([key('a', '2026-01-01'), key('b', '2026-02-01', '2026-03-01'), key('c', '2026-03-01')])
    expect(sorted.map((k) => k.id)).toEqual(['c', 'a', 'b'])
  })
})
