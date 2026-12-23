import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type FieldPath,
  type Resolver,
} from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, CheckCircle2, ChevronDown, Loader2, Plus, X, XCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldMessage } from '@/components/field'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  useCreateInstance,
  useGpus,
  usePlan,
  useRuntimeModels,
  useRuntimes,
  useUpdateInstance,
} from '@/api/queries'
import { useBackendFeatures } from '@/api/backends'
import { isSelectable, runtimeEngine, runtimeState } from '@/features/runtimes/runtime-utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { GpuView, InstanceView, RuntimeEngine } from '@/api/types'
import { formatBytes, formatRatio } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useDebounced } from '@/hooks/use-debounced'
import { mapServerError } from './server-errors'
import {
  defaultFormValues,
  diffPatch,
  fromSpec,
  HEALTH_FIELDS,
  MAX_OMNI_STAGES,
  omniStages,
  ownedFlagsIn,
  RESTART_FIELDS,
  specFormSchema,
  toGpuRequest,
  toSpec,
  type SpecFormValues,
} from './spec-form'

const DTYPES = ['auto', 'float16', 'bfloat16', 'float32', 'half']
const RESTART_WARNING_STATUSES = new Set(['scheduled', 'starting', 'running', 'unhealthy', 'backoff'])

export function InstanceForm({ backend, instance }: { backend: string; instance?: InstanceView }) {
  const editing = !!instance
  const navigate = useNavigate()
  const create = useCreateInstance(backend)
  const update = useUpdateInstance(backend)
  const { data: gpus } = useGpus(backend)
  const { data: runtimes } = useRuntimes(backend)
  const profiles = runtimes ?? []
  const features = useBackendFeatures(backend)
  const [generalError, setGeneralError] = useState<string | null>(null)

  const initial = useMemo(
    () => (instance ? fromSpec(instance.spec) : defaultFormValues()),
    // The form is seeded once; polling must not reset what the user is typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: oxlint honors this form
    [instance?.id],
  )

  const form = useForm<SpecFormValues>({
    resolver: zodResolver(specFormSchema) as unknown as Resolver<SpecFormValues>,
    defaultValues: initial,
    mode: 'onTouched',
  })
  const { register, control, handleSubmit, setError, formState } = form
  const selectedRuntime = useWatch({ control, name: 'runtime_profile' })
  const { data: runtimeModels } = useRuntimeModels(
    backend,
    profiles.some((p) => p.name === selectedRuntime) ? selectedRuntime : undefined,
  )
  // New instances start on the first working runtime when the default one is broken or missing.
  useEffect(() => {
    if (editing || !runtimes || formState.dirtyFields.runtime_profile) return
    const current = runtimes.find((r) => r.name === form.getValues('runtime_profile'))
    if (current && isSelectable(current)) return
    const first = runtimes.find(isSelectable)
    if (first) form.setValue('runtime_profile', first.name)
  }, [editing, runtimes, form, formState.dirtyFields.runtime_profile])
  // Keep the (unsubmitted) engine field in step with the selected runtime, for validation and
  // for the omni-only controls. An unknown runtime keeps the engine the spec implies.
  const selectedEngine = profiles.find((p) => p.name === selectedRuntime)
  useEffect(() => {
    if (!selectedEngine) return
    const engine = runtimeEngine(selectedEngine)
    if (form.getValues('engine') !== engine) {
      form.setValue('engine', engine, { shouldValidate: formState.isSubmitted })
    }
  }, [selectedEngine, form, formState.isSubmitted])
  const engine = useWatch({ control, name: 'engine' })
  const omniStagesValue = useWatch({ control, name: 'omni_stages' })
  const showOmni = features.omni && engine === 'vllm-omni'
  const stages = showOmni ? omniStages({ engine, omni_stages: omniStagesValue }) : null
  const multiStage = stages != null && stages > 1
  const cachedModels = useMemo(
    () => (runtimeModels?.items ?? []).map((m) => m.repo_id).sort((a, b) => a.localeCompare(b)),
    [runtimeModels],
  )
  const errors = formState.errors
  const gpuValues = useWatch({ control, name: 'gpu' })
  const mode = gpuValues.mode
  const env = useFieldArray({ control, name: 'extra_env' })

  const onSubmit = handleSubmit(async (values) => {
    setGeneralError(null)
    const spec = toSpec(values)
    try {
      if (instance) {
        const patch = diffPatch(instance.spec, spec)
        if (Object.keys(patch).length === 0) {
          setGeneralError('Nothing changed.')
          return
        }
        const updated = await update.mutateAsync({ ref: instance.name, patch })
        await navigate({
          to: '/b/$backend/instances/$ref',
          params: { backend, ref: updated.name },
        })
      } else {
        const created = await create.mutateAsync({ spec, start: values.start })
        await navigate({
          to: '/b/$backend/instances/$ref',
          params: { backend, ref: created.name },
        })
      }
    } catch (e) {
      const mapped = mapServerError(e)
      for (const f of mapped.fields) {
        setError(f.path as FieldPath<SpecFormValues>, { type: 'server', message: f.message })
      }
      setGeneralError(mapped.general)
    }
  })

  const submitting = formState.isSubmitting
  const willRestart = editing && RESTART_WARNING_STATUSES.has(instance.status)

  return (
    <form onSubmit={onSubmit} className="grid gap-6 xl:grid-cols-[1fr_22rem]" noValidate>
      <div className="min-w-0 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Model</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" error={errors.name?.message} hint="Lowercase, digits and dashes. Unique.">
              <Input {...register('name')} autoComplete="off" spellCheck={false} />
            </Field>
            <Field label="Model" error={errors.model?.message} hint="Hugging Face id or local path. Suggestions come from the runtime's cache.">
              <Input
                {...register('model')}
                list="cached-models"
                placeholder="Qwen/Qwen2.5-0.5B-Instruct"
                spellCheck={false}
              />
              <datalist id="cached-models">
                {cachedModels.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </Field>
            <Field label="Served model name" error={errors.served_model_name?.message} hint="Optional. Defaults to the model.">
              <Input {...register('served_model_name')} spellCheck={false} />
            </Field>
            <Field label="Runtime profile" error={errors.runtime_profile?.message}>
              <Controller
                control={control}
                name="runtime_profile"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {!profiles.some((p) => p.name === field.value) && (
                        <SelectItem value={field.value}>{field.value}</SelectItem>
                      )}
                      {profiles.map((p) => {
                        const state = runtimeState(p)
                        return (
                          <SelectItem
                            key={p.name}
                            value={p.name}
                            // The current value of an edited instance stays selectable.
                            disabled={!isSelectable(p) && !(editing && p.name === initial.runtime_profile)}
                          >
                            {p.name}
                            <span className="text-muted-foreground ml-2 text-xs">
                              {state === 'broken' ? 'broken' : state === 'probing' ? 'probing…' : p.version}
                            </span>
                            {features.omni && runtimeEngine(p) === 'vllm-omni' && (
                              <Badge variant="outline" className="ml-1 px-1.5 py-0 text-[10px] font-normal">
                                omni{state === 'ok' && p.engine_version ? ` ${p.engine_version}` : ''}
                              </Badge>
                            )}
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            {showOmni && (
              <Field
                label="Pipeline stages"
                error={errors.omni_stages?.message}
                hint="vLLM-Omni: stages in the model's pipeline. 1 for single-stage diffusion or TTS, e.g. 3 for Qwen3-Omni. Multi-stage models run on whole GPUs with their bundled per-stage settings."
              >
                <Controller
                  control={control}
                  name="omni_stages"
                  render={({ field }) => (
                    <Input
                      name={field.name}
                      ref={field.ref}
                      onBlur={field.onBlur}
                      value={field.value}
                      inputMode="numeric"
                      placeholder="1"
                      onChange={(e) => {
                        field.onChange(e.target.value)
                        // Multi-stage pipelines can't share GPUs; move to whole GPUs as the user types.
                        const n = Number(e.target.value.trim())
                        if (Number.isInteger(n) && n > 1 && n <= MAX_OMNI_STAGES && form.getValues('gpu.mode') !== 'whole') {
                          form.setValue('gpu.mode', 'whole', { shouldDirty: true })
                        }
                      }}
                    />
                  )}
                />
              </Field>
            )}
            <Field
              label="Max model length"
              error={errors.max_model_len?.message}
              hint={multiStage ? 'Tokens. Applies to stage 0. Blank: model default.' : 'Tokens. Blank: model default.'}
            >
              <Input {...register('max_model_len')} inputMode="numeric" placeholder="e.g. 8192" />
            </Field>
            <Field label="Dtype" error={errors.dtype?.message} hint="Blank: vLLM default.">
              <Input {...register('dtype')} list="dtype-options" placeholder="auto" spellCheck={false} />
              <datalist id="dtype-options">
                {DTYPES.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>GPU</CardTitle>
            <CardDescription>
              Share GPUs by memory fraction, or take whole GPUs. The GPU count is also the tensor
              parallel size.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-start gap-6">
              <Field label="Mode">
                <Controller
                  control={control}
                  name="gpu.mode"
                  render={({ field }) => (
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      value={field.value}
                      onValueChange={(v) => v && field.onChange(v)}
                    >
                      {multiStage ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            {/* Disabled items swallow pointer events; the wrapper keeps the tooltip. */}
                            <span className="inline-flex">
                              <ToggleGroupItem value="fraction" className="px-4" disabled>
                                Shared
                              </ToggleGroupItem>
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>Multi-stage models need whole GPUs</TooltipContent>
                        </Tooltip>
                      ) : (
                        <ToggleGroupItem value="fraction" className="px-4">Shared</ToggleGroupItem>
                      )}
                      <ToggleGroupItem value="whole" className="px-4">Whole GPUs</ToggleGroupItem>
                    </ToggleGroup>
                  )}
                />
              </Field>
              <Field label="GPU count" error={errors.gpu?.count?.message}>
                <Controller
                  control={control}
                  name="gpu.count"
                  render={({ field }) => (
                    <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
                      <SelectTrigger className="w-24">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: Math.max(1, Math.min(16, gpus?.length ?? 16)) }, (_, i) => i + 1).map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Field label="Vendor">
                <Controller
                  control={control}
                  name="gpu.vendor"
                  render={({ field }) => (
                    <Select value={field.value || 'any'} onValueChange={(v) => field.onChange(v === 'any' ? '' : v)}>
                      <SelectTrigger className="w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="any">Any</SelectItem>
                        <SelectItem value="nvidia">NVIDIA</SelectItem>
                        <SelectItem value="amd">AMD</SelectItem>
                        <SelectItem value="apple">Apple</SelectItem>
                        <SelectItem value="fake">Fake</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
            </div>

            {mode === 'fraction' ? (
              <div className="space-y-3">
                <Controller
                  control={control}
                  name="gpu.size_kind"
                  render={({ field }) => (
                    <ToggleGroup
                      type="single"
                      size="sm"
                      variant="outline"
                      value={field.value}
                      onValueChange={(v) => v && field.onChange(v)}
                      aria-label="Size by"
                    >
                      <ToggleGroupItem value="fraction" className="px-3">Fraction</ToggleGroupItem>
                      <ToggleGroupItem value="gib" className="px-3">GiB</ToggleGroupItem>
                    </ToggleGroup>
                  )}
                />
                {gpuValues.size_kind === 'fraction' ? (
                  <Controller
                    control={control}
                    name="gpu.memory_fraction"
                    render={({ field }) => (
                      <div className="max-w-md space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Memory per GPU</span>
                          <span className="font-medium tabular-nums">
                            {formatRatio(field.value)}
                            {gpus?.length ? (
                              <span className="text-muted-foreground font-normal">
                                {' '}· {fractionHint(field.value, gpus)}
                              </span>
                            ) : null}
                          </span>
                        </div>
                        <Slider
                          min={0.05}
                          max={1}
                          step={0.05}
                          value={[field.value]}
                          onValueChange={([v]) => field.onChange(Math.round(v * 100) / 100)}
                          aria-label="Memory fraction per GPU"
                        />
                        {errors.gpu?.memory_fraction && (
                          <FieldMessage>{errors.gpu.memory_fraction.message}</FieldMessage>
                        )}
                      </div>
                    )}
                  />
                ) : (
                  <Field label="Memory per GPU (GiB)" error={errors.gpu?.memory_gib?.message} className="max-w-48">
                    <Input {...register('gpu.memory_gib')} inputMode="decimal" placeholder="e.g. 20" />
                  </Field>
                )}
              </div>
            ) : (
              <Field
                label="GPU memory utilization"
                error={errors.gpu?.utilization?.message}
                hint="0–1. Blank: server default."
                className="max-w-56"
              >
                <Input {...register('gpu.utilization')} inputMode="decimal" placeholder="0.90" />
              </Field>
            )}

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Controller
                  control={control}
                  name="gpu.pin"
                  render={({ field }) => (
                    <Switch id="pin" checked={field.value} onCheckedChange={field.onChange} />
                  )}
                />
                <Label htmlFor="pin" className="font-normal">
                  Pin to specific GPUs
                </Label>
              </div>
              {gpuValues.pin && (
                <Controller
                  control={control}
                  name="gpu.pin_uuids"
                  render={({ field }) => (
                    <div className="space-y-2">
                      <div className="grid gap-2 sm:grid-cols-2">
                        {gpus?.map((g) => {
                          const checked = field.value.includes(g.uuid)
                          return (
                            <label
                              key={g.uuid}
                              className={cn(
                                'flex cursor-pointer items-center gap-3 rounded-md border p-2.5 text-sm',
                                checked && 'border-primary bg-primary/5',
                                !g.present && 'opacity-50',
                              )}
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(c) =>
                                  field.onChange(
                                    c ? [...field.value, g.uuid] : field.value.filter((u) => u !== g.uuid),
                                  )
                                }
                              />
                              <span className="min-w-0 flex-1">
                                <span className="font-medium">GPU {g.index}</span> · {g.name}
                                <span className="text-muted-foreground block text-xs">
                                  {formatRatio(g.reserved_fraction)} reserved of {formatBytes(g.memory_total_bytes, 0)}
                                </span>
                              </span>
                            </label>
                          )
                        })}
                      </div>
                      {errors.gpu?.pin_uuids && <FieldMessage>{errors.gpu.pin_uuids.message}</FieldMessage>}
                    </div>
                  )}
                />
              )}
            </div>
          </CardContent>
        </Card>

        <Collapsible defaultOpen={hasAdvanced(initial)}>
          <Card>
            <CardHeader>
              <CollapsibleTrigger className="group flex w-full items-center justify-between text-left">
                <div>
                  <CardTitle>Advanced</CardTitle>
                  <CardDescription className="mt-1.5">
                    Extra vLLM arguments, environment, health checks and restart policy.
                  </CardDescription>
                </div>
                <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
              </CollapsibleTrigger>
            </CardHeader>
            <CollapsibleContent>
              <CardContent className="space-y-6">
                <Field
                  label="Extra arguments"
                  error={errors.extra_args?.message}
                  hint="Press Enter to add. Pasting splits on spaces. Placement, port and spec-backed flags are managed for you."
                >
                  <Controller
                    control={control}
                    name="extra_args"
                    render={({ field }) => <ArgsInput value={field.value} onChange={field.onChange} engine={engine} />}
                  />
                </Field>

                <div className="space-y-2">
                  <Label>Environment</Label>
                  {env.fields.map((f, i) => (
                    <div key={f.id} className="flex items-start gap-2">
                      <div className="flex-1">
                        <Input {...register(`extra_env.${i}.key`)} placeholder="KEY" className="font-mono text-xs" spellCheck={false} />
                        {errors.extra_env?.[i]?.key && <FieldMessage>{errors.extra_env[i]?.key?.message}</FieldMessage>}
                      </div>
                      <Input {...register(`extra_env.${i}.value`)} placeholder="value" className="flex-1 font-mono text-xs" spellCheck={false} />
                      <Button type="button" variant="ghost" size="icon" onClick={() => env.remove(i)} aria-label="Remove variable">
                        <X className="size-4" />
                      </Button>
                    </div>
                  ))}
                  {errors.extra_env?.message && <FieldMessage>{errors.extra_env.message}</FieldMessage>}
                  <Button type="button" variant="outline" size="sm" onClick={() => env.append({ key: '', value: '' })}>
                    <Plus /> Add variable
                  </Button>
                </div>

                <div className="space-y-3">
                  <div>
                    <Label>Health checks</Label>
                    <p className="text-muted-foreground mt-1 text-xs">Blank fields use the server defaults.</p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {HEALTH_FIELDS.map(([k, label]) => (
                      <Field
                        key={k}
                        label={label}
                        error={errors.health?.[k]?.message}
                        hint={
                          k === 'startup_timeout_s' && multiStage
                            ? "Also sets vLLM-Omni's --init-timeout. Large pipelines may need more than the default 900s."
                            : undefined
                        }
                      >
                        <Input {...register(`health.${k}`)} inputMode="decimal" placeholder="default" />
                      </Field>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <Label>Restart policy</Label>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Field label="Policy" hint="on-failure: a clean exit (code 0) is not restarted.">
                      <Controller
                        control={control}
                        name="restart.policy"
                        render={({ field }) => (
                          <Select value={field.value || 'default'} onValueChange={(v) => field.onChange(v === 'default' ? '' : v)}>
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="default">Server default</SelectItem>
                              <SelectItem value="always">always</SelectItem>
                              <SelectItem value="on-failure">on-failure</SelectItem>
                              <SelectItem value="never">never</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </Field>
                    {RESTART_FIELDS.map(([k, label]) => (
                      <Field key={k} label={label} error={errors.restart?.[k]?.message}>
                        <Input {...register(`restart.${k}`)} inputMode="decimal" placeholder="default" />
                      </Field>
                    ))}
                  </div>
                </div>
              </CardContent>
            </CollapsibleContent>
          </Card>
        </Collapsible>
      </div>

      <div className="space-y-4 xl:sticky xl:top-4 xl:self-start">
        <PlacementPreview backend={backend} gpu={gpuValues} gpus={gpus} />
        <Card>
          <CardContent className="space-y-4">
            {!editing && (
              <div className="flex items-center gap-2">
                <Controller
                  control={control}
                  name="start"
                  render={({ field }) => (
                    <Switch id="start" checked={field.value} onCheckedChange={field.onChange} />
                  )}
                />
                <Label htmlFor="start" className="font-normal">
                  Start immediately
                </Label>
              </div>
            )}
            {willRestart && (
              <div className="flex gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>Saving restarts this instance; it is placed again from scratch.</span>
              </div>
            )}
            {generalError && (
              <p role="alert" className="text-destructive text-sm">
                {generalError}
              </p>
            )}
            <div className="flex gap-2">
              <Button type="submit" disabled={submitting} className="flex-1">
                {submitting && <Loader2 className="animate-spin" />}
                {editing ? 'Save changes' : 'Create instance'}
              </Button>
              <Button type="button" variant="outline" onClick={() => history.back()}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
  )
}

function hasAdvanced(v: SpecFormValues): boolean {
  return (
    v.extra_args.length > 0 ||
    v.extra_env.length > 0 ||
    Object.values(v.health).some((x) => x !== '') ||
    Object.values(v.restart).some((x) => x !== '')
  )
}

function fractionHint(fraction: number, gpus: GpuView[]): string {
  const sizes = [...new Set(gpus.map((g) => g.memory_total_bytes))].sort((a, b) => a - b)
  return sizes.map((s) => formatBytes(s * fraction, 0)).join(' / ')
}

/** Dry-run placement for the GPU section, debounced while the user drags the slider. */
function PlacementPreview({
  backend,
  gpu,
  gpus,
}: {
  backend: string
  gpu: SpecFormValues['gpu']
  gpus: GpuView[] | undefined
}) {
  const request = useMemo(() => {
    const parsed = specFormSchema.shape.gpu.safeParse(gpu)
    if (!parsed.success) return null
    if (gpu.mode === 'fraction' && gpu.size_kind === 'gib' && !(Number(gpu.memory_gib) > 0)) return null
    if (gpu.pin && gpu.pin_uuids.length !== gpu.count) return null
    return toGpuRequest(gpu)
  }, [gpu])
  const debounced = useDebounced(request, 400)
  const { data, error, isFetching } = usePlan(backend, debounced)
  const byUuid = new Map(gpus?.map((g) => [g.uuid, g]))

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Placement preview
          {isFetching && <Loader2 className="text-muted-foreground size-3.5 animate-spin" />}
        </CardTitle>
        <CardDescription>Where this request would land right now. Nothing is reserved.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm">
        {!debounced && <p className="text-muted-foreground">Complete the GPU section to preview.</p>}
        {error && <p className="text-destructive">{error.message}</p>}
        {debounced && data && (
          data.schedulable && data.placement ? (
            <div className="space-y-3">
              <p className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="size-4" /> Schedulable
              </p>
              <ul className="space-y-1.5">
                {data.placement.gpus.map((g) => {
                  const info = byUuid.get(g.uuid)
                  return (
                    <li key={g.uuid} className="flex items-center justify-between gap-2">
                      <span>
                        GPU {g.index ?? '?'}
                        {info && <span className="text-muted-foreground"> · {info.name}</span>}
                      </span>
                      <Badge variant="outline" className="tabular-nums">
                        {data.placement!.exclusive ? 'whole' : formatRatio(g.memory_fraction)}
                      </Badge>
                    </li>
                  )
                })}
              </ul>
              {data.placement.tensor_parallel_size > 1 && (
                <p className="text-muted-foreground text-xs">
                  Tensor parallel size {data.placement.tensor_parallel_size}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              <p className="flex items-center gap-2 font-medium text-amber-700 dark:text-amber-400">
                <XCircle className="size-4" /> Not schedulable now
              </p>
              <p className="text-muted-foreground">{data.reason}</p>
              <p className="text-muted-foreground text-xs">
                The instance can still be created; it waits as pending until resources free up.
              </p>
            </div>
          )
        )}
      </CardContent>
    </Card>
  )
}

function ArgsInput({
  value,
  onChange,
  engine,
}: {
  value: string[]
  onChange: (v: string[]) => void
  engine: RuntimeEngine
}) {
  const [draft, setDraft] = useState('')
  const owned = new Set(ownedFlagsIn(value, engine))
  const add = (raw: string) => {
    const parts = raw.split(/\s+/).filter(Boolean)
    if (parts.length) onChange([...value, ...parts])
    setDraft('')
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      add(draft)
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1))
    }
  }
  return (
    <div className="border-input focus-within:ring-ring/50 flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border px-2 py-1.5 focus-within:ring-[3px]">
      {value.map((arg, i) => (
        <Badge
          key={`${arg}-${i}`}
          variant={owned.has(arg.split('=', 1)[0]) ? 'destructive' : 'secondary'}
          className="gap-1 font-mono"
        >
          {arg}
          <button
            type="button"
            onClick={() => onChange(value.filter((_, j) => j !== i))}
            aria-label={`Remove ${arg}`}
            className="hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        </Badge>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => draft && add(draft)}
        onPaste={(e) => {
          const text = e.clipboardData.getData('text')
          if (/\s/.test(text.trim())) {
            e.preventDefault()
            add(draft + text)
          }
        }}
        placeholder={value.length ? '' : '--enable-prefix-caching'}
        className="placeholder:text-muted-foreground min-w-40 flex-1 bg-transparent font-mono text-xs outline-none"
        spellCheck={false}
        aria-label="Add argument"
      />
    </div>
  )
}

