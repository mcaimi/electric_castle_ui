import { useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { AlertTriangle, KeyRound, Plus } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { CopyButton, ErrorState, Mono, RelativeTime } from '@/components/common'
import { NotFound } from '@/components/not-found'
import { PageHeader } from '@/components/page-header'
import { hasScope, useBackend } from '@/api/backends'
import { useApiKeys, useCreateApiKey, useRevokeApiKey } from '@/api/queries'
import type { ApiKeyCreated, ApiKeyView, Scope } from '@/api/types'
import { cn } from '@/lib/utils'
import { isOwnKey, SCOPE_HELP, sortKeys, topScope } from './api-key-utils'

export function ApiKeysPage() {
  const { backend } = useParams({ from: '/b/$backend' })
  const status = useBackend(backend)
  const isAdmin = hasScope(status, 'admin')
  const { data, error, isPending } = useApiKeys(backend, isAdmin)
  const [showRevoked, setShowRevoked] = useState(false)
  const [creating, setCreating] = useState(false)
  const [revoking, setRevoking] = useState<ApiKeyView | null>(null)

  if (!status) return <Skeleton className="h-64 rounded-xl" />
  if (!isAdmin) {
    return <NotFound message="Managing API keys needs an admin key on this backend." />
  }

  const keys = sortKeys(data ?? []).filter((k) => showRevoked || !k.revoked_at)
  const revokedCount = (data ?? []).filter((k) => k.revoked_at).length

  return (
    <>
      <PageHeader
        title="API keys"
        description="Keys that can call this backend's API. A token is shown only once, when it is created."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> New key
          </Button>
        }
      />
      <div className="mb-4 flex items-center gap-2">
        <Switch id="show-revoked" checked={showRevoked} onCheckedChange={setShowRevoked} />
        <Label htmlFor="show-revoked" className="font-normal">
          Show revoked{revokedCount > 0 && ` (${revokedCount})`}
        </Label>
      </div>
      {error && <ErrorState error={error} className="mb-4" />}
      {isPending ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Prefix</TableHead>
                <TableHead>Scope</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last used</TableHead>
                <TableHead>State</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground h-20 text-center">
                    No API keys. Keys from the server's bootstrap configuration are not listed.
                  </TableCell>
                </TableRow>
              )}
              {keys.map((k) => {
                const own = isOwnKey(k, status.key_prefix)
                return (
                  <TableRow key={k.id} className={cn(k.revoked_at && 'opacity-60')}>
                    <TableCell className="font-medium">
                      <span className="inline-flex items-center gap-2">
                        {k.name}
                        {own && <Badge variant="secondary">this console</Badge>}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Mono>ec_{k.prefix}_…</Mono>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono">
                        {topScope(k.scopes) ?? k.scopes.join(', ')}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      <RelativeTime iso={k.created_at} />
                    </TableCell>
                    <TableCell className="text-sm">
                      {k.last_used_at ? <RelativeTime iso={k.last_used_at} /> : <span className="text-muted-foreground">never</span>}
                    </TableCell>
                    <TableCell className="text-sm">
                      {k.revoked_at ? (
                        <span className="text-muted-foreground">
                          revoked <RelativeTime iso={k.revoked_at} />
                        </span>
                      ) : (
                        'active'
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {!k.revoked_at && (
                        <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setRevoking(k)}>
                          Revoke
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}
      <CreateKeyDialog backend={backend} open={creating} onOpenChange={setCreating} />
      <RevokeDialog
        backend={backend}
        apiKey={revoking}
        own={revoking ? isOwnKey(revoking, status.key_prefix) : false}
        onClose={() => setRevoking(null)}
      />
    </>
  )
}

function CreateKeyDialog({
  backend,
  open,
  onOpenChange,
}: {
  backend: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const create = useCreateApiKey(backend)
  const [name, setName] = useState('')
  const [scope, setScope] = useState<Scope>('read')
  const [created, setCreated] = useState<ApiKeyCreated | null>(null)

  const close = () => {
    onOpenChange(false)
    // Reset after the close animation so the token doesn't flash away mid-transition.
    setTimeout(() => {
      setName('')
      setScope('read')
      setCreated(null)
      create.reset()
    }, 200)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent
        // While the token is on screen, only the explicit button closes the dialog.
        onInteractOutside={(e) => created && e.preventDefault()}
        onEscapeKeyDown={(e) => created && e.preventDefault()}
        showCloseButton={!created}
      >
        {created ? (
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
              <code className="min-w-0 flex-1 font-mono text-xs break-all select-all">{created.token}</code>
              <CopyButton value={created.token} label="Copy token" />
            </div>
            <p className="text-muted-foreground text-sm">
              {created.name} · <span className="font-mono">{topScope(created.scopes)}</span>
            </p>
            <DialogFooter>
              <Button onClick={close}>I have copied the token</Button>
            </DialogFooter>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!name.trim()) return
              create.mutate({ name: name.trim(), scope }, { onSuccess: setCreated })
            }}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>New API key</DialogTitle>
              <DialogDescription>Scopes are hierarchical: each one includes those below it.</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="key-name">Name</Label>
              <Input
                id="key-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. prometheus, ci-deploy"
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label>Scope</Label>
              <RadioGroup value={scope} onValueChange={(v) => setScope(v as Scope)} className="gap-2">
                {(['read', 'write', 'admin'] as Scope[]).map((s) => (
                  <label
                    key={s}
                    htmlFor={`scope-${s}`}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-md border p-3',
                      scope === s && 'border-primary bg-primary/5',
                    )}
                  >
                    <RadioGroupItem value={s} id={`scope-${s}`} className="mt-0.5" />
                    <span>
                      <span className="font-mono text-sm font-medium">{s}</span>
                      <span className="text-muted-foreground block text-xs">{SCOPE_HELP[s]}</span>
                    </span>
                  </label>
                ))}
              </RadioGroup>
            </div>
            {create.error && (
              <p role="alert" className="text-destructive text-sm">
                {create.error.message}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={!name.trim() || create.isPending}>
                {create.isPending ? 'Creating…' : 'Create key'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function RevokeDialog({
  backend,
  apiKey,
  own,
  onClose,
}: {
  backend: string
  apiKey: ApiKeyView | null
  own: boolean
  onClose: () => void
}) {
  const revoke = useRevokeApiKey(backend)
  return (
    <AlertDialog open={!!apiKey} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke {apiKey?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Anything using <span className="font-mono">ec_{apiKey?.prefix}_…</span> stops working
            immediately. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {own && (
          <div className="border-destructive/30 bg-destructive/5 text-destructive flex gap-2 rounded-md border p-3 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              This is the key this console uses for this backend. After revoking it, the console
              loses access until its configuration is given a new key.
            </span>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={revoke.isPending}
            onClick={() => apiKey && revoke.mutate({ id: apiKey.id, name: apiKey.name }, { onSuccess: onClose })}
          >
            {own ? 'Revoke anyway' : 'Revoke'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
