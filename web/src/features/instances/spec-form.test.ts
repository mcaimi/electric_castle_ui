import {
  defaultFormValues,
  diffPatch,
  fromSpec,
  ownedFlagsIn,
  specFormSchema,
  toSpec,
  type SpecFormValues,
} from './spec-form'
import type { InstanceSpec } from '@/api/types'

function values(over: Partial<SpecFormValues> = {}): SpecFormValues {
  return { ...defaultFormValues(), name: 'demo', model: 'Qwen/Qwen2.5-0.5B-Instruct', ...over }
}

function issues(v: SpecFormValues): string[] {
  const r = specFormSchema.safeParse(v)
  return r.success ? [] : r.error.issues.map((i) => i.path.join('.'))
}

describe('ownedFlagsIn', () => {
  it('detects owned flags, including --flag=value form', () => {
    expect(ownedFlagsIn(['--enable-prefix-caching', '--port=9', '-tp', '2'])).toEqual(['--port', '-tp'])
  })
})

describe('specFormSchema', () => {
  it('accepts a minimal fraction spec', () => {
    expect(issues(values())).toEqual([])
  })

  it.each(['Demo', '-demo', 'demo-', 'be348019-f430-41ca-9f43-ac3433e58ea0'])('rejects name %s', (name) => {
    expect(issues(values({ name }))).toContain('name')
  })

  it('requires GiB when sizing by GiB', () => {
    const v = values()
    v.gpu = { ...v.gpu, size_kind: 'gib', memory_gib: '' }
    expect(issues(v)).toContain('gpu.memory_gib')
  })

  it('requires exactly count pinned GPUs', () => {
    const v = values()
    v.gpu = { ...v.gpu, count: 2, pin: true, pin_uuids: ['GPU-0'] }
    expect(issues(v)).toContain('gpu.pin_uuids')
  })

  it('rejects owned flags and reserved env', () => {
    const v = values({
      extra_args: ['--port', '1'],
      extra_env: [{ key: 'CUDA_VISIBLE_DEVICES', value: '0' }],
    })
    expect(issues(v)).toEqual(expect.arrayContaining(['extra_args', 'extra_env.0.key']))
  })

  it('validates override numbers', () => {
    const v = values()
    v.health = { ...v.health, failure_threshold: '0' }
    v.restart = { ...v.restart, max_restarts: '0', window_s: '-1' }
    expect(issues(v)).toEqual(['health.failure_threshold', 'restart.window_s'])
  })

  it('caps whole-mode utilization at 1', () => {
    const v = values()
    v.gpu = { ...v.gpu, mode: 'whole', utilization: '1.5' }
    expect(issues(v)).toContain('gpu.utilization')
  })
})

describe('toSpec / fromSpec', () => {
  it('builds a spec with blanks omitted', () => {
    const spec = toSpec(values())
    expect(spec).toEqual({
      name: 'demo',
      model: 'Qwen/Qwen2.5-0.5B-Instruct',
      served_model_name: null,
      runtime_profile: 'default',
      gpu: { mode: 'fraction', count: 1, memory_fraction: 0.25 },
      max_model_len: null,
      dtype: null,
      extra_args: [],
      extra_env: {},
      health: null,
      restart: null,
      omni: null,
    })
  })

  it('round-trips a full spec', () => {
    const spec: InstanceSpec = {
      name: 'x',
      model: 'm',
      served_model_name: 'served',
      runtime_profile: 'default',
      gpu: { mode: 'whole', count: 2, utilization: 0.8, pin_uuids: ['a', 'b'], vendor: 'nvidia' },
      max_model_len: 4096,
      dtype: 'bfloat16',
      extra_args: ['--enable-prefix-caching'],
      extra_env: { HF_HOME: '/m' },
      health: { startup_timeout_s: 1800 },
      restart: { policy: 'always', max_restarts: 0 },
      omni: null,
    }
    expect(toSpec(fromSpec(spec))).toEqual(spec)
  })

  it('round-trips an omni spec', () => {
    const spec: InstanceSpec = {
      ...toSpec(values()),
      runtime_profile: 'omni',
      gpu: { mode: 'whole', count: 2 },
      omni: { stages: 3 },
    }
    const v = fromSpec(spec)
    expect(v.engine).toBe('vllm-omni')
    expect(v.omni_stages).toBe('3')
    expect(toSpec(v)).toEqual(spec)
  })

  it('emits omni only for vllm-omni runtimes with stages set', () => {
    expect(toSpec(values({ engine: 'vllm-omni', omni_stages: '' })).omni).toBeNull()
    expect(toSpec(values({ engine: 'vllm-omni', omni_stages: '1' })).omni).toEqual({ stages: 1 })
    expect(toSpec(values({ engine: 'vllm', omni_stages: '3' })).omni).toBeNull()
  })
})

describe('omni validation', () => {
  const omni = (over: Partial<SpecFormValues> = {}) => values({ engine: 'vllm-omni', ...over })
  const whole = { ...defaultFormValues().gpu, mode: 'whole' as const }

  it.each(['0', '17', '1.5', 'x'])('rejects %s stages', (omni_stages) => {
    expect(issues(omni({ omni_stages, gpu: whole }))).toContain('omni_stages')
  })

  it('needs whole GPUs for multi-stage models', () => {
    expect(issues(omni({ omni_stages: '3' }))).toContain('omni_stages')
    expect(issues(omni({ omni_stages: '3', gpu: whole }))).toEqual([])
    expect(issues(omni({ omni_stages: '1' }))).toEqual([])
  })

  it('rejects omni-owned flags on vllm-omni runtimes only', () => {
    const extra_args = ['--num-gpus=2', '-oma', 'h']
    expect(ownedFlagsIn(extra_args, 'vllm-omni')).toEqual(['--num-gpus', '-oma'])
    expect(ownedFlagsIn(extra_args)).toEqual([])
    expect(issues(omni({ extra_args }))).toContain('extra_args')
    expect(issues(values({ extra_args }))).toEqual([])
  })

  it('allows --parallel-stage-init in whole mode only', () => {
    const extra_args = ['--parallel-stage-init']
    expect(issues(omni({ extra_args }))).toContain('extra_args')
    expect(issues(omni({ extra_args, gpu: whole }))).toEqual([])
  })
})

describe('diffPatch', () => {
  const base = toSpec(values())

  it('is empty when nothing changed', () => {
    expect(diffPatch(base, toSpec(fromSpec(base)))).toEqual({})
  })

  it('sends only changed fields, and gpu whole', () => {
    const after = { ...base, max_model_len: 8192, gpu: { ...base.gpu, memory_fraction: 0.5 } }
    expect(diffPatch(base, after)).toEqual({
      max_model_len: 8192,
      gpu: { mode: 'fraction', count: 1, memory_fraction: 0.5 },
    })
  })

  it('sends null to clear a field', () => {
    const before = { ...base, served_model_name: 'abc' }
    expect(diffPatch(before, base)).toEqual({ served_model_name: null })
  })

  it('clears omni when moving to a vLLM runtime', () => {
    const before = { ...base, runtime_profile: 'omni', omni: { stages: 1 } }
    expect(diffPatch(before, base)).toEqual({ runtime_profile: 'default', omni: null })
  })

  it('leaves omni alone when unchanged', () => {
    const before = { ...base, runtime_profile: 'omni', omni: { stages: 3 } }
    expect(diffPatch(before, { ...before, max_model_len: 1 })).toEqual({ max_model_len: 1 })
  })
})
