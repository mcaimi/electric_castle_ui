import { versionAtLeast } from './version'

describe('versionAtLeast', () => {
  it.each(['1.1.0', '1.1.3', '1.2.0', '2.0.0', 'v1.1.0', '1.1.0-rc1', '1.1'])('%s >= 1.1.0', (v) => {
    expect(versionAtLeast(v, '1.1.0')).toBe(true)
  })
  it.each(['1.0.9', '1.0.0', '0.9.99', 'garbage', ''])('%s < 1.1.0', (v) => {
    expect(versionAtLeast(v, '1.1.0')).toBe(false)
  })
  it('treats unknown versions as too old', () => {
    expect(versionAtLeast(null, '0.2.0')).toBe(false)
    expect(versionAtLeast(undefined, '0.2.0')).toBe(false)
  })
})
