import { useMemo } from 'react'
import { useBackendFeatures } from '@/api/backends'
import { useRuntimes } from '@/api/queries'
import type { RuntimeEngine } from '@/api/types'
import { enginesByRuntime } from './runtime-utils'

/**
 * Engine per runtime name, for views that only have an instance's `spec.runtime_profile`.
 * Empty on backends before 1.1.0, where every runtime is vLLM and engines aren't shown.
 */
export function useRuntimeEngines(backend: string): Map<string, RuntimeEngine> {
  const { omni } = useBackendFeatures(backend)
  // Older backends have no engines to show, so their runtimes aren't fetched.
  const { data } = useRuntimes(backend, omni)
  return useMemo(() => (omni ? enginesByRuntime(data) : new Map()), [omni, data])
}
