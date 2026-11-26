import { aggregateSummaries } from './fleet-totals'
import type { MetricsSummary } from '@/api/types'

const GiB = 1024 ** 3

function summary(over: Partial<MetricsSummary['totals']>, gpus: MetricsSummary['gpus']): MetricsSummary {
  return {
    node_id: 'n',
    sampled_at: null,
    instances: [],
    gpus,
    totals: {
      instances_by_status: {},
      gpu_memory_total_bytes: 0,
      gpu_memory_used_bytes: 0,
      requests_running: 0,
      requests_waiting: 0,
      prompt_tokens_per_s: 0,
      generation_tokens_per_s: 0,
      ...over,
    },
  }
}

function gpu(total: number, reserved: number, util: number | null, power: number | null) {
  return {
    uuid: crypto.randomUUID(),
    index: 0,
    name: 'g',
    memory_total_bytes: total,
    memory_used_bytes: null,
    memory_reserved_ratio: reserved,
    foreign_memory_bytes: null,
    utilization_ratio: util,
    power_watts: power,
    temperature_celsius: null,
  }
}

describe('aggregateSummaries', () => {
  it('returns zeros and nulls for no summaries', () => {
    const t = aggregateSummaries([])
    expect(t.gpus).toBe(0)
    expect(t.utilization).toBeNull()
    expect(t.powerWatts).toBeNull()
  })

  it('sums totals and GPUs across backends', () => {
    const t = aggregateSummaries([
      summary(
        { instances_by_status: { running: 2, failed: 1 }, gpu_memory_total_bytes: 80 * GiB, gpu_memory_used_bytes: 40 * GiB, requests_running: 3, generation_tokens_per_s: 10 },
        [gpu(80 * GiB, 0.5, 0.2, 100)],
      ),
      summary(
        { instances_by_status: { running: 1 }, gpu_memory_total_bytes: 48 * GiB, gpu_memory_used_bytes: 8 * GiB, requests_waiting: 2, generation_tokens_per_s: 5 },
        [gpu(24 * GiB, 1, 0.6, null), gpu(24 * GiB, 0, null, 50)],
      ),
    ])
    expect(t.reporting).toBe(2)
    expect(t.gpus).toBe(3)
    expect(t.memoryTotal).toBe(128 * GiB)
    expect(t.memoryUsed).toBe(48 * GiB)
    expect(t.memoryReserved).toBe(64 * GiB)
    expect(t.utilization).toBeCloseTo(0.4)
    expect(t.powerWatts).toBe(150)
    expect(t.instancesByStatus).toEqual({ running: 3, failed: 1 })
    expect(t.instances).toBe(4)
    expect(t.requestsRunning).toBe(3)
    expect(t.requestsWaiting).toBe(2)
    expect(t.generationTokensPerS).toBe(15)
  })
})
