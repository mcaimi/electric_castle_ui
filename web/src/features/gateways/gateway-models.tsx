import { useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { MoreHorizontal, Plus } from 'lucide-react'
import { toast } from 'sonner'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CopyButton, ErrorState, Mono, RelativeTime } from '@/components/common'
import { PageHeader } from '@/components/page-header'
import {
  useCreateModel,
  useDeleteModel,
  useGwEndpoints,
  useGwKeys,
  useGwModels,
  useGwUpstreamModels,
  useUpdateModel,
} from '@/api/gateways'
import type { GwEndpoint, GwModel, GwModelPatch } from '@/api/gateway-types'
import { formatNumber } from '@/lib/format'
import { FormError } from './gateway-common'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { diffFields, parseOptionalNumber } from './gateway-utils'

const price = (v: number | null) => (v == null ? '—' : `$${formatNumber(v, 4)}`)

export function GatewayModelsPage() {
  const { gateway } = useParams({ from: '/g/$gateway' })
  const models = useGwModels(gateway)
  const endpoints = useGwEndpoints(gateway)
  const keys = useGwKeys(gateway)
  const update = useUpdateModel(gateway)
  const del = useDeleteModel(gateway)
  const [editing, setEditing] = useState<GwModel | 'new' | null>(null)
  const [deleting, setDeleting] = useState<GwModel | null>(null)
  const endpointOf = (id: number) => endpoints.data?.find((e) => e.id === id)
  const grantedTo = (name: string) =>
    (keys.data ?? []).filter((k) => !k.allow_all_models && k.models.includes(name)).length

  return (
    <>
      <PageHeader
        title="Models"
        description="Public model names clients request, each routed to a model on an endpoint."
        actions={
          <Button onClick={() => setEditing('new')} disabled={!endpoints.data?.length}>
            <Plus /> Publish model
          </Button>
        }
      />
      {models.error && <ErrorState error={models.error} className="mb-4" />}
      {models.isPending ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Public name</TableHead>
                <TableHead>Endpoint</TableHead>
                <TableHead>Upstream model</TableHead>
                <TableHead className="text-right">Context</TableHead>
                <TableHead className="text-right">Input $/Mtok</TableHead>
                <TableHead className="text-right">Output $/Mtok</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Enabled</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {models.data?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="text-muted-foreground h-20 text-center">
                    No published models.{' '}
                    {endpoints.data?.length ? (
                      'Publish one, or discover them from an endpoint.'
                    ) : (
                      <Link to="/g/$gateway/endpoints" params={{ gateway }} className="underline">
                        Add an endpoint first.
                      </Link>
                    )}
                  </TableCell>
                </TableRow>
              )}
              {models.data?.map((m) => (
                <TableRow key={m.id} className={m.enabled ? undefined : 'opacity-60'}>
                  <TableCell>
                    <span className="inline-flex items-center gap-1">
                      <Mono className="font-medium">{m.public_name}</Mono>
                      <CopyButton value={m.public_name} label="Copy name" />
                    </span>
                  </TableCell>
                  <TableCell>
                    <Link to="/g/$gateway/endpoints" params={{ gateway }} className="hover:underline">
                      {endpointOf(m.backend_id)?.name ?? `#${m.backend_id}`}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Mono>{m.upstream_name}</Mono>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(m.context_window, 0)}</TableCell>
                  <TableCell className="text-right tabular-nums">{price(m.input_price_per_mtok)}</TableCell>
                  <TableCell className="text-right tabular-nums">{price(m.output_price_per_mtok)}</TableCell>
                  <TableCell className="text-sm">
                    <RelativeTime iso={m.created_at} />
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={m.enabled}
                      aria-label={m.enabled ? `Disable ${m.public_name}` : `Enable ${m.public_name}`}
                      disabled={update.isPending}
                      onCheckedChange={(enabled) =>
                        update.mutate(
                          { id: m.id, name: m.public_name, patch: { enabled } },
                          // Row toggle: report failure by toast (no inline surface).
                          { onError: (err) => toast.error(`Failed to update ${m.public_name}`, { description: err.message }) },
                        )
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${m.public_name}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link to="/g/$gateway/usage" params={{ gateway }} search={{ model: m.public_name }}>
                            Usage
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setEditing(m)}>Edit…</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(m)}>
                          Delete…
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          {editing && (
            <ModelForm
              key={editing === 'new' ? 'new' : editing.id}
              gateway={gateway}
              model={editing === 'new' ? null : editing}
              endpoints={endpoints.data ?? []}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.public_name}?`}
        confirmLabel="Delete"
        pending={del.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          deleting && del.mutate({ id: deleting.id, name: deleting.public_name }, { onSuccess: () => setDeleting(null) })
        }
      >
        <p>Clients can no longer request this model name. Usage history is kept.</p>
        {deleting && grantedTo(deleting.public_name) > 0 && (
          <p>
            {grantedTo(deleting.public_name)} API key(s) are granted this model by name and lose access to it.
          </p>
        )}
      </ConfirmDialog>
    </>
  )
}

function ModelForm({
  gateway,
  model,
  endpoints,
  onDone,
}: {
  gateway: string
  model: GwModel | null
  endpoints: GwEndpoint[]
  onDone: () => void
}) {
  const create = useCreateModel(gateway)
  const update = useUpdateModel(gateway)
  const [publicName, setPublicName] = useState(model?.public_name ?? '')
  const [endpointId, setEndpointId] = useState<string>(String(model?.backend_id ?? endpoints[0]?.id ?? ''))
  const [upstream, setUpstream] = useState(model?.upstream_name ?? '')
  const [context, setContext] = useState(model?.context_window?.toString() ?? '')
  const [inPrice, setInPrice] = useState(model?.input_price_per_mtok?.toString() ?? '')
  const [outPrice, setOutPrice] = useState(model?.output_price_per_mtok?.toString() ?? '')
  const [enabled, setEnabled] = useState(model?.enabled ?? true)
  // Suggest upstream names from what the endpoint serves.
  const upstreamModels = useGwUpstreamModels(gateway, endpointId ? Number(endpointId) : null)
  const suggestions = upstreamModels.data ?? []

  const ctx = parseOptionalNumber(context, true)
  const pin = parseOptionalNumber(inPrice)
  const pout = parseOptionalNumber(outPrice)
  const valid =
    publicName.trim() && endpointId && upstream.trim() && ctx !== undefined && pin !== undefined && pout !== undefined
  const error = create.error ?? update.error

  const submit = () => {
    if (!valid) return
    const values = {
      public_name: publicName.trim(),
      backend_id: Number(endpointId),
      upstream_name: upstream.trim(),
      context_window: ctx ?? null,
      input_price_per_mtok: pin ?? null,
      output_price_per_mtok: pout ?? null,
      enabled,
    }
    if (!model) {
      create.mutate(values, {
        // Create toasts live at the call site (the hook is shared with flows
        // that must stay quiet); update toasts come from the hook.
        onSuccess: (m) => {
          toast.success(`Published ${m.public_name}`)
          onDone()
        },
      })
      return
    }
    const patch = diffFields<GwModelPatch>(model, values)
    if (Object.keys(patch).length === 0) return onDone()
    update.mutate({ id: model.id, name: model.public_name, patch }, { onSuccess: onDone })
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
        <DialogTitle>{model ? `Edit ${model.public_name}` : 'Publish a model'}</DialogTitle>
        <DialogDescription>
          The public name is what clients send as <span className="font-mono">model</span>; it can be an alias.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <Label htmlFor="m-public">Public name</Label>
        <Input id="m-public" value={publicName} onChange={(e) => setPublicName(e.target.value)} className="font-mono text-sm" autoFocus />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Endpoint</Label>
          <Select value={endpointId} onValueChange={setEndpointId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select an endpoint" />
            </SelectTrigger>
            <SelectContent>
              {endpoints.map((e) => (
                <SelectItem key={e.id} value={String(e.id)}>
                  {e.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="m-upstream">Upstream model</Label>
          <Input
            id="m-upstream"
            list="m-upstream-list"
            value={upstream}
            onChange={(e) => setUpstream(e.target.value)}
            className="font-mono text-sm"
            placeholder={upstreamModels.isFetching ? 'Querying endpoint…' : ''}
          />
          <datalist id="m-upstream-list">
            {suggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="m-ctx">Context window</Label>
          <Input id="m-ctx" inputMode="numeric" value={context} onChange={(e) => setContext(e.target.value)} placeholder="—" aria-invalid={ctx === undefined} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="m-in">Input $/Mtok</Label>
          <Input id="m-in" inputMode="decimal" value={inPrice} onChange={(e) => setInPrice(e.target.value)} placeholder="—" aria-invalid={pin === undefined} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="m-out">Output $/Mtok</Label>
          <Input id="m-out" inputMode="decimal" value={outPrice} onChange={(e) => setOutPrice(e.target.value)} placeholder="—" aria-invalid={pout === undefined} />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="m-enabled" checked={enabled} onCheckedChange={setEnabled} />
        <Label htmlFor="m-enabled" className="font-normal">
          Enabled
        </Label>
      </div>
      <FormError error={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!valid || create.isPending || update.isPending}>
          {model ? 'Save' : 'Publish'}
        </Button>
      </DialogFooter>
    </form>
  )
}
