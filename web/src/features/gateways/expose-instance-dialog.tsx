import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { KeyValues, Mono } from '@/components/common'
import { StatusBadge } from '@/components/status-badge'
import {
  isUsable,
  useCreateEndpoint,
  useCreateModel,
  useDiscover,
  useGateways,
  useGwEndpoints,
} from '@/api/gateways'
import { cn } from '@/lib/utils'
import { FormError, LoopbackWarning } from './gateway-common'
import { useExposableInstances } from './use-fleet-instances'
import {
  defaultEndpointName,
  exposedUrls,
  isLoopback,
  normalizeEndpoint,
  type ExposableInstance,
} from './gateway-utils'

const optionValue = (e: ExposableInstance) => `${e.backend.id}/${e.instance.id}`

type PublishMode = 'discover' | 'single'

/**
 * Register a running electric_castle instance as a gateway endpoint and publish its models.
 * The base URL always comes from the selected instance; it is never typed in.
 */
export function ExposeInstanceDialog({
  open,
  onOpenChange,
  gateway: fixedGateway,
  preselect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Omit to let the user pick the gateway. */
  gateway?: string
  /** `<backendId>/<instanceId>` to select when the dialog opens. */
  preselect?: string
}) {
  const { data: gateways } = useGateways()
  const usableGateways = (gateways ?? []).filter(isUsable)
  const [pickedGateway, setPickedGateway] = useState<string>('')
  const gateway = fixedGateway ?? (pickedGateway || usableGateways[0]?.id || '')

  const { instances, isPending, failedBackends } = useExposableInstances()
  const endpoints = useGwEndpoints(gateway, open && !!gateway)
  const exposed = exposedUrls(endpoints.data)

  const [picked, setPicked] = useState<string>('')
  // Typed values; null means "use the default derived from the selected instance".
  const [nameInput, setNameInput] = useState<string | null>(null)
  const [publicNameInput, setPublicNameInput] = useState<string | null>(null)
  const [mode, setMode] = useState<PublishMode>('discover')
  const [prefix, setPrefix] = useState('')

  const createEndpoint = useCreateEndpoint(gateway)
  const discover = useDiscover(gateway)
  const createModel = useCreateModel(gateway)
  const pending = createEndpoint.isPending || discover.isPending || createModel.isPending
  const error = createEndpoint.error ?? discover.error ?? createModel.error

  // The preselection applies once the instance list has it, until the user picks another.
  const selected = picked || (preselect && instances.some((e) => optionValue(e) === preselect) ? preselect : '')
  const choice = instances.find((e) => optionValue(e) === selected)
  const alreadyExposed = choice ? exposed.has(normalizeEndpoint(choice.endpoint)) : false
  const name = nameInput ?? (choice ? defaultEndpointName(choice.backend.id, choice.instance.name) : '')
  const publicName =
    publicNameInput ?? (choice ? (choice.instance.spec.served_model_name ?? choice.instance.spec.model) : '')

  const select = (value: string) => {
    setPicked(value)
    setPublicNameInput(null)
  }

  const reset = () => {
    setPicked('')
    setNameInput(null)
    setPublicNameInput(null)
    setMode('discover')
    setPrefix('')
    createEndpoint.reset()
    discover.reset()
    createModel.reset()
  }

  const close = () => {
    onOpenChange(false)
    setTimeout(reset, 200)
  }

  const submit = async () => {
    if (!choice || !name.trim()) return
    const endpoint = await createEndpoint.mutateAsync({
      name: name.trim(),
      base_url: choice.endpoint,
      kind: 'openai_compat',
      enabled: true,
    })
    try {
      if (mode === 'discover') {
        const r = await discover.mutateAsync({ id: endpoint.id, body: { publish: true, prefix: prefix.trim() } })
        toast.success(`Exposed ${choice.instance.name}`, {
          description: r.published.length
            ? `Published ${r.published.join(', ')}`
            : `No new models published (upstream: ${r.upstream_models.join(', ') || 'none'})`,
        })
      } else {
        const m = await createModel.mutateAsync({
          public_name: publicName.trim(),
          backend_id: endpoint.id,
          upstream_name: choice.instance.spec.served_model_name ?? choice.instance.spec.model,
          enabled: true,
        })
        toast.success(`Exposed ${choice.instance.name}`, { description: `Published ${m.public_name}` })
      }
      close()
    } catch (e) {
      toast.error(`Endpoint ${endpoint.name} was created, but publishing its models failed`, {
        description: (e as Error).message,
      })
      close()
    }
  }

  const byBackend = new Map<string, ExposableInstance[]>()
  for (const e of instances) byBackend.set(e.backend.id, [...(byBackend.get(e.backend.id) ?? []), e])

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent className="sm:max-w-lg">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void submit().catch(() => undefined)
          }}
        >
          <DialogHeader>
            <DialogTitle>Expose an instance</DialogTitle>
            <DialogDescription>
              Publish a running vLLM instance through the gateway. Its endpoint is registered as-is.
            </DialogDescription>
          </DialogHeader>

          {!fixedGateway && (
            <div className="space-y-1.5">
              <Label>Gateway</Label>
              <Select value={gateway} onValueChange={setPickedGateway}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="No usable gateway" />
                </SelectTrigger>
                <SelectContent>
                  {usableGateways.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Instance</Label>
            <Select value={selected} onValueChange={select} disabled={instances.length === 0}>
              <SelectTrigger className="w-full">
                <SelectValue
                  placeholder={
                    isPending ? 'Discovering instances…' : instances.length ? 'Select a running instance' : 'No running instances'
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {[...byBackend.entries()].map(([backendId, items]) => (
                  <SelectGroup key={backendId}>
                    <SelectLabel>{items[0]!.backend.name}</SelectLabel>
                    {items.map((e) => {
                      const taken = exposed.has(normalizeEndpoint(e.endpoint))
                      return (
                        <SelectItem key={optionValue(e)} value={optionValue(e)} disabled={taken}>
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="font-medium">{e.instance.name}</span>
                            <span className="text-muted-foreground truncate font-mono text-xs">
                              {e.instance.spec.model}
                            </span>
                            {taken && <span className="text-muted-foreground text-xs">· already exposed</span>}
                          </span>
                        </SelectItem>
                      )
                    })}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
            {failedBackends.length > 0 && (
              <p className="text-muted-foreground text-xs">Not listed (unreachable): {failedBackends.join(', ')}</p>
            )}
          </div>

          {choice && (
            <div className="bg-muted/40 space-y-3 rounded-md border p-3">
              <KeyValues
                items={[
                  ['Backend', choice.backend.name],
                  ['Status', <StatusBadge status={choice.instance.status} />],
                  ['Model', <Mono>{choice.instance.spec.model}</Mono>],
                  ['Endpoint', <Mono>{choice.endpoint}</Mono>],
                ]}
              />
              {isLoopback(choice.endpoint) && <LoopbackWarning url={choice.endpoint} />}
              {alreadyExposed && (
                <p className="text-destructive text-sm">This endpoint is already registered on the gateway.</p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="expose-name">Endpoint name</Label>
            <Input
              id="expose-name"
              value={name}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="backend-instance"
            />
          </div>

          <div className="space-y-2">
            <Label>Publish</Label>
            <RadioGroup value={mode} onValueChange={(v) => setMode(v as PublishMode)} className="gap-2">
              {(
                [
                  ['discover', 'Discovered models', 'Publish every model the instance serves, optionally prefixed.'],
                  ['single', 'One model, explicit name', 'Publish the instance model under a public name.'],
                ] as const
              ).map(([value, title, help]) => (
                <label
                  key={value}
                  htmlFor={`publish-${value}`}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-md border p-3',
                    mode === value && 'border-primary bg-primary/5',
                  )}
                >
                  <RadioGroupItem value={value} id={`publish-${value}`} className="mt-0.5" />
                  <span>
                    <span className="text-sm font-medium">{title}</span>
                    <span className="text-muted-foreground block text-xs">{help}</span>
                  </span>
                </label>
              ))}
            </RadioGroup>
            {mode === 'discover' ? (
              <Input
                aria-label="Public name prefix"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="Prefix (optional), e.g. local/"
              />
            ) : (
              <Input
                aria-label="Public model name"
                value={publicName}
                onChange={(e) => setPublicNameInput(e.target.value)}
                placeholder="Public model name"
              />
            )}
          </div>

          <FormError error={error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                !gateway || !choice || alreadyExposed || !name.trim() || (mode === 'single' && !publicName.trim()) || pending
              }
            >
              {pending ? 'Exposing…' : 'Expose'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
