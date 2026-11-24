import { useQuery } from '@tanstack/react-query'
import { fetchBackends } from './client'
import type { BackendStatus, Scope } from './types'

export const backendKeys = {
  all: ['backends'] as const,
}

export function useBackends() {
  return useQuery({
    queryKey: backendKeys.all,
    queryFn: fetchBackends,
    refetchInterval: 10_000,
  })
}

export function useBackend(backendId: string): BackendStatus | undefined {
  const { data } = useBackends()
  return data?.find((b) => b.id === backendId)
}

export function hasScope(backend: BackendStatus | undefined, scope: Scope): boolean {
  return backend?.scopes.includes(scope) ?? false
}
