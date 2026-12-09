import { Component, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return String(error)
}

/**
 * Fallback for a crashed subtree: used by the router's `defaultErrorComponent`
 * and by the top-level boundary. `reset` re-renders the failed children.
 */
export function RouteError({
  error,
  reset,
  className,
}: {
  error: unknown
  reset: () => void
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex min-h-64 flex-col items-center justify-center gap-4 p-8 text-center',
        className,
      )}
    >
      <AlertTriangle className="text-destructive size-8" aria-hidden />
      <div>
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="text-muted-foreground mt-1 max-w-md text-sm break-words">
          {errorMessage(error)}
        </p>
      </div>
      <div className="flex gap-2">
        <Button onClick={reset}>Try again</Button>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Reload page
        </Button>
      </div>
    </div>
  )
}

interface RootErrorState {
  error: Error | null
}

/** Outermost catch for anything that crashes outside the router's own boundaries. */
export class RootErrorBoundary extends Component<{ children: ReactNode }, RootErrorState> {
  state: RootErrorState = { error: null }

  static getDerivedStateFromError(error: unknown): RootErrorState {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  reset = () => this.setState({ error: null })

  render() {
    const { error } = this.state
    if (error) {
      return <RouteError error={error} reset={this.reset} className="min-h-screen" />
    }
    return this.props.children
  }
}
