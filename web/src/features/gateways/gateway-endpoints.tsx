import { useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { ChevronDown, MoreHorizontal, Plus, Radar } from 'lucide-react'
import { useForm, useWatch, Controller, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CopyButton, ErrorState, Mono, RelativeTime } from '@/components/common'
import { PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import {
  useCreateEndpoint,
  useCreateModel,
  useDeleteEndpoint,
  useDiscover,
  useGatewayFeatures,
  useGwEndpoints,
  useGwModels,
  useUpdateEndpoint,
} from '@/api/gateways'
import type { GwCapability, GwDiscoverOut, GwEndpoint, GwEndpointPatch } from '@/api/gateway-types'
import { CapabilityToggle } from './capability-controls'
import { FormError, LoopbackWarning } from './gateway-common'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { ExposeInstanceDialog } from './expose-instance-dialog'
import { useExposableInstances } from './use-fleet-instances'
import { isLoopback, linkEndpoints, parseHeaders, parseOptionalNumber } from './gateway-utils'
import { defaultEndpointValues, endpointFormSchema, URL_PATTERN, type EndpointFormValues } from './gateway-forms'

export function GatewayEndpointsPage() {
  const { gateway } = useParams({ from: '/g/$gateway' })
  const endpoints = useGwEndpoints(gateway)
  const models = useGwModels(gateway)
  const { withEndpoint } = useExposableInstances()
  const update = useUpdateEndpoint(gateway)
  const [exposing, setExposing] = useState(false)
  const [editing, setEditing] = useState<GwEndpoint | 'new' | null>(null)
  const [discovering, setDiscovering] = useState<GwEndpoint | null>(null)
  const [deleting, setDeleting] = useState<GwEndpoint | null>(null)

  const links = linkEndpoints(endpoints.data ?? [], withEndpoint)
  const modelCount = (id: number) => (models.data ?? []).filter((m) => m.backend_id === id).length

  return (
    <>
      <PageHeader
        title="Endpoints"
        description="Upstream inference servers this gateway routes to. Running vLLM instances can be exposed directly."
        actions={
          <div className="flex">
            <Button className="rounded-r-none" onClick={() => setExposing(true)}>
              <Plus /> Expose instance
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button className="rounded-l-none border-l-0 px-2" aria-label="More ways to add">
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEditing('new')}>Add custom endpoint…</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />
      {endpoints.error && <ErrorState error={endpoints.error} className="mb-4" />}
      {endpoints.isPending ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Base URL</TableHead>
                <TableHead>Instance</TableHead>
                <TableHead className="text-right">Models</TableHead>
                <TableHead>Auth</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Enabled</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {endpoints.data?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-muted-foreground h-20 text-center">
                    No endpoints. Expose a running instance to publish its models.
                  </TableCell>
                </TableRow>
              )}
              {endpoints.data?.map((e) => {
                const link = links.get(e.id)
                return (
                  <TableRow key={e.id} className={e.enabled ? undefined : 'opacity-60'}>
                    <TableCell className="font-medium">{e.name}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1">
                        <Mono>{e.base_url}</Mono>
                        <CopyButton value={e.base_url} label="Copy URL" />
                        {isLoopback(e.base_url) && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Badge variant="outline" className="border-amber-500/50 text-amber-600 dark:text-amber-400">
                                loopback
                              </Badge>
                            </TooltipTrigger>
                            <TooltipContent>Only reachable from the same host</TooltipContent>
                          </Tooltip>
                        )}
                      </span>
                    </TableCell>
                    <TableCell>
                      {link ? (
                        <span className="inline-flex items-center gap-2">
                          <Link
                            to="/b/$backend/instances/$ref"
                            params={{ backend: link.backend.id, ref: link.instance.name }}
                            className="hover:underline"
                          >
                            {link.instance.name}
                            <span className="text-muted-foreground"> · {link.backend.name}</span>
                          </Link>
                          <StatusBadge status={link.instance.status} />
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <Link to="/g/$gateway/models" params={{ gateway }} className="hover:underline">
                        {modelCount(e.id)}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm">
                      {e.has_api_key || e.header_names.length ? (
                        <span className="text-muted-foreground">
                          {[e.has_api_key && 'API key', ...e.header_names].filter(Boolean).join(', ')}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">none</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      <RelativeTime iso={e.created_at} />
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={e.enabled}
                        aria-label={e.enabled ? `Disable ${e.name}` : `Enable ${e.name}`}
                        disabled={update.isPending}
                        onCheckedChange={(enabled) =>
                          update.mutate(
                            { id: e.id, name: e.name, patch: { enabled } },
                            // Row toggle: report failure by toast (no inline surface).
                            { onError: (err) => toast.error(`Failed to update ${e.name}`, { description: err.message }) },
                          )
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${e.name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setDiscovering(e)}>
                            <Radar /> Discover models…
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setEditing(e)}>Edit…</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(e)}>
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
      <ExposeInstanceDialog open={exposing} onOpenChange={setExposing} gateway={gateway} />
      <EndpointFormDialog gateway={gateway} target={editing} onClose={() => setEditing(null)} />
      <DiscoverDialog gateway={gateway} endpoint={discovering} onClose={() => setDiscovering(null)} />
      <DeleteEndpointDialog
        gateway={gateway}
        endpoint={deleting}
        models={deleting ? modelCount(deleting.id) : 0}
        onClose={() => setDeleting(null)}
      />
    </>
  )
}

function DeleteEndpointDialog({
  gateway,
  endpoint,
  models,
  onClose,
}: {
  gateway: string
  endpoint: GwEndpoint | null
  models: number
  onClose: () => void
}) {
  const del = useDeleteEndpoint(gateway)
  return (
    <ConfirmDialog
      open={!!endpoint}
      title={`Delete ${endpoint?.name}?`}
      confirmLabel="Delete"
      pending={del.isPending}
      onClose={onClose}
      onConfirm={() => endpoint && del.mutate({ id: endpoint.id, name: endpoint.name }, { onSuccess: onClose })}
    >
      <p>
        The gateway stops routing to <span className="font-mono">{endpoint?.base_url}</span>.
        {models > 0 && ` Its ${models} published model${models === 1 ? '' : 's'} are deleted too, and keys granted them by name lose access.`}
      </p>
      <p>The upstream server itself is not touched.</p>
    </ConfirmDialog>
  )
}

/** Create a custom endpoint, or edit one. Secrets are write-only: blank means "keep". */
function EndpointFormDialog({
  gateway,
  target,
  onClose,
}: {
  gateway: string
  target: GwEndpoint | 'new' | null
  onClose: () => void
}) {
  const editing = target && target !== 'new' ? target : null
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {target && <EndpointForm key={editing?.id ?? 'new'} gateway={gateway} endpoint={editing} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function EndpointForm({
  gateway,
  endpoint,
  onDone,
}: {
  gateway: string
  endpoint: GwEndpoint | null
  onDone: () => void
}) {
  const create = useCreateEndpoint(gateway)
  const update = useUpdateEndpoint(gateway)
  const form = useForm<EndpointFormValues>({
    resolver: zodResolver(endpointFormSchema) as unknown as Resolver<EndpointFormValues>,
    defaultValues: defaultEndpointValues(endpoint),
    mode: 'onTouched',
  })
  const { register, control, handleSubmit, formState } = form
  const { errors } = formState
  const base_url = useWatch({ control, name: 'base_url' })
  const error = create.error ?? update.error

  const submit = handleSubmit((values) => {
    const parsedHeaders = parseHeaders(values.headers)
    if (!endpoint) {
      create.mutate(
        {
          name: values.name.trim(),
          base_url: values.base_url.trim(),
          kind: 'openai_compat',
          api_key: values.api_key.trim() || null,
          headers: parsedHeaders,
          timeout_seconds: parseOptionalNumber(values.timeout) ?? null,
          enabled: values.enabled,
        },
        {
          onSuccess: (e) => {
            toast.success(`Added ${e.name}`, { description: 'Use “Discover models” to publish what it serves.' })
            onDone()
          },
        },
      )
      return
    }
    const patch: GwEndpointPatch = {}
    if (values.name.trim() !== endpoint.name) patch.name = values.name.trim()
    if (values.base_url.trim() !== endpoint.base_url) patch.base_url = values.base_url.trim()
    if (values.api_key.trim()) patch.api_key = values.api_key.trim()
    if (parsedHeaders) patch.headers = parsedHeaders
    if ((parseOptionalNumber(values.timeout) ?? null) !== endpoint.timeout_seconds)
      patch.timeout_seconds = parseOptionalNumber(values.timeout) ?? null
    if (values.enabled !== endpoint.enabled) patch.enabled = values.enabled
    if (Object.keys(patch).length === 0) return onDone()
    update.mutate({ id: endpoint.id, name: endpoint.name, patch }, { onSuccess: onDone })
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
        <DialogTitle>{endpoint ? `Edit ${endpoint.name}` : 'Add custom endpoint'}</DialogTitle>
        <DialogDescription>
          {endpoint
            ? 'Secrets are never shown. Leave them blank to keep the current values.'
            : 'Any OpenAI-compatible server. To publish an electric_castle instance, use “Expose instance” instead.'}
        </DialogDescription>
      </DialogHeader>
      <Field label="Name" error={errors.name?.message}>
        <Input id="ep-name" {...register('name')} autoFocus />
      </Field>
      <Field label="Base URL" error={errors.base_url?.message}>
        <Input
          id="ep-url"
          {...register('base_url')}
          placeholder="https://host:8000/v1"
          className="font-mono text-sm"
          aria-invalid={!!errors.base_url}
        />
        {URL_PATTERN.test(base_url.trim()) && isLoopback(base_url) && <LoopbackWarning url={base_url.trim()} />}
      </Field>
      <Field label="API key">
        <Input
          id="ep-key"
          type="password"
          autoComplete="off"
          {...register('api_key')}
          placeholder={endpoint?.has_api_key ? 'Set (leave blank to keep)' : 'None'}
        />
      </Field>
      <Field label="Extra headers">
        <Textarea
          id="ep-headers"
          {...register('headers')}
          placeholder={
            endpoint?.header_names.length
              ? `Current: ${endpoint.header_names.join(', ')}. Entering headers replaces all of them.`
              : 'One per line, e.g. X-Org: research'
          }
          className="font-mono text-xs"
          rows={3}
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Timeout (s)" error={errors.timeout?.message}>
          <Input
            id="ep-timeout"
            inputMode="decimal"
            {...register('timeout')}
            placeholder="Gateway default"
            aria-invalid={!!errors.timeout}
          />
        </Field>
        <div className="flex items-end gap-2 pb-2">
          <Controller
            control={control}
            name="enabled"
            render={({ field }) => <Switch id="ep-enabled" checked={field.value} onCheckedChange={field.onChange} />}
          />
          <Label htmlFor="ep-enabled" className="font-normal">
            Enabled
          </Label>
        </div>
      </div>
      <FormError error={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={create.isPending || update.isPending}>
          {endpoint ? 'Save' : 'Add endpoint'}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** List what the upstream serves, then publish the selected models. */
function DiscoverDialog({
  gateway,
  endpoint,
  onClose,
}: {
  gateway: string
  endpoint: GwEndpoint | null
  onClose: () => void
}) {
  return (
    <Dialog open={!!endpoint} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {endpoint && <DiscoverBody key={endpoint.id} gateway={gateway} endpoint={endpoint} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function DiscoverBody({ gateway, endpoint, onDone }: { gateway: string; endpoint: GwEndpoint; onDone: () => void }) {
  const { media } = useGatewayFeatures(gateway)
  const [capabilities, setCapabilities] = useState<GwCapability[]>(['chat'])
  const discover = useDiscover(gateway)
  const createModel = useCreateModel(gateway)
  const models = useGwModels(gateway)
  const [result, setResult] = useState<GwDiscoverOut | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [prefix, setPrefix] = useState('')
  const [publishing, setPublishing] = useState(false)
  const published = new Set(
    (models.data ?? []).filter((m) => m.backend_id === endpoint.id).map((m) => m.upstream_name),
  )

  const run = () =>
    discover.mutate(
      { id: endpoint.id, body: { publish: false, prefix: '' } },
      {
        onSuccess: (r) => {
          setResult(r)
          setPicked(new Set(r.upstream_models.filter((m) => !published.has(m))))
        },
      },
    )

  const publish = async () => {
    setPublishing(true)
    const done: string[] = []
    try {
      for (const upstream of picked) {
        const m = await createModel.mutateAsync({
          public_name: `${prefix}${upstream}`,
          backend_id: endpoint.id,
          upstream_name: upstream,
          enabled: true,
          ...(media ? { capabilities } : {}),
        })
        done.push(m.public_name)
      }
      toast.success(`Published ${done.length} model${done.length === 1 ? '' : 's'}`, { description: done.join(', ') })
      onDone()
    } catch (e) {
      toast.error('Publishing failed', {
        description: `${(e as Error).message}${done.length ? ` (published: ${done.join(', ')})` : ''}`,
      })
    } finally {
      setPublishing(false)
    }
  }

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>Discover models on {endpoint.name}</DialogTitle>
        <DialogDescription>
          Asks <span className="font-mono">{endpoint.base_url}</span> which models it serves.
        </DialogDescription>
      </DialogHeader>
      {!result ? (
        <Button onClick={run} disabled={discover.isPending}>
          <Radar /> {discover.isPending ? 'Querying upstream…' : 'Query upstream'}
        </Button>
      ) : result.upstream_models.length === 0 ? (
        <p className="text-muted-foreground text-sm">The upstream reports no models.</p>
      ) : (
        <>
          <ul className="max-h-60 space-y-1 overflow-auto rounded-md border p-2">
            {result.upstream_models.map((m) => {
              const already = published.has(m)
              return (
                <li key={m}>
                  <label className="hover:bg-muted flex cursor-pointer items-center gap-2 rounded px-2 py-1.5">
                    <Checkbox
                      checked={picked.has(m)}
                      disabled={already}
                      onCheckedChange={(c) => {
                        const next = new Set(picked)
                        if (c) next.add(m)
                        else next.delete(m)
                        setPicked(next)
                      }}
                    />
                    <span className="font-mono text-xs">{m}</span>
                    {already && <Badge variant="secondary">published</Badge>}
                  </label>
                </li>
              )
            })}
          </ul>
          <div className="space-y-1.5">
            <Label htmlFor="disc-prefix">Public name prefix</Label>
            <Input id="disc-prefix" value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="Optional" />
          </div>
          {media && (
            <div className="space-y-1.5">
              <Label>Capabilities</Label>
              <CapabilityToggle value={capabilities} onChange={setCapabilities} invalid={!capabilities.length} />
              <p className="text-muted-foreground text-xs">Applied to every model published now. Editable per model later.</p>
            </div>
          )}
        </>
      )}
      <FormError error={discover.error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Close
        </Button>
        {result && result.upstream_models.length > 0 && (
          <Button
            onClick={() => void publish()}
            disabled={picked.size === 0 || publishing || (media && !capabilities.length)}
          >
            {publishing ? 'Publishing…' : `Publish ${picked.size}`}
          </Button>
        )}
      </DialogFooter>
    </div>
  )
}
