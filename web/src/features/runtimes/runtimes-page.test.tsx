import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { RuntimeDetailPage, RuntimesPage } from './runtimes-page'

let scopes: string[] = []
let omni = false

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ backend: 'b', name: 'a' }),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))

vi.mock('@/api/backends', () => ({
  useBackend: () => ({ id: 'b', scopes }),
  hasScope: (b: { scopes: string[] } | undefined, s: string) => b?.scopes.includes(s) ?? false,
  useBackendFeatures: () => ({ omni }),
}))

let runtime: Record<string, unknown> = {}
const plain = {
  name: 'a',
  engine: 'vllm',
  engine_version: null,
  vllm_executable: '/opt/a/bin/vllm',
  checked: true,
  version: '0.1.0',
  error: null,
  hf_cache_dir: '/hf',
  hf_cache_source: 'default',
}
const omniRuntime = { ...plain, engine: 'vllm-omni', version: '0.11.0', engine_version: '0.11.1' }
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
  omni = false
  runtime = plain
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

describe('engine', () => {
  it('hides the engine column on backends before 1.1.0', () => {
    renderPage(<RuntimesPage />)
    expect(screen.queryByRole('columnheader', { name: 'Engine' })).not.toBeInTheDocument()
  })

  it('shows the engine and both versions for vllm-omni runtimes', () => {
    omni = true
    runtime = omniRuntime
    renderPage(<RuntimesPage />)
    expect(screen.getByRole('columnheader', { name: 'Engine' })).toBeInTheDocument()
    expect(screen.getByText('vLLM-Omni')).toBeInTheDocument()
    expect(screen.getByText('0.11.0 · omni 0.11.1')).toBeInTheDocument()
  })

  it('labels plain vLLM runtimes', () => {
    omni = true
    renderPage(<RuntimesPage />)
    expect(screen.getByText('vLLM')).toBeInTheDocument()
    expect(screen.getByText('0.1.0')).toBeInTheDocument()
  })

  it('shows the omni version on the detail page', () => {
    omni = true
    runtime = omniRuntime
    renderPage(<RuntimeDetailPage />)
    expect(screen.getByText('vLLM-Omni 0.11.1 (vLLM 0.11.0)')).toBeInTheDocument()
    expect(screen.getByText('vLLM-Omni version')).toBeInTheDocument()
  })
})
