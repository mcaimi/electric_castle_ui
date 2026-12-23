import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeDetail, RuntimeSummary } from './types'
import { queryKeys, useRescanRuntime, useRescanRuntimes } from './queries'

const post = vi.fn()

vi.mock('./client', async (orig) => ({
  ...(await orig<typeof import('./client')>()),
  backendClient: () => ({ POST: post }),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }))

const ok = (data: unknown) => Promise.resolve({ data, response: new Response(null, { status: 200 }) })

const summary = (name: string, extra: Partial<RuntimeSummary> = {}): RuntimeSummary => ({
  name,
  engine: 'vllm',
  engine_version: null,
  vllm_executable: `/opt/${name}/bin/vllm`,
  checked: true,
  version: '0.1.0',
  error: null,
  ...extra,
})

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  )
  return { qc, wrapper }
}

beforeEach(() => {
  post.mockReset()
  vi.mocked(toast.success).mockReset()
  vi.mocked(toast.warning).mockReset()
  vi.mocked(toast.error).mockReset()
})

describe('useRescanRuntimes', () => {
  it('stores fresh results in the list and cached details', async () => {
    const { qc, wrapper } = setup()
    qc.setQueryData(queryKeys.runtimes('b'), [summary('a'), summary('b')])
    qc.setQueryData<RuntimeDetail>(queryKeys.runtime('b', 'a'), {
      ...summary('a'),
      hf_cache_dir: '/hf',
      hf_cache_source: 'default',
    })
    post.mockReturnValue(ok({ items: [summary('a', { version: '0.2.0' }), summary('b', { error: 'boom' })] }))

    const { result } = renderHook(() => useRescanRuntimes('b'), { wrapper })
    act(() => result.current.mutate())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(post).toHaveBeenCalledWith('/api/v1/runtimes/rescan')
    const list = qc.getQueryData<RuntimeSummary[]>(queryKeys.runtimes('b'))
    expect(list?.map((r) => [r.version, r.error])).toEqual([
      ['0.2.0', null],
      ['0.1.0', 'boom'],
    ])
    const detail = qc.getQueryData<RuntimeDetail>(queryKeys.runtime('b', 'a'))
    expect([detail?.version, detail?.hf_cache_dir]).toEqual(['0.2.0', '/hf'])
    expect(toast.warning).toHaveBeenCalledWith('Re-probed 2 runtimes, 1 broken', { description: 'b' })
  })
})

describe('useRescanRuntime', () => {
  it('probes one runtime and reports a broken result', async () => {
    const { qc, wrapper } = setup()
    qc.setQueryData(queryKeys.runtimes('b'), [summary('a'), summary('b')])
    post.mockReturnValue(ok(summary('a', { version: null, error: 'vllm not found' })))

    const { result } = renderHook(() => useRescanRuntime('b', 'a'), { wrapper })
    act(() => result.current.mutate())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(post).toHaveBeenCalledWith('/api/v1/runtimes/{name}/rescan', { params: { path: { name: 'a' } } })
    const list = qc.getQueryData<RuntimeSummary[]>(queryKeys.runtimes('b'))
    expect(list?.map((r) => r.error)).toEqual(['vllm not found', null])
    expect(toast.warning).toHaveBeenCalledWith('Re-probed a: broken', { description: 'vllm not found' })
  })

  it('reports request failures', async () => {
    const { wrapper } = setup()
    post.mockReturnValue(
      Promise.resolve({
        error: { error: { code: 'not_found', message: 'no runtime' } },
        response: new Response(null, { status: 404 }),
      }),
    )

    const { result } = renderHook(() => useRescanRuntime('b', 'x'), { wrapper })
    act(() => result.current.mutate())
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(toast.error).toHaveBeenCalledWith('Re-probe x failed', { description: 'no runtime' })
  })
})
