import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { RuntimeDetailPage, RuntimesPage } from './runtimes-page'

let scopes: string[] = []

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ backend: 'b', name: 'a' }),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))

vi.mock('@/api/backends', () => ({
  useBackend: () => ({ id: 'b', scopes }),
  hasScope: (b: { scopes: string[] } | undefined, s: string) => b?.scopes.includes(s) ?? false,
}))

const runtime = {
  name: 'a',
  vllm_executable: '/opt/a/bin/vllm',
  checked: true,
  version: '0.1.0',
  error: null,
  hf_cache_dir: '/hf',
  hf_cache_source: 'default',
}
const mutation = { mutate: vi.fn(), isPending: false }

vi.mock('@/api/queries', () => ({
  useRuntimes: () => ({ data: [runtime], isPending: false, error: null }),
  useRuntime: () => ({ data: runtime, isPending: false, error: null }),
  useInstances: () => ({ data: [] }),
  useRuntimeEnv: () => ({ data: { env: {} }, isPending: false, error: null }),
  useRuntimeModels: () => ({ data: undefined, isPending: true, error: null, isFetching: false, refetch: vi.fn() }),
  useRescanRuntimes: () => mutation,
  useRescanRuntime: () => mutation,
}))

const renderPage = (page: ReactNode) => render(<TooltipProvider>{page}</TooltipProvider>)

beforeEach(() => {
  scopes = []
})

describe('re-probe buttons', () => {
  it('shows Re-probe All Runtimes to admins only', () => {
    const { unmount } = renderPage(<RuntimesPage />)
    expect(screen.queryByRole('button', { name: 'Re-probe All Runtimes' })).not.toBeInTheDocument()
    unmount()

    scopes = ['read', 'admin']
    renderPage(<RuntimesPage />)
    screen.getByRole('button', { name: 'Re-probe All Runtimes' }).click()
    expect(mutation.mutate).toHaveBeenCalled()
  })

  it('shows Re-probe runtime to admins only', () => {
    scopes = ['read', 'write']
    const { unmount } = renderPage(<RuntimeDetailPage />)
    expect(screen.queryByRole('button', { name: 'Re-probe runtime' })).not.toBeInTheDocument()
    unmount()

    scopes = ['admin']
    renderPage(<RuntimeDetailPage />)
    expect(screen.getByRole('button', { name: 'Re-probe runtime' })).toBeEnabled()
  })
})
