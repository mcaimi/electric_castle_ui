import { sinceFor } from './events-page'

describe('sinceFor', () => {
  it('subtracts the range from now', () => {
    const now = Date.parse('2026-11-24T12:00:00Z')
    expect(sinceFor('1h', now)).toBe('2026-11-24T11:00:00.000Z')
    expect(sinceFor('7d', now)).toBe('2026-11-17T12:00:00.000Z')
  })
})
