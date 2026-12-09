import { Fragment, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { ChevronRight, MoreHorizontal, Plus } from 'lucide-react'
import { toast } from 'sonner'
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
import { Textarea } from '@/components/ui/textarea'
import { CopyButton, ErrorState, Mono, RelativeTime } from '@/components/common'
import { PageHeader } from '@/components/page-header'
import {
  useCreateMcpServer,
  useDeleteMcpServer,
  useGwKeys,
  useGwMcpServers,
  useGwMcpTools,
  useUpdateMcpServer,
} from '@/api/gateways'
import type { GwMcpServer, GwMcpServerPatch } from '@/api/gateway-types'
import { cn } from '@/lib/utils'
import { FormError } from './gateway-common'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { parseHeaders } from './gateway-utils'

export function GatewayMcpPage() {
  const { gateway } = useParams({ from: '/g/$gateway' })
  const servers = useGwMcpServers(gateway)
  const keys = useGwKeys(gateway)
  const update = useUpdateMcpServer(gateway)
  const del = useDeleteMcpServer(gateway)
  const [editing, setEditing] = useState<GwMcpServer | 'new' | null>(null)
  const [deleting, setDeleting] = useState<GwMcpServer | null>(null)
  const [expanded, setExpanded] = useState<number | null>(null)
  const grantedTo = (label: string) =>
    (keys.data ?? []).filter((k) => k.mcp_servers.some((g) => g.label === label)).length

  return (
    <>
      <PageHeader
        title="MCP servers"
        description="Remote MCP servers the gateway can call tools on, on behalf of keys granted access."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus /> Register server
          </Button>
        }
      />
      {servers.error && <ErrorState error={servers.error} className="mb-4" />}
      {servers.isPending ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>Label</TableHead>
                <TableHead>URL</TableHead>
                <TableHead>Headers</TableHead>
                <TableHead className="text-right">Keys</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Enabled</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {servers.data?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-muted-foreground h-20 text-center">
                    No MCP servers registered.
                  </TableCell>
                </TableRow>
              )}
              {servers.data?.map((s) => {
                const open = expanded === s.id
                return (
                  <Fragment key={s.id}>
                    <TableRow className={s.enabled ? undefined : 'opacity-60'}>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-6"
                          aria-expanded={open}
                          aria-label={open ? 'Hide tools' : 'Show tools'}
                          onClick={() => setExpanded(open ? null : s.id)}
                        >
                          <ChevronRight className={cn('transition-transform', open && 'rotate-90')} />
                        </Button>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{s.label}</div>
                        {s.description && <div className="text-muted-foreground text-xs">{s.description}</div>}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1">
                          <Mono>{s.url}</Mono>
                          <CopyButton value={s.url} label="Copy URL" />
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {s.header_names.length ? s.header_names.join(', ') : 'none'}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{grantedTo(s.label)}</TableCell>
                      <TableCell className="text-sm">
                        <RelativeTime iso={s.created_at} />
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={s.enabled}
                          aria-label={s.enabled ? `Disable ${s.label}` : `Enable ${s.label}`}
                          disabled={update.isPending}
                          onCheckedChange={(enabled) =>
                            update.mutate(
                              { id: s.id, label: s.label, patch: { enabled } },
                              // Row toggle: report failure by toast (no inline surface).
                              { onError: (err) => toast.error(`Failed to update ${s.label}`, { description: err.message }) },
                            )
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${s.label}`}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setEditing(s)}>Edit…</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(s)}>
                              Delete…
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                    {open && (
                      <TableRow className="hover:bg-transparent">
                        <TableCell />
                        <TableCell colSpan={7}>
                          <ToolList gateway={gateway} serverId={s.id} />
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          {editing && (
            <McpForm
              key={editing === 'new' ? 'new' : editing.id}
              gateway={gateway}
              server={editing === 'new' ? null : editing}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.label}?`}
        confirmLabel="Delete"
        pending={del.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          deleting && del.mutate({ id: deleting.id, label: deleting.label }, { onSuccess: () => setDeleting(null) })
        }
      >
        <p>The gateway stops offering this server's tools.</p>
        {deleting && grantedTo(deleting.label) > 0 && (
          <p>{grantedTo(deleting.label)} API key(s) are granted this server and lose access to it.</p>
        )}
      </ConfirmDialog>
    </>
  )
}

function ToolList({ gateway, serverId }: { gateway: string; serverId: number }) {
  const tools = useGwMcpTools(gateway, serverId)
  if (tools.isPending) return <p className="text-muted-foreground text-sm">Asking the server for its tools…</p>
  if (tools.error) return <p className="text-destructive text-sm">Cannot list tools: {tools.error.message}</p>
  if (!tools.data.length) return <p className="text-muted-foreground text-sm">The server lists no tools.</p>
  return (
    <ul className="grid gap-2 py-1 md:grid-cols-2">
      {tools.data.map((t) => (
        <li key={t.name} className="rounded-md border p-2">
          <div className="flex items-center gap-2">
            <Mono className="font-medium">{t.name}</Mono>
            {t.annotations?.readOnlyHint === true && <Badge variant="secondary">read-only</Badge>}
            {t.annotations?.destructiveHint === true && (
              <Badge variant="outline" className="border-red-500/40 text-red-700 dark:text-red-400">
                destructive
              </Badge>
            )}
          </div>
          {t.description && (
            <p className="text-muted-foreground mt-1 line-clamp-2 text-xs whitespace-normal">{t.description}</p>
          )}
        </li>
      ))}
    </ul>
  )
}

function McpForm({ gateway, server, onDone }: { gateway: string; server: GwMcpServer | null; onDone: () => void }) {
  const create = useCreateMcpServer(gateway)
  const update = useUpdateMcpServer(gateway)
  const [label, setLabel] = useState(server?.label ?? '')
  const [url, setUrl] = useState(server?.url ?? '')
  const [description, setDescription] = useState(server?.description ?? '')
  const [headers, setHeaders] = useState('')
  const [enabled, setEnabled] = useState(server?.enabled ?? true)
  const urlValid = /^https?:\/\/\S+$/.test(url.trim())
  const valid = label.trim() && urlValid
  const error = create.error ?? update.error

  const submit = () => {
    if (!valid) return
    const parsedHeaders = parseHeaders(headers)
    if (!server) {
      create.mutate(
        {
          label: label.trim(),
          url: url.trim(),
          description: description.trim() || null,
          headers: parsedHeaders,
          enabled,
        },
        {
          // Create toasts live at the call site (convention, see
          // docs/frontend-architecture.md); update toasts come from the hook.
          onSuccess: (s) => {
            toast.success(`Registered ${s.label}`)
            onDone()
          },
        },
      )
      return
    }
    const patch: GwMcpServerPatch = {}
    if (label.trim() !== server.label) patch.label = label.trim()
    if (url.trim() !== server.url) patch.url = url.trim()
    if ((description.trim() || null) !== server.description) patch.description = description.trim() || null
    if (parsedHeaders) patch.headers = parsedHeaders
    if (enabled !== server.enabled) patch.enabled = enabled
    if (Object.keys(patch).length === 0) return onDone()
    update.mutate({ id: server.id, label: server.label, patch }, { onSuccess: onDone })
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <DialogHeader>
        <DialogTitle>{server ? `Edit ${server.label}` : 'Register an MCP server'}</DialogTitle>
        <DialogDescription>
          Streamable HTTP MCP endpoint. Keys are granted servers by label.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <Label htmlFor="mcp-label">Label</Label>
        <Input id="mcp-label" value={label} onChange={(e) => setLabel(e.target.value)} autoFocus />
        {server && label.trim() !== server.label && (
          <p className="text-muted-foreground text-xs">Keys reference the label; check their grants after renaming.</p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="mcp-url">URL</Label>
        <Input
          id="mcp-url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://host/mcp"
          className="font-mono text-sm"
          aria-invalid={!!url && !urlValid}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="mcp-desc">Description</Label>
        <Input id="mcp-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="mcp-headers">Headers</Label>
        <Textarea
          id="mcp-headers"
          value={headers}
          onChange={(e) => setHeaders(e.target.value)}
          placeholder={
            server?.header_names.length
              ? `Current: ${server.header_names.join(', ')}. Values are never shown; entering headers replaces all of them.`
              : 'One per line, e.g. Authorization: Bearer …'
          }
          className="font-mono text-xs"
          rows={3}
        />
      </div>
      <div className="flex items-center gap-2">
        <Switch id="mcp-enabled" checked={enabled} onCheckedChange={setEnabled} />
        <Label htmlFor="mcp-enabled" className="font-normal">
          Enabled
        </Label>
      </div>
      <FormError error={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!valid || create.isPending || update.isPending}>
          {server ? 'Save' : 'Register'}
        </Button>
      </DialogFooter>
    </form>
  )
}
