import { SegmentedBar, SegmentLegend, type Segment } from '@/components/viz/segmented-bar'
import { gpuMemorySegments } from '@/lib/gpu-memory'
import type { GpuView } from '@/api/types'

export function GpuMemoryBar({
  gpu,
  colors,
  variant = 'thin',
  legend = false,
}: {
  gpu: GpuView
  colors: Map<string, string>
  variant?: 'thin' | 'tall'
  legend?: boolean
}) {
  const segments = gpuMemorySegments(gpu, colors)
  return (
    <div className="space-y-2">
      <SegmentedBar
        segments={segments}
        total={gpu.memory_total_bytes}
        variant={variant}
        label={`GPU ${gpu.index} memory`}
      />
      {legend && segments.length > 0 && <SegmentLegend segments={segments} />}
    </div>
  )
}

/** One legend for a list of GPU bars: every instance holding a reservation, then foreign and free. */
export function gpuListLegend(gpus: GpuView[], colors: Map<string, string>): Segment[] {
  const seen = new Map<string, Segment>()
  for (const g of gpus) {
    for (const r of g.reservations) {
      if (!seen.has(r.instance_id)) {
        seen.set(r.instance_id, {
          key: r.instance_id,
          label: r.instance_name,
          value: 1,
          color: colors.get(r.instance_id) ?? 'var(--series-other)',
        })
      }
    }
  }
  const ordered = [...seen.values()].sort((a, b) => a.label.localeCompare(b.label))
  if (gpus.some((g) => (g.foreign_memory_bytes ?? 0) > 0)) {
    ordered.push({ key: '__foreign', label: 'Unmanaged processes', value: 1, className: 'viz-foreign-fill' })
  }
  ordered.push({ key: '__free', label: 'Free', value: 1, color: 'var(--viz-track)' })
  return ordered
}
