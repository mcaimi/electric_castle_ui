import { describe, expect, it } from 'vitest'
import { POLL } from './poll'

describe('POLL', () => {
  it('tiers are ordered from fastest to slowest', () => {
    const values = Object.values(POLL)
    for (let i = 1; i < values.length; i++) {
      expect(values[i]).toBeGreaterThan(values[i - 1])
    }
  })
})
