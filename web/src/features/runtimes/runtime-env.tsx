import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { CopyButton, Mono } from '@/components/common'
import { MASK } from './runtime-utils'

/** Env table with values masked until revealed; masked values are never rendered into the DOM. */
export function EnvTable({ env }: { env: Record<string, string> }) {
  const keys = Object.keys(env).sort()
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  const allRevealed = keys.length > 0 && keys.every((k) => revealed.has(k))

  if (keys.length === 0) {
    return <p className="text-muted-foreground text-sm">This runtime sets no environment variables.</p>
  }

  const toggle = (k: string) =>
    setRevealed((prev) => {
      const next = new Set(prev)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRevealed(allRevealed ? new Set() : new Set(keys))}
        >
          {allRevealed ? <EyeOff /> : <Eye />}
          {allRevealed ? 'Hide all' : 'Reveal all'}
        </Button>
      </div>
      <dl className="grid grid-cols-[max-content_1fr_max-content] items-center gap-x-4 gap-y-1 text-sm">
        {keys.map((k) => {
          const shown = revealed.has(k)
          return (
            <div key={k} className="contents">
              <dt>
                <Mono>{k}</Mono>
              </dt>
              <dd className="min-w-0 break-all">
                <Mono className={shown ? undefined : 'text-muted-foreground'}>{shown ? env[k] : MASK}</Mono>
              </dd>
              <dd className="flex items-center">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  aria-label={shown ? `Hide ${k}` : `Reveal ${k}`}
                  aria-pressed={shown}
                  onClick={() => toggle(k)}
                >
                  {shown ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </Button>
                <CopyButton value={env[k]} label={`Copy ${k}`} />
              </dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}
