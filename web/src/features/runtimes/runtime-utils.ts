import type { CachedModel, InstanceView, RuntimeSummary } from '@/api/types'

export type RuntimeState = 'probing' | 'broken' | 'ok'

export function runtimeState(r: Pick<RuntimeSummary, 'checked' | 'error'>): RuntimeState {
  if (!r.checked) return 'probing'
  return r.error ? 'broken' : 'ok'
}

/** A runtime that can be chosen for a new instance. */
export function isSelectable(r: Pick<RuntimeSummary, 'checked' | 'error'>): boolean {
  return runtimeState(r) === 'ok'
}

export function instancesByRuntime(instances: InstanceView[] | undefined): Map<string, InstanceView[]> {
  const out = new Map<string, InstanceView[]>()
  for (const inst of instances ?? []) {
    const name = inst.spec.runtime_profile
    const list = out.get(name)
    if (list) list.push(inst)
    else out.set(name, [inst])
  }
  return out
}

export type ModelSort = 'name' | 'size' | 'modified'

export function filterSortModels(
  models: CachedModel[],
  query: string,
  sort: ModelSort,
  desc: boolean,
): CachedModel[] {
  const q = query.trim().toLowerCase()
  const filtered = q ? models.filter((m) => m.repo_id.toLowerCase().includes(q)) : models.slice()
  const cmp: Record<ModelSort, (a: CachedModel, b: CachedModel) => number> = {
    name: (a, b) => a.repo_id.localeCompare(b.repo_id),
    size: (a, b) => a.size_bytes - b.size_bytes,
    modified: (a, b) => Date.parse(a.last_modified) - Date.parse(b.last_modified),
  }
  filtered.sort((a, b) => (desc ? -cmp[sort](a, b) : cmp[sort](a, b)) || a.repo_id.localeCompare(b.repo_id))
  return filtered
}

export function totalSize(models: CachedModel[]): number {
  return models.reduce((sum, m) => sum + m.size_bytes, 0)
}

export const MASK = '••••••••'
