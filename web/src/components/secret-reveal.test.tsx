import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { TooltipProvider } from '@/components/ui/tooltip'
import { SecretReveal } from './secret-reveal'

describe('SecretReveal', () => {
  it('shows the token and detail, and finishes only via the button', () => {
    const onDone = vi.fn()
    render(
      <TooltipProvider>
        <Dialog open>
          <DialogContent>
            <SecretReveal token="ec_secret123" detail={<span>the hint</span>} onDone={onDone} />
          </DialogContent>
        </Dialog>
      </TooltipProvider>,
    )

    expect(screen.getByText('ec_secret123')).toBeInTheDocument()
    expect(screen.getByText('the hint')).toBeInTheDocument()
    expect(
      screen.getByText(/not stored in readable form and will not be shown again/),
    ).toBeInTheDocument()

    expect(onDone).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'I have copied the token' }))
    expect(onDone).toHaveBeenCalledOnce()
  })
})
