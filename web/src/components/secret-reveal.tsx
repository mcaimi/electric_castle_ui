import { KeyRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { ReactNode } from 'react'
import { CopyButton } from '@/components/common'

/**
 * The one-time reveal screen for a freshly created secret (API key token, gateway
 * key). Shown inside the caller's dialog in place of the form; `detail` carries the
 * caller-specific hint line under the token.
 */
export function SecretReveal({
  token,
  detail,
  onDone,
}: {
  token: string
  detail: ReactNode
  onDone: () => void
}) {
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <KeyRound className="size-4" /> Key created
        </DialogTitle>
        <DialogDescription>
          Copy the token now. It is not stored in readable form and will not be shown again.
        </DialogDescription>
      </DialogHeader>
      <div className="bg-muted flex items-center gap-2 rounded-md p-3">
        <code className="min-w-0 flex-1 font-mono text-xs break-all select-all">{token}</code>
        <CopyButton value={token} label="Copy token" />
      </div>
      <p className="text-muted-foreground text-sm">{detail}</p>
      <DialogFooter>
        <Button onClick={onDone}>I have copied the token</Button>
      </DialogFooter>
    </>
  )
}
