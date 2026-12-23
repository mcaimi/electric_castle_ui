import { z } from 'zod'
import { canon } from '@/lib/diff'
import type {
  GpuRequest,
  HealthOverride,
  InstanceSpec,
  InstanceSpecPatch,
  RestartOverride,
  RuntimeEngine,
} from '@/api/types'

// Mirrors electric_castle's own validation so most errors show before submit.
export const NAME_PATTERN = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const DTYPE_PATTERN = /^[a-z0-9_]+$/

export const MANAGER_OWNED_FLAGS = new Set([
  '--host',
  '--port',
  '--model',
  '--gpu-memory-utilization',
  '--tensor-parallel-size',
  '-tp',
  '--distributed-executor-backend',
  '--served-model-name',
  '--max-model-len',
  '--dtype',
])
// Owned by electric_castle on vllm-omni runtimes, in addition to the vLLM set.
export const OMNI_OWNED_FLAGS = new Set([
  '--omni',
  '--deploy-config',
  '--stage-overrides',
  '--strategy-config',
  '--worker-backend',
  '--ray-address',
  '--num-gpus',
  '--init-timeout',
  '--log-stats',
  '--stage-id',
  '--headless',
  '--omni-master-address',
  '-oma',
  '--omni-master-port',
  '-omp',
  '--omni-replica-address',
  '-ora',
  '--omni-dp-size-local',
  '--forced-aligner-device',
])
// Starts pipeline stages concurrently; vllm-omni requires GPUs dedicated to the instance.
export const PARALLEL_STAGE_INIT_FLAG = '--parallel-stage-init'
export const MAX_OMNI_STAGES = 16

const RESERVED_ENV_KEYS = new Set([
  'CUDA_VISIBLE_DEVICES',
  'CUDA_DEVICE_ORDER',
  'HIP_VISIBLE_DEVICES',
  'ROCR_VISIBLE_DEVICES',
])

const flagOf = (arg: string) => arg.split('=', 1)[0]

export function ownedFlagsIn(args: readonly string[], engine: RuntimeEngine = 'vllm'): string[] {
  const found = new Set<string>()
  for (const a of args) {
    const flag = flagOf(a)
    if (MANAGER_OWNED_FLAGS.has(flag) || (engine === 'vllm-omni' && OMNI_OWNED_FLAGS.has(flag))) found.add(flag)
  }
  return [...found].sort()
}

export function isReservedEnvKey(key: string): boolean {
  return RESERVED_ENV_KEYS.has(key) || key.startsWith('EC_')
}

export const HEALTH_FIELDS = [
  ['startup_timeout_s', 'Startup timeout (s)', 'float'],
  ['interval_s', 'Check interval (s)', 'float'],
  ['timeout_s', 'Check timeout (s)', 'float'],
  ['failure_threshold', 'Failure threshold', 'int'],
] as const

export const RESTART_FIELDS = [
  ['backoff_base_s', 'Backoff base (s)', 'float'],
  ['backoff_max_s', 'Backoff max (s)', 'float'],
  ['max_restarts', 'Max restarts per window', 'int0'],
  ['window_s', 'Window (s)', 'float'],
  ['stable_reset_s', 'Stable reset (s)', 'float'],
] as const

type HealthKey = (typeof HEALTH_FIELDS)[number][0]
type RestartKey = (typeof RESTART_FIELDS)[number][0]

/** Form state. Optional numbers are strings so "blank" (= server default) is representable. */
export interface SpecFormValues {
  name: string
  model: string
  served_model_name: string
  runtime_profile: string
  /** Engine of the selected runtime. Not submitted; kept in sync by the form for validation. */
  engine: RuntimeEngine
  /** vllm-omni pipeline stages; blank means the server default (1). */
  omni_stages: string
  max_model_len: string
  dtype: string
  gpu: {
    mode: 'fraction' | 'whole'
    count: number
    size_kind: 'fraction' | 'gib'
    memory_fraction: number
    memory_gib: string
    utilization: string
    pin: boolean
    pin_uuids: string[]
    vendor: '' | 'nvidia' | 'amd' | 'apple' | 'fake'
  }
  extra_args: string[]
  extra_env: { key: string; value: string }[]
  health: Record<HealthKey, string>
  restart: { policy: '' | 'always' | 'on-failure' | 'never' } & Record<RestartKey, string>
  start: boolean
}

export function defaultFormValues(profile = 'default'): SpecFormValues {
  return {
    name: '',
    model: '',
    served_model_name: '',
    runtime_profile: profile,
    engine: 'vllm',
    omni_stages: '',
    max_model_len: '',
    dtype: '',
    gpu: {
      mode: 'fraction',
      count: 1,
      size_kind: 'fraction',
      memory_fraction: 0.25,
      memory_gib: '',
      utilization: '',
      pin: false,
      pin_uuids: [],
      vendor: '',
    },
    extra_args: [],
    extra_env: [],
    health: { startup_timeout_s: '', interval_s: '', timeout_s: '', failure_threshold: '' },
    restart: {
      policy: '',
      backoff_base_s: '',
      backoff_max_s: '',
      max_restarts: '',
      window_s: '',
      stable_reset_s: '',
    },
    start: true,
  }
}

const blank = (s: string) => s.trim() === ''
const num = (s: string) => Number(s.trim())

function checkNumber(
  ctx: z.RefinementCtx,
  path: (string | number)[],
  raw: string,
  kind: 'float' | 'int' | 'int0',
  max?: number,
) {
  if (blank(raw)) return
  const n = num(raw)
  const bad =
    !Number.isFinite(n) ||
    (kind === 'float' && n <= 0) ||
    (kind === 'int' && (!Number.isInteger(n) || n < 1)) ||
    (kind === 'int0' && (!Number.isInteger(n) || n < 0)) ||
    (max !== undefined && n > max)
  if (bad) {
    const msg =
      kind === 'float'
        ? `Must be a number greater than 0${max !== undefined ? ` and at most ${max}` : ''}`
        : kind === 'int'
          ? 'Must be a whole number ≥ 1'
          : 'Must be a whole number ≥ 0'
    ctx.addIssue({ code: 'custom', path, message: msg })
  }
}

export const specFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .regex(NAME_PATTERN, 'Lowercase letters, digits and dashes; must start and end alphanumeric')
      .refine((v) => !UUID_PATTERN.test(v), 'Must not look like an instance id'),
    model: z.string().trim().min(1, 'Required').max(512),
    served_model_name: z.string().max(256),
    runtime_profile: z.string().min(1, 'Required'),
    engine: z.enum(['vllm', 'vllm-omni']),
    omni_stages: z.string(),
    max_model_len: z.string(),
    dtype: z.string().refine((v) => blank(v) || DTYPE_PATTERN.test(v.trim()), 'Lowercase, digits, _'),
    gpu: z.object({
      mode: z.enum(['fraction', 'whole']),
      count: z.number().int().min(1).max(16),
      size_kind: z.enum(['fraction', 'gib']),
      memory_fraction: z.number(),
      memory_gib: z.string(),
      utilization: z.string(),
      pin: z.boolean(),
      pin_uuids: z.array(z.string()),
      vendor: z.enum(['', 'nvidia', 'amd', 'apple', 'fake']),
    }),
    extra_args: z.array(z.string()),
    extra_env: z.array(z.object({ key: z.string(), value: z.string() })),
    health: z.record(z.string(), z.string()),
    restart: z.object({ policy: z.enum(['', 'always', 'on-failure', 'never']) }).catchall(z.string()),
    start: z.boolean(),
  })
  .superRefine((v, ctx) => {
    checkNumber(ctx, ['max_model_len'], v.max_model_len, 'int')
    const g = v.gpu
    if (g.mode === 'fraction') {
      if (g.size_kind === 'fraction' && !(g.memory_fraction > 0 && g.memory_fraction <= 1)) {
        ctx.addIssue({ code: 'custom', path: ['gpu', 'memory_fraction'], message: 'Between 0 and 1' })
      }
      if (g.size_kind === 'gib') {
        if (blank(g.memory_gib)) {
          ctx.addIssue({ code: 'custom', path: ['gpu', 'memory_gib'], message: 'Required' })
        } else checkNumber(ctx, ['gpu', 'memory_gib'], g.memory_gib, 'float')
      }
    } else {
      checkNumber(ctx, ['gpu', 'utilization'], g.utilization, 'float', 1)
    }
    if (g.pin && (g.pin_uuids.length !== g.count || new Set(g.pin_uuids).size !== g.count)) {
      ctx.addIssue({
        code: 'custom',
        path: ['gpu', 'pin_uuids'],
        message: `Pick exactly ${g.count} GPU${g.count > 1 ? 's' : ''}`,
      })
    }
    const owned = ownedFlagsIn(v.extra_args, v.engine)
    if (owned.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['extra_args'],
        message: `Set by electric_castle or by spec fields: ${owned.join(', ')}`,
      })
    }
    if (v.engine === 'vllm-omni') {
      if (!blank(v.omni_stages)) {
        const n = num(v.omni_stages)
        if (!Number.isInteger(n) || n < 1 || n > MAX_OMNI_STAGES) {
          ctx.addIssue({
            code: 'custom',
            path: ['omni_stages'],
            message: `Must be a whole number from 1 to ${MAX_OMNI_STAGES}`,
          })
        } else if (n > 1 && g.mode !== 'whole') {
          ctx.addIssue({ code: 'custom', path: ['omni_stages'], message: 'Multi-stage models need whole GPUs' })
        }
      }
      if (g.mode !== 'whole' && v.extra_args.some((a) => flagOf(a) === PARALLEL_STAGE_INIT_FLAG)) {
        ctx.addIssue({
          code: 'custom',
          path: ['extra_args'],
          message: `${PARALLEL_STAGE_INIT_FLAG} needs whole GPUs`,
        })
      }
    }
    const keys = new Set<string>()
    v.extra_env.forEach((e, i) => {
      const key = e.key.trim()
      if (!key) {
        ctx.addIssue({ code: 'custom', path: ['extra_env', i, 'key'], message: 'Required' })
      } else if (isReservedEnvKey(key)) {
        ctx.addIssue({ code: 'custom', path: ['extra_env', i, 'key'], message: 'Reserved by electric_castle' })
      } else if (keys.has(key)) {
        ctx.addIssue({ code: 'custom', path: ['extra_env', i, 'key'], message: 'Duplicate key' })
      }
      keys.add(key)
    })
    for (const [k, , kind] of HEALTH_FIELDS) checkNumber(ctx, ['health', k], v.health[k] ?? '', kind)
    for (const [k, , kind] of RESTART_FIELDS) checkNumber(ctx, ['restart', k], v.restart[k] ?? '', kind)
  })

const optStr = (s: string) => (blank(s) ? null : s.trim())
const optNum = (s: string) => (blank(s) ? null : num(s))

/** Pipeline stages as a number, or null when blank or not a vllm-omni runtime. */
export function omniStages(v: Pick<SpecFormValues, 'engine' | 'omni_stages'>): number | null {
  return v.engine === 'vllm-omni' ? optNum(v.omni_stages) : null
}

export function toGpuRequest(g: SpecFormValues['gpu']): GpuRequest {
  const req: GpuRequest = { mode: g.mode, count: g.count }
  if (g.mode === 'fraction') {
    if (g.size_kind === 'fraction') req.memory_fraction = g.memory_fraction
    else req.memory_gib = optNum(g.memory_gib)
  } else if (!blank(g.utilization)) {
    req.utilization = num(g.utilization)
  }
  if (g.pin && g.pin_uuids.length) req.pin_uuids = [...g.pin_uuids]
  if (g.vendor) req.vendor = g.vendor
  return req
}

function toHealth(h: SpecFormValues['health']): HealthOverride | null {
  const out: HealthOverride = {}
  for (const [k] of HEALTH_FIELDS) if (!blank(h[k])) out[k] = num(h[k])
  return Object.keys(out).length ? out : null
}

function toRestart(r: SpecFormValues['restart']): RestartOverride | null {
  const out: RestartOverride = {}
  if (r.policy) out.policy = r.policy
  for (const [k] of RESTART_FIELDS) if (!blank(r[k])) out[k] = num(r[k])
  return Object.keys(out).length ? out : null
}

export function toSpec(v: SpecFormValues): InstanceSpec {
  const stages = omniStages(v)
  return {
    name: v.name.trim(),
    model: v.model.trim(),
    served_model_name: optStr(v.served_model_name),
    runtime_profile: v.runtime_profile,
    gpu: toGpuRequest(v.gpu),
    max_model_len: optNum(v.max_model_len),
    dtype: optStr(v.dtype),
    extra_args: v.extra_args,
    extra_env: Object.fromEntries(v.extra_env.map((e) => [e.key.trim(), e.value])),
    health: toHealth(v.health),
    restart: toRestart(v.restart),
    // Only vllm-omni runtimes accept the block; switching to a vLLM runtime drops it.
    omni: stages != null ? { stages } : null,
  }
}

const str = (n: number | null | undefined) => (n == null ? '' : String(n))

export function fromSpec(spec: InstanceSpec): SpecFormValues {
  const d = defaultFormValues(spec.runtime_profile)
  const g = spec.gpu
  return {
    ...d,
    name: spec.name,
    model: spec.model,
    served_model_name: spec.served_model_name ?? '',
    // Refined from the runtime list once it loads; an `omni` block implies a vllm-omni runtime.
    engine: spec.omni ? 'vllm-omni' : 'vllm',
    omni_stages: str(spec.omni?.stages),
    max_model_len: str(spec.max_model_len),
    dtype: spec.dtype ?? '',
    gpu: {
      mode: g.mode,
      count: g.count,
      size_kind: g.memory_gib != null ? 'gib' : 'fraction',
      memory_fraction: g.memory_fraction ?? d.gpu.memory_fraction,
      memory_gib: str(g.memory_gib),
      utilization: str(g.utilization),
      pin: !!g.pin_uuids?.length,
      pin_uuids: g.pin_uuids ?? [],
      vendor: g.vendor ?? '',
    },
    extra_args: spec.extra_args ?? [],
    extra_env: Object.entries(spec.extra_env ?? {}).map(([key, value]) => ({ key, value })),
    health: Object.fromEntries(
      HEALTH_FIELDS.map(([k]) => [k, str(spec.health?.[k])]),
    ) as SpecFormValues['health'],
    restart: {
      policy: spec.restart?.policy ?? '',
      ...(Object.fromEntries(RESTART_FIELDS.map(([k]) => [k, str(spec.restart?.[k])])) as Record<
        RestartKey,
        string
      >),
    },
    start: true,
  }
}

const SPEC_KEYS = [
  'name',
  'model',
  'served_model_name',
  'runtime_profile',
  'gpu',
  'max_model_len',
  'dtype',
  'extra_args',
  'extra_env',
  'health',
  'restart',
  'omni',
] as const satisfies readonly (keyof InstanceSpec)[]

/** Only the fields that changed. A changed `gpu` is sent whole (the server replaces it). */
export function diffPatch(before: InstanceSpec, after: InstanceSpec): InstanceSpecPatch {
  const patch: Record<string, unknown> = {}
  for (const key of SPEC_KEYS) {
    const a = before[key] ?? null
    const b = after[key] ?? null
    const empty = (x: unknown) =>
      x == null ||
      (Array.isArray(x) && x.length === 0) ||
      (typeof x === 'object' && !Array.isArray(x) && Object.keys(x as object).length === 0)
    if (empty(a) && empty(b)) continue
    if (canon(a) !== canon(b)) patch[key] = b
  }
  return patch as InstanceSpecPatch
}
