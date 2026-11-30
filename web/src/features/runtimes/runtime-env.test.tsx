import { fireEvent, render, screen } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { EnvTable } from './runtime-env'

const renderEnv = (env: Record<string, string>) =>
  render(
    <TooltipProvider>
      <EnvTable env={env} />
    </TooltipProvider>,
  )

describe('EnvTable', () => {
  it('keeps values out of the DOM until revealed', () => {
    const { container } = renderEnv({ HF_TOKEN: 'hf_secret', HF_HOME: '/data/hf' })
    expect(screen.getByText('HF_TOKEN')).toBeInTheDocument()
    expect(container.textContent).not.toContain('hf_secret')
    expect(container.textContent).not.toContain('/data/hf')

    fireEvent.click(screen.getByRole('button', { name: 'Reveal HF_TOKEN' }))
    expect(container.textContent).toContain('hf_secret')
    expect(container.textContent).not.toContain('/data/hf')

    fireEvent.click(screen.getByRole('button', { name: 'Hide HF_TOKEN' }))
    expect(container.textContent).not.toContain('hf_secret')
  })

  it('reveals and hides all', () => {
    const { container } = renderEnv({ A: 'one', B: 'two' })
    fireEvent.click(screen.getByRole('button', { name: /Reveal all/ }))
    expect(container.textContent).toContain('one')
    expect(container.textContent).toContain('two')
    fireEvent.click(screen.getByRole('button', { name: /Hide all/ }))
    expect(container.textContent).not.toContain('one')
  })

  it('shows an empty state', () => {
    renderEnv({})
    expect(screen.getByText(/sets no environment variables/)).toBeInTheDocument()
  })
})
