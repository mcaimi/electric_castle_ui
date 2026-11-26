import type { MetricsSummary } from '@/api/types'

export interface FleetTotals {
  /** Backends whose summary contributed to the totals. */
  reporting: number
  gpus: number
  memoryTotal: number
  memoryUsed: number
  /** Memory promised to instances (reservation ratio × GPU total). */
  memoryReserved: number
  /** Mean utilization over GPUs that report it; null if none do. */
  utilization: number | null
  powerWatts: number | null
  instancesByStatus: Record<string, number>
  instances: number
  requestsRunning: number
  requestsWaiting: number
  promptTokensPerS: number
  generationTokensPerS: number
}

export function aggregateSummaries(summaries: MetricsSummary[]): FleetTotals {
  const out: FleetTotals = {
    reporting: summaries.length,
    gpus: 0,
    memoryTotal: 0,
    memoryUsed: 0,
    memoryReserved: 0,
    utilization: null,
    powerWatts: null,
    instancesByStatus: {},
    instances: 0,
    requestsRunning: 0,
    requestsWaiting: 0,
    promptTokensPerS: 0,
    generationTokensPerS: 0,
  }
  let utilSum = 0
  let utilCount = 0
  for (const s of summaries) {
    const t = s.totals
    out.memoryTotal += t.gpu_memory_total_bytes
    out.memoryUsed += t.gpu_memory_used_bytes
    out.requestsRunning += t.requests_running
    out.requestsWaiting += t.requests_waiting
    out.promptTokensPerS += t.prompt_tokens_per_s
    out.generationTokensPerS += t.generation_tokens_per_s
    for (const [status, n] of Object.entries(t.instances_by_status)) {
      out.instancesByStatus[status] = (out.instancesByStatus[status] ?? 0) + n
      out.instances += n
    }
    for (const g of s.gpus) {
      out.gpus++
      out.memoryReserved += g.memory_reserved_ratio * g.memory_total_bytes
      if (g.utilization_ratio != null) {
        utilSum += g.utilization_ratio
        utilCount++
      }
      if (g.power_watts != null) out.powerWatts = (out.powerWatts ?? 0) + g.power_watts
    }
  }
  out.utilization = utilCount > 0 ? utilSum / utilCount : null
  return out
}
