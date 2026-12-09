import { describe, expect, it, vi } from 'vitest'
import { secretGuard } from './secret-guard'

const event = () => ({ preventDefault: vi.fn() }) as unknown as Event

describe('secretGuard', () => {
  it('blocks outside clicks and escape while locked', () => {
    const guard = secretGuard(true)
    const outside = event()
    const escape = event()
    guard.onInteractOutside(outside)
    guard.onEscapeKeyDown(escape)
    expect(outside.preventDefault).toHaveBeenCalledOnce()
    expect(escape.preventDefault).toHaveBeenCalledOnce()
    expect(guard.showCloseButton).toBe(false)
  })

  it('lets the dialog close normally while unlocked', () => {
    const guard = secretGuard(false)
    const outside = event()
    guard.onInteractOutside(outside)
    expect(outside.preventDefault).not.toHaveBeenCalled()
    expect(guard.showCloseButton).toBe(true)
  })
})
