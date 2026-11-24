import { severityFor } from './meter'

describe('severityFor', () => {
  const t = { warning: 0.8, critical: 0.95 }
  it.each([
    [0.5, 'normal'],
    [0.8, 'warning'],
    [0.96, 'critical'],
  ])('%s -> %s', (ratio, expected) => {
    expect(severityFor(ratio, t)).toBe(expected)
  })
  it('ignores thresholds when disabled', () => {
    expect(severityFor(0.99, null)).toBe('normal')
  })
})
