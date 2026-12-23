import { useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { MoreHorizontal, Plus } from 'lucide-react'
import { useForm, useWatch, Controller, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/field'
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
  useGatewayFeatures,
  useGwUpstreamModels,
  useUpdateModel,
} from '@/api/gateways'
import type { GwEndpoint, GwModel, GwModelPatch } from '@/api/gateway-types'
import { formatNumber } from '@/lib/format'
import { FormError } from './gateway-common'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { diffFields, modelCapabilities, unitPriceLabel } from './gateway-utils'
import { defaultModelValues, modelFormSchema, modelPayload, type ModelFormValues } from './gateway-forms'
import { CapabilityBadges, CapabilityToggle } from './capability-controls'

const price = (v: number | null) => (v == null ? '—' : `$${formatNumber(v, 4)}`)

export function GatewayModelsPage() {
  const { gateway } = useParams({ from: '/g/$gateway' })
  const models = useGwModels(gateway)
  const endpoints = useGwEndpoints(gateway)
  const keys = useGwKeys(gateway)
  const update = useUpdateModel(gateway)
  const del = useDeleteModel(gateway)
  const { media } = useGatewayFeatures(gateway)
  const columns = media ? 11 : 9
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
                {media && <TableHead>Capabilities</TableHead>}
                <TableHead className="text-right">Context</TableHead>
                <TableHead className="text-right">Input $/Mtok</TableHead>
                <TableHead className="text-right">Output $/Mtok</TableHead>
                {media && <TableHead className="text-right">Unit price</TableHead>}
                <TableHead>Created</TableHead>
                <TableHead>Enabled</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {models.data?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={columns} className="text-muted-foreground h-20 text-center">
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
              {models.data?.map((m) => {
                // Token prices only apply to chat; media-only models show a dash.
                const chat = !media || modelCapabilities(m).includes('chat')
                return (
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
                    {media && (
                      <TableCell>
                        <CapabilityBadges capabilities={modelCapabilities(m)} />
                      </TableCell>
                    )}
                    <TableCell className="text-right tabular-nums">{chat ? formatNumber(m.context_window, 0) : '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{chat ? price(m.input_price_per_mtok) : '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{chat ? price(m.output_price_per_mtok) : '—'}</TableCell>
                    {media && <TableCell className="text-right text-sm tabular-nums">{unitPriceLabel(m) ?? '—'}</TableCell>}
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
                )
              })}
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
              media={media}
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
  media,
  onDone,
}: {
  gateway: string
  model: GwModel | null
  endpoints: GwEndpoint[]
  /** The gateway supports capabilities and unit prices (0.2.0). */
  media: boolean
  onDone: () => void
}) {
  const create = useCreateModel(gateway)
  const update = useUpdateModel(gateway)
  const form = useForm<ModelFormValues>({
    resolver: zodResolver(modelFormSchema) as unknown as Resolver<ModelFormValues>,
    defaultValues: defaultModelValues(model, endpoints),
    mode: 'onTouched',
  })
  const { register, control, handleSubmit, formState } = form
  const { errors } = formState
  const endpointId = useWatch({ control, name: 'endpoint_id' })
  // Suggest upstream names from what the endpoint serves.
  const upstreamModels = useGwUpstreamModels(gateway, endpointId ? Number(endpointId) : null)
  const suggestions = upstreamModels.data ?? []
  const error = create.error ?? update.error
  const capabilities = useWatch({ control, name: 'capabilities' })
  // Without capability support every model is a chat model.
  const has = (c: 'chat' | 'image' | 'speech') => (media ? capabilities.includes(c) : c === 'chat')

  const submit = handleSubmit((values) => {
    const payload = modelPayload(values, media)
    if (!model) {
      create.mutate(payload, {
        // Create toasts live at the call site (the hook is shared with flows
        // that must stay quiet); update toasts come from the hook.
        onSuccess: (m) => {
          toast.success(`Published ${m.public_name}`)
          onDone()
        },
      })
      return
    }
    // Compare against canonical capabilities so a server-side order difference isn't a change.
    const before = { ...model, capabilities: modelCapabilities(model) }
    const patch = diffFields<GwModelPatch>(before as GwModelPatch, payload)
    if (Object.keys(patch).length === 0) return onDone()
    update.mutate({ id: model.id, name: model.public_name, patch }, { onSuccess: onDone })
  })

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
      noValidate
    >
      <DialogHeader>
        <DialogTitle>{model ? `Edit ${model.public_name}` : 'Publish a model'}</DialogTitle>
        <DialogDescription>
          The public name is what clients send as <span className="font-mono">model</span>; it can be an alias.
        </DialogDescription>
      </DialogHeader>
      <Field label="Public name" error={errors.public_name?.message}>
        <Input id="m-public" {...register('public_name')} className="font-mono text-sm" autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Endpoint" error={errors.endpoint_id?.message}>
          <Controller
            control={control}
            name="endpoint_id"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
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
            )}
          />
        </Field>
        <Field label="Upstream model" error={errors.upstream_name?.message}>
          <Input
            id="m-upstream"
            list="m-upstream-list"
            {...register('upstream_name')}
            className="font-mono text-sm"
            placeholder={upstreamModels.isFetching ? 'Querying endpoint…' : ''}
          />
          <datalist id="m-upstream-list">
            {suggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Field>
      </div>
      {media && (
        <Field
          label="Capabilities"
          error={errors.capabilities?.message}
          hint="Chat: /v1/responses · Image: /v1/images/* · Speech: /v1/audio/speech"
        >
          <Controller
            control={control}
            name="capabilities"
            render={({ field }) => (
              <CapabilityToggle value={field.value} onChange={field.onChange} invalid={!!errors.capabilities} />
            )}
          />
        </Field>
      )}
      {has('chat') && (
        <div className="grid grid-cols-3 gap-4">
          <Field label="Context window" error={errors.context_window?.message}>
            <Input
              id="m-ctx"
              inputMode="numeric"
              {...register('context_window')}
              placeholder="—"
              aria-invalid={!!errors.context_window}
            />
          </Field>
          <Field label="Input $/Mtok" error={errors.input_price?.message}>
            <Input
              id="m-in"
              inputMode="decimal"
              {...register('input_price')}
              placeholder="—"
              aria-invalid={!!errors.input_price}
            />
          </Field>
          <Field label="Output $/Mtok" error={errors.output_price?.message}>
            <Input
              id="m-out"
              inputMode="decimal"
              {...register('output_price')}
              placeholder="—"
              aria-invalid={!!errors.output_price}
            />
          </Field>
        </div>
      )}
      {(has('image') || has('speech')) && (
        <div className="grid grid-cols-3 gap-4">
          {has('image') && (
            <Field label="$ per image" error={errors.image_price?.message}>
              <Input
                id="m-img"
                inputMode="decimal"
                {...register('image_price')}
                placeholder="—"
                aria-invalid={!!errors.image_price}
              />
            </Field>
          )}
          {has('speech') && (
            <Field label="$ per audio second" error={errors.audio_price?.message}>
              <Input
                id="m-audio"
                inputMode="decimal"
                {...register('audio_price')}
                placeholder="—"
                aria-invalid={!!errors.audio_price}
              />
            </Field>
          )}
        </div>
      )}
      <div className="flex items-center gap-2">
        <Controller
          control={control}
          name="enabled"
          render={({ field }) => <Switch id="m-enabled" checked={field.value} onCheckedChange={field.onChange} />}
        />
        <Label htmlFor="m-enabled" className="font-normal">
          Enabled
        </Label>
      </div>
      <FormError error={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={create.isPending || update.isPending}>
          {model ? 'Save' : 'Publish'}
        </Button>
      </DialogFooter>
    </form>
  )
}
