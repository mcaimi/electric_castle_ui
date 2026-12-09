import { useQueries } from '@tanstack/react-query'
import { useBackends } from '@/api/backends'
import { backendClient, unwrap } from '@/api/client'
import { queryKeys } from '@/api/queries'
import { POLL } from '@/lib/poll'
import { exposableInstances, type ExposableInstance } from './gateway-utils'

/**
 * Running instances with an endpoint on every reachable, readable backend. Uses the same
 * query keys as the Inference pages, so the cache is shared.
 */
export function useExposableInstances(): {
  /** Running, so they can be exposed now. */
  instances: ExposableInstance[]
  /** Any status, for matching existing gateway endpoints to instances. */
  withEndpoint: ExposableInstance[]
  isPending: boolean
  failedBackends: string[]
} {
  const { data: backends, isPending: backendsPending } = useBackends()
  const readable = (backends ?? []).filter((b) => b.reachable && b.scopes.includes('read'))
  const results = useQueries({
    queries: readable.map((b) => ({
      queryKey: queryKeys.instances(b.id),
      queryFn: () => unwrap(backendClient(b.id).GET('/api/v1/instances')).then((r) => r.items),
      refetchInterval: POLL.fleet,
    })),
  })
  const entries = readable.map((backend, i) => ({ backend, instances: results[i]?.data }))
  return {
    instances: exposableInstances(entries),
    withEndpoint: exposableInstances(entries, { runningOnly: false }),
    isPending: backendsPending || results.some((r) => r.isPending),
    failedBackends: [
      ...(backends ?? []).filter((b) => !b.reachable).map((b) => b.name),
      ...readable.filter((_, i) => results[i]?.isError).map((b) => b.name),
    ],
  }
}
