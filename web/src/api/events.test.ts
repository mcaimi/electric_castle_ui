import { pullForward } from './events'
import type { EventView } from './types'

const ev = (id: number): EventView => ({
  id,
  ts: '',
  instance_id: null,
  type: 'instance.status',
  from_status: null,
  to_status: null,
  message: null,
  data: null,
})

/** A fake oldest-first endpoint over ids 1..total. */
function endpoint(total: number) {
  const calls: (number | undefined)[] = []
  const fetchPage = async (afterId: number | undefined, limit: number) => {
    calls.push(afterId)
    const start = afterId ?? 0
    const items = Array.from({ length: Math.max(0, Math.min(limit, total - start)) }, (_, i) => ev(start + i + 1))
    return { items }
  }
  return { fetchPage, calls }
}

describe('pullForward', () => {
  it('pages until a short page and keeps the newest', async () => {
    const { fetchPage, calls } = endpoint(25)
    const r = await pullForward([], fetchPage, { page: 10, keep: 15 })
    expect(calls).toEqual([undefined, 10, 20])
    expect(r.events.map((e) => e.id)).toEqual(Array.from({ length: 15 }, (_, i) => i + 11))
    expect(r.catchingUp).toBe(false)
  })

  it('continues from the last seen id', async () => {
    const { fetchPage, calls } = endpoint(12)
    const r = await pullForward([ev(9), ev(10)], fetchPage, { page: 10 })
    expect(calls).toEqual([10])
    expect(r.events.map((e) => e.id)).toEqual([9, 10, 11, 12])
  })

  it('stops at the page budget and reports catching up', async () => {
    const { fetchPage, calls } = endpoint(1_000)
    const r = await pullForward([], fetchPage, { page: 10, maxPages: 3 })
    expect(calls).toHaveLength(3)
    expect(r.catchingUp).toBe(true)
    expect(r.events.at(-1)?.id).toBe(30)
  })
})
