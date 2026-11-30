import { gpuMemorySegments } from './gpu-memory'
import type { GpuView } from '@/api/types'

const GiB = 1024 ** 3

function gpu(over: Partial<GpuView>): GpuView {
  return {
    uuid: 'GPU-0',
    node_id: 'n',
    index: 0,
    vendor: 'fake',
    name: 'Fake',
    pci_bus_id: '0',
    memory_total_bytes: 80 * GiB,
    mig_enabled: false,
    kind: 'gpu',
    parent_uuid: null,
    mig_profile: null,
    present: true,
    first_seen: '',
    last_seen: '',
    reserved_fraction: 0,
    foreign_memory_bytes: null,
    reservations: [],
    telemetry: null,
    processes: [],
    ...over,
  }
}

describe('gpuMemorySegments', () => {
  it('maps reservations to colored segments', () => {
    const segs = gpuMemorySegments(
      gpu({
        reservations: [
          { instance_id: 'a', instance_name: 'alpha', memory_fraction: 0.25, exclusive: false },
        ],
      }),
      new Map([['a', 'var(--series-1)']]),
    )
    expect(segs).toHaveLength(1)
    expect(segs[0]).toMatchObject({ label: 'alpha', value: 20 * GiB, color: 'var(--series-1)' })
  })

  it('clips foreign memory to what is left', () => {
    const segs = gpuMemorySegments(
      gpu({
        reservations: [
          { instance_id: 'a', instance_name: 'alpha', memory_fraction: 0.9, exclusive: false },
        ],
        foreign_memory_bytes: 20 * GiB,
      }),
      new Map(),
    )
    expect(segs[1].key).toBe('__foreign')
    expect(segs[1].value).toBeCloseTo(8 * GiB)
    expect(segs[0].color).toBe('var(--series-other)')
  })
})
