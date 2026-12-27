import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RemoveGpuButton } from './remove-gpu-button'

let scopes: string[] = []
const mutate = vi.fn()

vi.mock('@/api/backends', () => ({
  useBackend: () => ({ id: 'b', scopes }),
  hasScope: (b: { scopes: string[] } | undefined, s: string) => b?.scopes.includes(s) ?? false,
}))

vi.mock('@/api/queries', () => ({
  useDeleteGpu: () => ({ mutate, isPending: false }),
}))

const missing = { uuid: 'GPU-1', index: 1, name: 'A100', present: false }

beforeEach(() => {
  scopes = []
  mutate.mockReset()
})

describe('RemoveGpuButton', () => {
  it('is hidden for non-admins', () => {
    scopes = ['read', 'write']
    render(<RemoveGpuButton backend="b" gpu={missing} />)
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument()
  })

  it('is hidden for present GPUs', () => {
    scopes = ['admin']
    render(<RemoveGpuButton backend="b" gpu={{ ...missing, present: true }} variant="icon" />)
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument()
  })

  it('removes a missing GPU after confirmation', () => {
    scopes = ['admin']
    const afterRemove = vi.fn()
    mutate.mockImplementation((_v, opts: { onSuccess: () => void }) => opts.onSuccess())
    render(<RemoveGpuButton backend="b" gpu={missing} variant="icon" afterRemove={afterRemove} />)

    fireEvent.click(screen.getByRole('button', { name: 'Remove GPU 1 · A100' }))
    expect(mutate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

    expect(mutate).toHaveBeenCalledWith({ uuid: 'GPU-1', label: 'GPU 1 · A100' }, expect.anything())
    expect(afterRemove).toHaveBeenCalled()
  })
})
