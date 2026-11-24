import { seriesColorMap } from './instance-colors'

const inst = (id: string, created_at: string) => ({ id, created_at })

describe('seriesColorMap', () => {
  it('assigns slots by creation order, independent of input order', () => {
    const a = seriesColorMap([inst('b', '2026-01-02'), inst('a', '2026-01-01')])
    expect(a.get('a')).toBe('var(--series-1)')
    expect(a.get('b')).toBe('var(--series-2)')
  })

  it('folds past eight into other', () => {
    const many = Array.from({ length: 10 }, (_, i) => inst(`i${i}`, `2026-01-${10 + i}`))
    const map = seriesColorMap(many)
    expect(map.get('i7')).toBe('var(--series-8)')
    expect(map.get('i8')).toBe('var(--series-other)')
  })
})
