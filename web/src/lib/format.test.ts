import { formatAudioSeconds, formatBytes, formatCurrency, formatDuration, formatRatio, secondsSince } from './format'

describe('formatAudioSeconds', () => {
  it.each([
    [null, '—'],
    [0, '0 s'],
    [0.4, '< 1 s'],
    [12.5, '13 s'],
    [95, '1m 35s'],
  ])('%s -> %s', (input, expected) => {
    expect(formatAudioSeconds(input)).toBe(expected)
  })
})

describe('formatBytes', () => {
  it.each([
    [null, '—'],
    [0, '0 B'],
    [512, '512 B'],
    [1536, '1.5 KiB'],
    [85_520_809_984, '79.6 GiB'],
  ])('%s -> %s', (input, expected) => {
    expect(formatBytes(input)).toBe(expected)
  })
})

describe('formatRatio', () => {
  it('formats fractions as percentages', () => {
    expect(formatRatio(0.251)).toBe('25%')
    expect(formatRatio(0.251, 1)).toBe('25.1%')
    expect(formatRatio(undefined)).toBe('—')
  })
})

describe('formatDuration', () => {
  it.each([
    [0.123, '123 ms'],
    [5.25, '5.3 s'],
    [42, '42 s'],
    [125, '2m 5s'],
    [3_725, '1h 2m'],
    [90_000, '1d 1h'],
    [-1, '—'],
  ])('%s -> %s', (input, expected) => {
    expect(formatDuration(input)).toBe(expected)
  })
})

describe('secondsSince', () => {
  it('computes elapsed seconds', () => {
    const now = Date.parse('2026-11-24T12:00:10Z')
    expect(secondsSince('2026-11-24T12:00:00Z', now)).toBe(10)
    expect(secondsSince('garbage', now)).toBeNull()
    expect(secondsSince(null, now)).toBeNull()
  })
})

describe('formatCurrency', () => {
  it.each([
    [null, '—'],
    [0, '$0.00'],
    [0.0042, '$0.0042'],
    [0.000123456, '$0.00012'],
    [0.5, '$0.50'],
    [1234.567, '$1,234.57'],
  ])('%s -> %s', (input, expected) => {
    expect(formatCurrency(input, 'en-US')).toBe(expected)
  })
})
