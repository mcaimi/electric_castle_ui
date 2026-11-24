/**
 * Stable categorical color per instance. The color follows the entity, never its rank:
 * slots are handed out by creation order across the whole backend, so filtering a view
 * never repaints the survivors. Past eight instances, the rest fold into "other".
 */
export const SERIES_SLOTS = 8

export interface ColoredEntity {
  id: string
  created_at: string
}

export function seriesColorMap(instances: readonly ColoredEntity[]): Map<string, string> {
  const ordered = [...instances].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  )
  const map = new Map<string, string>()
  ordered.forEach((inst, i) => {
    map.set(inst.id, i < SERIES_SLOTS ? `var(--series-${i + 1})` : 'var(--series-other)')
  })
  return map
}

export const OTHER_COLOR = 'var(--series-other)'
