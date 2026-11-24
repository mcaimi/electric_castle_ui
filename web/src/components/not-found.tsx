import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'

export function NotFound({ message = 'This page does not exist.' }: { message?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
      <h1 className="text-2xl font-semibold">Not found</h1>
      <p className="text-muted-foreground">{message}</p>
      <Button asChild variant="outline">
        <Link to="/">Back to fleet overview</Link>
      </Button>
    </div>
  )
}
