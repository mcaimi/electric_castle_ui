import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BackendStatus, InstanceView } from '@/api/types'
import { InstanceDrawer } from './instance-drawer'

let engines = new Map<string, string>()

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))
vi.mock('@/features/runtimes/use-runtime-engines', () => ({ useRuntimeEngines: () => engines }))
vi.mock('@/api/queries', () => ({
  useInstanceLogs: () => ({ data: undefined, error: null, isPending: true }),
  useInstanceEvents: () => ({ data: undefined, error: null, isPending: true }),
}))

const backend = { id: 'b', name: 'Lab', reachable: true, ready: true, version: '1.1.0', scopes: [], key_prefix: null, error: null } as BackendStatus
const instance = (spec: Partial<InstanceView['spec']>) =>
  ({
    id: 'i',
    name: 'demo',
    status: 'running',
    desired_state: 'running',
    status_reason: null,
    endpoint: null,
    last_run: null,
    restart_count: 0,
    running_since: null,
    placement: null,
    spec: { name: 'demo', model: 'Qwen/Qwen3-Omni', runtime_profile: 'omni-venv', gpu: { mode: 'whole', count: 2 }, ...spec },
  }) as unknown as InstanceView

const renderDrawer = (inst: InstanceView) => render(<InstanceDrawer target={{ backend, instance: inst }} onClose={() => {}} />)

beforeEach(() => {
  engines = new Map()
})

describe('instance drawer', () => {
  it('marks vllm-omni instances and shows their stages', () => {
    engines = new Map([['omni-venv', 'vllm-omni']])
    renderDrawer(instance({ omni: { stages: 3 } }))
    expect(screen.getByText('omni')).toBeInTheDocument()
    expect(screen.getByText('Pipeline stages')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('defaults to one stage when the spec has no omni block', () => {
    engines = new Map([['omni-venv', 'vllm-omni']])
    renderDrawer(instance({}))
    expect(screen.getByText('Pipeline stages').nextSibling).toHaveTextContent('1')
  })

  it('shows nothing extra for vLLM instances or older backends', () => {
    engines = new Map([['omni-venv', 'vllm']])
    const { unmount } = renderDrawer(instance({}))
    expect(screen.queryByText('omni')).not.toBeInTheDocument()
    expect(screen.queryByText('Pipeline stages')).not.toBeInTheDocument()
    unmount()

    engines = new Map()
    renderDrawer(instance({}))
    expect(screen.queryByText('omni')).not.toBeInTheDocument()
  })
})
