import { useBackends } from '@/api/backends'
import { instancesQuery, useAcrossBackends } from '@/api/queries'
import { exposableInstances, type ExposableInstance } from './gateway-utils'

/**
 * Running instances with an endpoint on every reachable, readable backend. Uses the same
 * query keys and cadence as the Inference pages, so the cache is shared.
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
  const { results, readable } = useAcrossBackends(backends ?? [], instancesQuery)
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
