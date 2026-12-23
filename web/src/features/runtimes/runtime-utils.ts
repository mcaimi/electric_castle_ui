import type { CachedModel, InstanceView, RuntimeEngine, RuntimeSummary } from '@/api/types'

/** The runtime's engine; backends before 1.1.0 don't report one and only run vLLM. */
export function runtimeEngine(r: Partial<Pick<RuntimeSummary, 'engine'>> | undefined): RuntimeEngine {
  return r?.engine ?? 'vllm'
}

/** `0.11.0`, or `0.11.0 · omni 0.11.0` for vllm-omni runtimes. */
export function runtimeVersionLabel(r: Pick<RuntimeSummary, 'version'> & Partial<Pick<RuntimeSummary, 'engine' | 'engine_version'>>): string {
  const base = r.version ?? '—'
  return runtimeEngine(r) === 'vllm-omni' && r.engine_version ? `${base} · omni ${r.engine_version}` : base
}

export const ENGINE_LABEL: Record<RuntimeEngine, string> = { vllm: 'vLLM', 'vllm-omni': 'vLLM-Omni' }

/** Engine of each runtime by name, for views that only have `spec.runtime_profile`. */
export function enginesByRuntime(runtimes: RuntimeSummary[] | undefined): Map<string, RuntimeEngine> {
  return new Map((runtimes ?? []).map((r) => [r.name, runtimeEngine(r)]))
}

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
