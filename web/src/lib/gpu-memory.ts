import type { Segment } from '@/components/viz/segmented-bar'
import type { GpuView } from '@/api/types'
import { formatBytes } from './format'
import { OTHER_COLOR } from './instance-colors'

/**
 * Split a GPU's memory into reserved-per-instance, foreign (unmanaged processes) and free.
 * Reservations are fractions of total memory; foreign memory is measured. When they add up
 * past the total, foreign is clipped to what's left so the bar never overflows.
 */
export function gpuMemorySegments(gpu: GpuView, colors: Map<string, string>): Segment[] {
  const total = gpu.memory_total_bytes
  const segments: Segment[] = gpu.reservations.map((r) => {
    const color = colors.get(r.instance_id) ?? OTHER_COLOR
    const bytes = r.memory_fraction * total
    return {
      key: r.instance_id,
      label: r.instance_name,
      value: bytes,
      color,
      display: `${formatBytes(bytes)}${r.exclusive ? ' · exclusive' : ''}`,
      darkText: color === 'var(--series-4)',
    }
  })
  const reserved = segments.reduce((a, s) => a + s.value, 0)
  const foreign = Math.min(gpu.foreign_memory_bytes ?? 0, Math.max(0, total - reserved))
  if (foreign > 0) {
    segments.push({
      key: '__foreign',
      label: 'Unmanaged processes',
      value: foreign,
      className: 'viz-foreign-fill',
      display: formatBytes(foreign),
    })
  }
  return segments
}
