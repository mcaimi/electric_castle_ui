import type { InstanceView } from '@/api/types'
import { formatRatio } from '@/lib/format'

export function placementSummary(inst: InstanceView): string {
  const p = inst.placement
  if (!p || p.gpus.length === 0) return '—'
  const idx = p.gpus.map((g) => (g.index ?? '?').toString()).join(', ')
  const share = p.exclusive ? 'whole' : formatRatio(p.memory_fraction)
  return `GPU ${idx} · ${share}${p.tensor_parallel_size > 1 ? ` · TP${p.tensor_parallel_size}` : ''}`
}
