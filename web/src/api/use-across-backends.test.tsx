import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { POLL } from '@/lib/poll'
import { instancesQuery, queryKeys, useAcrossBackends } from './queries'
import type { BackendStatus } from './types'

const backend = (extra: Partial<BackendStatus>): BackendStatus => ({
  id: 'b',
  name: 'Backend',
  reachable: true,
  ready: true,
  version: null,
  scopes: ['read'],
  key_prefix: null,
  error: null,
  ...extra,
})

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  )
  return { qc, wrapper }
}

describe('useAcrossBackends', () => {
  it('queries only readable backends, results aligned with the readable list', async () => {
    const { wrapper } = setup()
    const backends = [
      backend({ id: 'ok', name: 'OK' }),
      backend({ id: 'down', name: 'Unreachable', reachable: false }),
      backend({ id: 'no-read', name: 'No read scope', scopes: ['write'] }),
    ]
    const fetched: string[] = []
    const { result } = renderHook(
      () =>
        useAcrossBackends(backends, (id) => ({
          queryKey: ['test', id],
          queryFn: async () => {
            fetched.push(id)
            return `data-${id}`
          },
        })),
      { wrapper },
    )

    await waitFor(() => expect(result.current.results[0]?.data).toBe('data-ok'))
    expect(result.current.readable.map((b) => b.id)).toEqual(['ok'])
    expect(result.current.results).toHaveLength(1)
    expect(fetched).toEqual(['ok'])
  })
})

describe('instancesQuery', () => {
  it('is the shared contract for the instances cache key: same key, 3s cadence', () => {
    const q = instancesQuery('b1')
    expect(q.queryKey).toEqual(queryKeys.instances('b1'))
    expect(q.refetchInterval).toBe(POLL.instanceList)
  })
})
