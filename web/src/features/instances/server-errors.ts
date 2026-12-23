import { ApiError } from '@/api/client'

export interface FieldError {
  path: string
  message: string
}

/**
 * Map an electric_castle error to form fields where possible. Returns the field errors and a
 * message for anything that doesn't belong to a field.
 */
export function mapServerError(error: unknown): { fields: FieldError[]; general: string | null } {
  if (!(error instanceof ApiError)) {
    return { fields: [], general: error instanceof Error ? error.message : String(error) }
  }
  if (error.code === 'name_taken') {
    return { fields: [{ path: 'name', message: 'An instance with this name already exists' }], general: null }
  }
  if (error.code === 'unknown_profile') {
    return { fields: [{ path: 'runtime_profile', message: error.message }], general: null }
  }
  if (error.code === 'unsupported_by_engine') {
    return mapEngineProblems(error)
  }
  if (error.code === 'validation_error') {
    const raw = (error.details.errors ?? []) as { loc?: unknown[]; msg?: string }[]
    const fields: FieldError[] = []
    const rest: string[] = []
    for (const e of raw) {
      const loc = (e.loc ?? []).filter((p) => p !== 'body').map(String)
      const msg = (e.msg ?? 'invalid').replace(/^Value error, /, '')
      if (loc.length) fields.push({ path: formPath(loc), message: msg })
      else rest.push(msg)
    }
    return { fields, general: rest.length ? rest.join('; ') : fields.length ? null : error.message }
  }
  return { fields: [], general: error.message }
}

/** Server spec paths → form paths (gpu.memory_gib etc. match; dict/list members collapse). */
function formPath(loc: string[]): string {
  if (loc[0] === 'extra_env') return 'extra_env'
  if (loc[0] === 'extra_args') return 'extra_args'
  if (loc[0] === 'gpu' && loc.length === 1) return 'gpu.count'
  return loc.join('.')
}

// `unsupported_by_engine` problems by message prefix. Unmatched problems go to the general message.
const ENGINE_PROBLEM_FIELDS: [prefix: string, path: string][] = [
  ['flags set by electric_castle', 'extra_args'],
  ['--parallel-stage-init', 'extra_args'],
  ['omni options need', 'runtime_profile'],
  ['multi-stage', 'omni_stages'],
]

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function mapEngineProblems(error: ApiError): { fields: FieldError[]; general: string | null } {
  const problems = Array.isArray(error.details.problems)
    ? error.details.problems.filter((p): p is string => typeof p === 'string')
    : []
  if (!problems.length) return { fields: [], general: error.message }
  const byPath = new Map<string, string[]>()
  const rest: string[] = []
  for (const problem of problems) {
    const path = ENGINE_PROBLEM_FIELDS.find(([prefix]) => problem.startsWith(prefix))?.[1]
    if (path) byPath.set(path, [...(byPath.get(path) ?? []), sentence(problem)])
    else rest.push(problem)
  }
  return {
    // One message per field: setError keeps only the last one per path.
    fields: [...byPath].map(([path, msgs]) => ({ path, message: msgs.join('; ') })),
    general: rest.length ? rest.join('; ') : null,
  }
}
