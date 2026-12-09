import { fireEvent, render, screen } from '@testing-library/react'
import { RouteError, RootErrorBoundary } from './error-boundary'

// React reports boundary catches through console.error; keep the test output clean.
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.mocked(console.error).mockRestore()
})

describe('RouteError', () => {
  it('renders the error message and calls reset', () => {
    const reset = vi.fn()
    render(<RouteError error={new Error('boom')} reset={reset} />)
    expect(screen.getByRole('alert')).toHaveTextContent('boom')

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(reset).toHaveBeenCalledOnce()
  })

  it('renders non-Error values too', () => {
    render(<RouteError error="weird" reset={() => {}} />)
    expect(screen.getByRole('alert')).toHaveTextContent('weird')
  })
})

describe('RootErrorBoundary', () => {
  it('renders children when nothing throws', () => {
    render(
      <RootErrorBoundary>
        <p>fine</p>
      </RootErrorBoundary>,
    )
    expect(screen.getByText('fine')).toBeInTheDocument()
  })

  it('catches render errors and shows the message', () => {
    const Bomb = () => {
      throw new Error('kaboom')
    }
    render(
      <RootErrorBoundary>
        <Bomb />
      </RootErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('kaboom')
  })

  it('recovers when the child stops throwing after reset', () => {
    let fail = true
    const Flaky = () => {
      if (fail) throw new Error('first crash')
      return <p>recovered</p>
    }
    render(
      <RootErrorBoundary>
        <Flaky />
      </RootErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('first crash')

    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByText('recovered')).toBeInTheDocument()
  })
})
