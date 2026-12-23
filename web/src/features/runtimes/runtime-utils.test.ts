import type { CachedModel, InstanceView } from '@/api/types'
import type { RuntimeSummary } from '@/api/types'
import {
  enginesByRuntime,
  filterSortModels,
  instancesByRuntime,
  isSelectable,
  runtimeEngine,
  runtimeState,
  totalSize,
} from './runtime-utils'

describe('runtimeEngine', () => {
  it('defaults to vllm when the backend does not report an engine', () => {
    expect(runtimeEngine({})).toBe('vllm')
    expect(runtimeEngine(undefined)).toBe('vllm')
    expect(runtimeEngine({ engine: 'vllm-omni' })).toBe('vllm-omni')
  })
  it('maps runtime names to engines', () => {
    const rts = [{ name: 'a', engine: 'vllm-omni' }, { name: 'b' }] as RuntimeSummary[]
    const m = enginesByRuntime(rts)
    expect(m.get('a')).toBe('vllm-omni')
    expect(m.get('b')).toBe('vllm')
  })
})

const model = (repo_id: string, size_bytes: number, last_modified: string): CachedModel => ({
  repo_id,
  size_bytes,
  last_modified,
  revisions: [],
})

describe('runtimeState', () => {
  it('is probing until checked, even with an error', () => {
    expect(runtimeState({ checked: false, error: null })).toBe('probing')
    expect(runtimeState({ checked: false, error: 'x' })).toBe('probing')
  })
  it('is broken with an error and ok otherwise', () => {
    expect(runtimeState({ checked: true, error: 'not found' })).toBe('broken')
    expect(runtimeState({ checked: true, error: null })).toBe('ok')
  })
  it('only ok runtimes are selectable', () => {
    expect(isSelectable({ checked: true, error: null })).toBe(true)
    expect(isSelectable({ checked: false, error: null })).toBe(false)
    expect(isSelectable({ checked: true, error: 'x' })).toBe(false)
  })
})

describe('filterSortModels', () => {
  const models = [
    model('Qwen/Qwen2.5-0.5B', 1_000, '2026-01-02T00:00:00Z'),
    model('meta-llama/Llama-3-8B', 16_000, '2026-01-01T00:00:00Z'),
    model('Qwen/Qwen2.5-7B', 15_000, '2026-01-03T00:00:00Z'),
  ]
  it('sorts by size descending', () => {
    expect(filterSortModels(models, '', 'size', true).map((m) => m.size_bytes)).toEqual([16_000, 15_000, 1_000])
  })
  it('sorts by modified ascending', () => {
    expect(filterSortModels(models, '', 'modified', false).map((m) => m.repo_id)).toEqual([
      'meta-llama/Llama-3-8B',
      'Qwen/Qwen2.5-0.5B',
      'Qwen/Qwen2.5-7B',
    ])
  })
  it('filters case-insensitively without mutating input', () => {
    const out = filterSortModels(models, 'qwen', 'name', false)
    expect(out.map((m) => m.repo_id)).toEqual(['Qwen/Qwen2.5-0.5B', 'Qwen/Qwen2.5-7B'])
    expect(models[0].repo_id).toBe('Qwen/Qwen2.5-0.5B')
    expect(models[1].repo_id).toBe('meta-llama/Llama-3-8B')
  })
  it('totals sizes', () => {
    expect(totalSize(models)).toBe(32_000)
    expect(totalSize([])).toBe(0)
  })
})

describe('instancesByRuntime', () => {
  it('groups by spec.runtime_profile', () => {
    const inst = (name: string, runtime_profile: string) =>
      ({ name, spec: { runtime_profile } }) as unknown as InstanceView
    const m = instancesByRuntime([inst('a', 'default'), inst('b', 'nightly'), inst('c', 'default')])
    expect(m.get('default')?.map((i) => i.name)).toEqual(['a', 'c'])
    expect(m.get('nightly')?.length).toBe(1)
    expect(m.get('none')).toBeUndefined()
  })
})
