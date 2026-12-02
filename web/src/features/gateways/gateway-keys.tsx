import { useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { KeyRound, MoreHorizontal, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CopyButton, ErrorState, Mono, RelativeTime, useNow } from '@/components/common'
import { PageHeader } from '@/components/page-header'
import { Meter } from '@/components/viz/meter'
import {
  useCreateKey,
  useGwKeys,
  useGwMcpServers,
  useGwMcpTools,
  useGwModels,
  useRevokeKey,
  useUpdateKey,
} from '@/api/gateways'
import type { GwKey, GwKeyCreated, GwKeyPatch, GwMcpGrant, GwMcpServer } from '@/api/gateway-types'
import { formatCompact, formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ConfirmDialog, FormError } from './gateway-common'
import { diffFields, keyState, parseOptionalNumber, quotaRatio, type KeyState } from './gateway-utils'

const STATE_CLASS: Record<KeyState, string> = {
  active: 'border-emerald-500/40 text-emerald-700 dark:text-emerald-400',
  disabled: 'text-muted-foreground',
  expired: 'border-red-500/40 text-red-700 dark:text-red-400',
  exhausted: 'border-amber-500/40 text-amber-700 dark:text-amber-400',
}

export function GatewayKeysPage() {
  const { gateway } = useParams({ from: '/g/$gateway' })
  const keys = useGwKeys(gateway)
  const update = useUpdateKey(gateway)
  const revoke = useRevokeKey(gateway)
  const [editing, setEditing] = useState<GwKey | 'new' | null>(null)
  const [revoking, setRevoking] = useState<GwKey | null>(null)
  const now = useNow(60_000)

  return (
    <>
      <PageHeader
        title="API keys"
        description="Keys clients use against this gateway's public API. A token is shown only once, when it is created."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus /> New key
          </Button>
        }
      />
      {keys.error && <ErrorState error={keys.error} className="mb-4" />}
      {keys.isPending ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Prefix</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Models</TableHead>
                <TableHead>MCP</TableHead>
                <TableHead className="w-40">Token quota</TableHead>
                <TableHead className="text-right">RPM</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.data?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="text-muted-foreground h-20 text-center">
                    No API keys yet.
                  </TableCell>
                </TableRow>
              )}
              {keys.data?.map((k) => {
                const state = keyState(k, now)
                const ratio = quotaRatio(k)
                return (
                  <TableRow key={k.id} className={state === 'disabled' ? 'opacity-60' : undefined}>
                    <TableCell>
                      <div className="font-medium">{k.name}</div>
                      {k.owner && <div className="text-muted-foreground text-xs">{k.owner}</div>}
                    </TableCell>
                    <TableCell>
                      <Mono>{k.prefix}…</Mono>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={STATE_CLASS[state]}>
                        {state}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {k.allow_all_models ? (
                        <Badge variant="secondary">all</Badge>
                      ) : k.models.length === 0 ? (
                        <span className="text-muted-foreground">none</span>
                      ) : (
                        <Tooltip>
                          <TooltipTrigger className="underline decoration-dotted underline-offset-4">
                            {k.models.length} model{k.models.length === 1 ? '' : 's'}
                          </TooltipTrigger>
                          <TooltipContent className="font-mono text-xs">{k.models.join(', ')}</TooltipContent>
                        </Tooltip>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {k.mcp_servers.length === 0 ? (
                        <span className="text-muted-foreground">none</span>
                      ) : (
                        <Tooltip>
                          <TooltipTrigger className="underline decoration-dotted underline-offset-4">
                            {k.mcp_servers.length} server{k.mcp_servers.length === 1 ? '' : 's'}
                          </TooltipTrigger>
                          <TooltipContent className="text-xs">
                            {k.mcp_servers
                              .map((g) => `${g.label ?? '?'}: ${g.allowed_tools ? g.allowed_tools.join(', ') : 'all tools'}`)
                              .join(' · ')}
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </TableCell>
                    <TableCell>
                      {ratio == null ? (
                        <span className="text-muted-foreground text-sm">
                          {formatCompact(k.tokens_used)} used · no limit
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <Meter value={ratio} label={`Token quota used by ${k.name}`} />
                          <div className="text-muted-foreground text-xs tabular-nums">
                            {formatCompact(k.tokens_used)} / {formatCompact(k.token_quota)}
                          </div>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(k.rpm_limit, 0)}</TableCell>
                    <TableCell className="text-sm">
                      {k.expires_at ? (
                        Date.parse(k.expires_at) > now ? (
                          <RelativeTime iso={k.expires_at} suffix="" />
                        ) : (
                          <span className="text-destructive">
                            <RelativeTime iso={k.expires_at} />
                          </span>
                        )
                      ) : (
                        <span className="text-muted-foreground">never</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${k.name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem asChild>
                            <Link to="/g/$gateway/usage" params={{ gateway }} search={{ key: k.id }}>
                              Usage
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setEditing(k)}>Edit grants and limits…</DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => update.mutate({ id: k.id, name: k.name, patch: { enabled: !k.enabled } })}
                          >
                            {k.enabled ? 'Disable' : 'Enable'}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onSelect={() => setRevoking(k)}>
                            Revoke…
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}
      <KeyDialog gateway={gateway} target={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!revoking}
        title={`Revoke ${revoking?.name}?`}
        confirmLabel="Revoke"
        pending={revoke.isPending}
        onClose={() => setRevoking(null)}
        onConfirm={() =>
          revoking && revoke.mutate({ id: revoking.id, name: revoking.name }, { onSuccess: () => setRevoking(null) })
        }
      >
        <p>
          Anything using <span className="font-mono">{revoking?.prefix}…</span> stops working immediately. This
          cannot be undone; to pause a key, disable it instead.
        </p>
      </ConfirmDialog>
    </>
  )
}

function KeyDialog({
  gateway,
  target,
  onClose,
}: {
  gateway: string
  target: GwKey | 'new' | null
  onClose: () => void
}) {
  const [created, setCreated] = useState<GwKeyCreated | null>(null)
  const close = () => {
    onClose()
    // Reset after the close animation so the token doesn't flash away mid-transition.
    setTimeout(() => setCreated(null), 200)
  }
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && close()}>
      <DialogContent
        className="sm:max-w-xl"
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
              <code className="min-w-0 flex-1 font-mono text-xs break-all select-all">{created.key}</code>
              <CopyButton value={created.key} label="Copy token" />
            </div>
            <p className="text-muted-foreground text-sm">
              Use it as <span className="font-mono">Authorization: Bearer …</span> against the gateway's{' '}
              <span className="font-mono">/v1</span> API.
            </p>
            <DialogFooter>
              <Button onClick={close}>I have copied the token</Button>
            </DialogFooter>
          </>
        ) : (
          target && (
            <KeyForm
              key={target === 'new' ? 'new' : target.id}
              gateway={gateway}
              apiKey={target === 'new' ? null : target}
              onCreated={setCreated}
              onDone={close}
            />
          )
        )}
      </DialogContent>
    </Dialog>
  )
}

/** ISO → value for `<input type="datetime-local">` in local time. */
function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function KeyForm({
  gateway,
  apiKey,
  onCreated,
  onDone,
}: {
  gateway: string
  apiKey: GwKey | null
  onCreated: (k: GwKeyCreated) => void
  onDone: () => void
}) {
  const create = useCreateKey(gateway)
  const update = useUpdateKey(gateway)
  const models = useGwModels(gateway)
  const servers = useGwMcpServers(gateway)
  const [name, setName] = useState(apiKey?.name ?? '')
  const [owner, setOwner] = useState(apiKey?.owner ?? '')
  const [allModels, setAllModels] = useState(apiKey?.allow_all_models ?? false)
  const [granted, setGranted] = useState<Set<string>>(new Set(apiKey?.models ?? []))
  const [mcp, setMcp] = useState<GwMcpGrant[]>(
    (apiKey?.mcp_servers ?? []).flatMap((g) => (g.label ? [{ label: g.label, allowed_tools: g.allowed_tools }] : [])),
  )
  const [quota, setQuota] = useState(apiKey?.token_quota?.toString() ?? '')
  const [rpm, setRpm] = useState(apiKey?.rpm_limit?.toString() ?? '')
  const [expires, setExpires] = useState(toLocalInput(apiKey?.expires_at ?? null))

  const quotaValue = parseOptionalNumber(quota, true)
  const rpmValue = parseOptionalNumber(rpm, true)
  const valid = name.trim() && quotaValue !== undefined && rpmValue !== undefined
  const error = create.error ?? update.error
  // Granted names that are no longer published stay visible so they can be removed.
  const modelNames = [...new Set([...(models.data ?? []).map((m) => m.public_name), ...granted])].sort()

  const submit = () => {
    if (!valid) return
    const values = {
      name: name.trim(),
      owner: owner.trim() || null,
      allow_all_models: allModels,
      models: allModels ? [] : [...granted].sort(),
      mcp_servers: mcp,
      token_quota: quotaValue ?? null,
      rpm_limit: rpmValue ?? null,
      expires_at: expires ? new Date(expires).toISOString() : null,
    }
    if (!apiKey) {
      create.mutate(values, { onSuccess: onCreated })
      return
    }
    const before = {
      ...apiKey,
      models: apiKey.allow_all_models ? [] : [...apiKey.models].sort(),
      mcp_servers: apiKey.mcp_servers.map((g) => ({ label: g.label, allowed_tools: g.allowed_tools })),
      expires_at: apiKey.expires_at ? new Date(apiKey.expires_at).toISOString() : null,
    }
    const patch = diffFields<GwKeyPatch>(before as GwKeyPatch, values)
    if (Object.keys(patch).length === 0) return onDone()
    update.mutate({ id: apiKey.id, name: apiKey.name, patch }, { onSuccess: onDone })
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <DialogHeader>
        <DialogTitle>{apiKey ? `Edit ${apiKey.name}` : 'New API key'}</DialogTitle>
        <DialogDescription>A key can only see and use the models and MCP servers granted to it.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="k-name">Name</Label>
          <Input id="k-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="k-owner">Owner</Label>
          <Input id="k-owner" value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Optional" />
        </div>
      </div>

      <fieldset className="space-y-2">
        <div className="flex items-center justify-between">
          <legend className="text-sm font-medium">Models</legend>
          <div className="flex items-center gap-2">
            <Switch id="k-all" checked={allModels} onCheckedChange={setAllModels} />
            <Label htmlFor="k-all" className="font-normal">
              All models, including future ones
            </Label>
          </div>
        </div>
        {!allModels && (
          <div className="max-h-40 space-y-0.5 overflow-auto rounded-md border p-2">
            {modelNames.length === 0 && <p className="text-muted-foreground px-2 py-1 text-sm">No published models.</p>}
            {modelNames.map((m) => (
              <label key={m} className="hover:bg-muted flex cursor-pointer items-center gap-2 rounded px-2 py-1">
                <Checkbox
                  checked={granted.has(m)}
                  onCheckedChange={(c) => {
                    const next = new Set(granted)
                    if (c) next.add(m)
                    else next.delete(m)
                    setGranted(next)
                  }}
                />
                <span className="font-mono text-xs">{m}</span>
                {!models.data?.some((x) => x.public_name === m) && models.data && (
                  <Badge variant="outline" className="text-muted-foreground">
                    not published
                  </Badge>
                )}
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">MCP servers</legend>
        <div className="space-y-1 rounded-md border p-2">
          {(servers.data ?? []).length === 0 && (
            <p className="text-muted-foreground px-2 py-1 text-sm">No MCP servers registered.</p>
          )}
          {(servers.data ?? []).map((s) => (
            <McpGrantRow
              key={s.id}
              gateway={gateway}
              server={s}
              grant={mcp.find((g) => g.label === s.label)}
              onChange={(grant) =>
                setMcp([...mcp.filter((g) => g.label !== s.label), ...(grant ? [grant] : [])])
              }
            />
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="k-quota">Token quota</Label>
          <Input id="k-quota" inputMode="numeric" value={quota} onChange={(e) => setQuota(e.target.value)} placeholder="Unlimited" aria-invalid={quotaValue === undefined} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="k-rpm">Requests / min</Label>
          <Input id="k-rpm" inputMode="numeric" value={rpm} onChange={(e) => setRpm(e.target.value)} placeholder="Unlimited" aria-invalid={rpmValue === undefined} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="k-exp">Expires</Label>
          <Input id="k-exp" type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} />
        </div>
      </div>
      {apiKey && apiKey.token_quota != null && (
        <p className="text-muted-foreground text-xs">
          {formatNumber(apiKey.tokens_used, 0)} tokens used so far count against the quota.
        </p>
      )}

      <FormError error={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!valid || create.isPending || update.isPending}>
          {apiKey ? 'Save' : create.isPending ? 'Creating…' : 'Create key'}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Grant one MCP server: all of its tools, or an allow-list picked from its live tool list. */
function McpGrantRow({
  gateway,
  server,
  grant,
  onChange,
}: {
  gateway: string
  server: GwMcpServer
  grant: GwMcpGrant | undefined
  onChange: (g: GwMcpGrant | null) => void
}) {
  const restricted = grant?.allowed_tools != null
  const tools = useGwMcpTools(gateway, grant && restricted ? server.id : null)
  const allowed = new Set(grant?.allowed_tools ?? [])
  const names = [...new Set([...(tools.data ?? []).map((t) => t.name), ...allowed])].sort()

  return (
    <div className={cn('rounded px-2 py-1', grant && 'bg-muted/50')}>
      <div className="flex items-center gap-2">
        <Checkbox
          id={`mcp-${server.id}`}
          checked={!!grant}
          onCheckedChange={(c) => onChange(c ? { label: server.label, allowed_tools: null } : null)}
        />
        <Label htmlFor={`mcp-${server.id}`} className="font-normal">
          {server.label}
        </Label>
        {!server.enabled && <Badge variant="outline">disabled</Badge>}
        {grant && (
          <div className="ml-auto flex items-center gap-2">
            <Switch
              id={`mcp-all-${server.id}`}
              checked={!restricted}
              onCheckedChange={(all) => onChange({ label: server.label, allowed_tools: all ? null : [] })}
            />
            <Label htmlFor={`mcp-all-${server.id}`} className="text-xs font-normal">
              All tools
            </Label>
          </div>
        )}
      </div>
      {grant && restricted && (
        <div className="mt-1 ml-6 flex flex-wrap gap-x-4 gap-y-1">
          {tools.isPending && <span className="text-muted-foreground text-xs">Loading tools…</span>}
          {tools.error && <span className="text-destructive text-xs">Tools unavailable: {tools.error.message}</span>}
          {names.map((t) => (
            <label key={t} className="flex cursor-pointer items-center gap-1.5">
              <Checkbox
                checked={allowed.has(t)}
                onCheckedChange={(c) => {
                  const next = new Set(allowed)
                  if (c) next.add(t)
                  else next.delete(t)
                  onChange({ label: server.label, allowed_tools: [...next].sort() })
                }}
              />
              <span className="font-mono text-xs">{t}</span>
            </label>
          ))}
          {!tools.isPending && names.length === 0 && (
            <span className="text-muted-foreground text-xs">The server lists no tools.</span>
          )}
        </div>
      )}
    </div>
  )
}
