import { useQuery } from '@tanstack/react-query'
import { fetchBackends } from './client'
import type { BackendStatus, Scope } from './types'
import { POLL } from '@/lib/poll'
import { versionAtLeast } from '@/lib/version'

export const backendKeys = {
  all: ['backends'] as const,
}

export function useBackends() {
  return useQuery({
    queryKey: backendKeys.all,
    queryFn: fetchBackends,
    refetchInterval: POLL.fleet,
  })
}

export function useBackend(backendId: string): BackendStatus | undefined {
  const { data } = useBackends()
  return data?.find((b) => b.id === backendId)
}

export function hasScope(backend: BackendStatus | undefined, scope: Scope): boolean {
  return backend?.scopes.includes(scope) ?? false
}

/** Backend features that depend on the electric_castle API version. */
export interface BackendFeatures {
  /** vllm-omni runtimes and the `omni` spec block (1.1.0). */
  omni: boolean
}

export function backendFeatures(backend: BackendStatus | undefined): BackendFeatures {
  return { omni: versionAtLeast(backend?.version, '1.1.0') }
}

export function useBackendFeatures(backendId: string): BackendFeatures {
  return backendFeatures(useBackend(backendId))
}
