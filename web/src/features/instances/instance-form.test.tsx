import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { InstanceForm } from './instance-form'

let omni = true
let runtimes: Record<string, unknown>[] = []

const runtime = (name: string, engine: string) => ({
  name,
  engine,
  engine_version: engine === 'vllm-omni' ? '0.11.0' : null,
  vllm_executable: `/opt/${name}/bin/vllm`,
  checked: true,
  version: '0.11.0',
  error: null,
})

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@/api/backends', () => ({ useBackendFeatures: () => ({ omni }) }))
vi.mock('@/api/queries', () => {
  const mutation = { mutateAsync: vi.fn(), isPending: false }
  return {
    useCreateInstance: () => mutation,
    useUpdateInstance: () => mutation,
    useGpus: () => ({ data: [] }),
    usePlan: () => ({ data: undefined, error: null, isFetching: false }),
    useRuntimeModels: () => ({ data: undefined }),
    useRuntimes: () => ({ data: runtimes }),
  }
})

const renderForm = () =>
  render(
    <TooltipProvider>
      <InstanceForm backend="b" />
    </TooltipProvider>,
  )

beforeEach(() => {
  omni = true
  runtimes = [runtime('omni', 'vllm-omni')]
})

describe('pipeline stages', () => {
  it('appears for a vllm-omni runtime on a 1.1.0 backend', () => {
    renderForm()
    expect(screen.getByText('Pipeline stages')).toBeInTheDocument()
  })

  it('is hidden for vLLM runtimes', () => {
    runtimes = [runtime('default', 'vllm')]
    renderForm()
    expect(screen.queryByText('Pipeline stages')).not.toBeInTheDocument()
  })

  it('is hidden on backends before 1.1.0', () => {
    omni = false
    renderForm()
    expect(screen.queryByText('Pipeline stages')).not.toBeInTheDocument()
  })

  it('switches to whole GPUs and disables Shared for multi-stage models', () => {
    renderForm()
    const shared = screen.getByRole('radio', { name: 'Shared' })
    expect(shared).toBeEnabled()
    expect(shared).toHaveAttribute('data-state', 'on')

    fireEvent.change(screen.getByPlaceholderText('1'), { target: { value: '3' } })

    expect(screen.getByRole('radio', { name: 'Whole GPUs' })).toHaveAttribute('data-state', 'on')
    expect(screen.getByRole('radio', { name: 'Shared' })).toBeDisabled()
    expect(screen.getByText('Tokens. Applies to stage 0. Blank: model default.')).toBeInTheDocument()
  })
})
