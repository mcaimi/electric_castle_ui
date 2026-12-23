import { Link, useParams } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, ChevronRight, Loader2, RefreshCw } from 'lucide-react'
import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CopyButton, ErrorState, KeyValues, Mono, RelativeTime } from '@/components/common'
import { NotFound } from '@/components/not-found'
import { PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import { ApiError } from '@/api/client'
import { hasScope, useBackend, useBackendFeatures } from '@/api/backends'
import {
  useInstances,
  useRescanRuntime,
  useRescanRuntimes,
  useRuntime,
  useRuntimeEnv,
  useRuntimeModels,
  useRuntimes,
} from '@/api/queries'
import type { RuntimeSummary } from '@/api/types'
import { formatBytes } from '@/lib/format'
import { TONE_CLASSES } from '@/lib/status'
import { cn } from '@/lib/utils'
import { EngineBadge } from './engine-badge'
import { EnvTable } from './runtime-env'
import {
  filterSortModels,
  instancesByRuntime,
  runtimeEngine,
  runtimeState,
  runtimeVersionLabel,
  totalSize,
  type ModelSort,
} from './runtime-utils'

const HF_SOURCE_HELP: Record<string, string> = {
  HF_HUB_CACHE: 'Set by HF_HUB_CACHE',
  HF_HOME: 'HF_HOME/hub',
  XDG_CACHE_HOME: 'XDG_CACHE_HOME/huggingface/hub',
  default: '~/.cache/huggingface/hub',
}

export function RuntimeStateBadge({ runtime }: { runtime: Pick<RuntimeSummary, 'checked' | 'error'> }) {
  const state = runtimeState(runtime)
  if (state === 'probing') {
    return (
      <Badge variant="outline" className={cn('gap-1', TONE_CLASSES.neutral)}>
        <Loader2 className="size-3 animate-spin" />
        probing
      </Badge>
    )
  }
  if (state === 'broken') {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className={TONE_CLASSES.danger}>
            broken
          </Badge>
        </TooltipTrigger>
        <TooltipContent className="max-w-sm break-words">{runtime.error}</TooltipContent>
      </Tooltip>
    )
  }
  return (
    <Badge variant="outline" className={TONE_CLASSES.success}>
      ok
    </Badge>
  )
}

const SLOW_PROBE_HINT = 'vLLM-Omni runtimes run two checks and can take a few minutes to probe.'

function RescanButton({
  label,
  pending,
  onClick,
  slow = false,
}: {
  label: string
  pending: boolean
  onClick: () => void
  /** Show a hint that the probe can take minutes (vllm-omni runtimes). */
  slow?: boolean
}) {
  const button = (
    <Button type="button" variant="outline" size="sm" onClick={onClick} disabled={pending}>
      <RefreshCw className={cn('size-4', pending && 'animate-spin')} />
      {label}
    </Button>
  )
  if (!slow) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* A disabled button fires no pointer events; the wrapper keeps the tooltip working. */}
        <span className="inline-flex">{button}</span>
      </TooltipTrigger>
      <TooltipContent>{SLOW_PROBE_HINT}</TooltipContent>
    </Tooltip>
  )
}

export function RuntimesPage() {
  const { backend } = useParams({ from: '/b/$backend' })
  const { data: runtimes, isPending, error } = useRuntimes(backend)
  const isAdmin = hasScope(useBackend(backend), 'admin')
  const { omni } = useBackendFeatures(backend)
  const rescan = useRescanRuntimes(backend)
  const { data: instances } = useInstances(backend)
  const usage = useMemo(() => instancesByRuntime(instances), [instances])
  const anyOmni = omni && (runtimes ?? []).some((r) => runtimeEngine(r) === 'vllm-omni')
  const columns = omni ? 7 : 6

  return (
    <>
      <PageHeader
        title="Runtimes"
        description="vLLM installations configured on this backend, and the models in their Hugging Face caches."
        actions={
          isAdmin && (
            <RescanButton
              label="Re-probe All Runtimes"
              pending={rescan.isPending}
              onClick={() => rescan.mutate()}
              slow={anyOmni}
            />
          )
        }
      />
      {error && <ErrorState error={error} />}
      {isPending && <Skeleton className="h-48 rounded-xl" />}
      {runtimes && (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                {omni && <TableHead>Engine</TableHead>}
                <TableHead>Version</TableHead>
                <TableHead>Executable</TableHead>
                <TableHead>State</TableHead>
                <TableHead className="text-right">Instances</TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {runtimes.length === 0 && (
                <TableRow>
                  <TableCell colSpan={columns} className="text-muted-foreground py-8 text-center">
                    No runtimes configured.
                  </TableCell>
                </TableRow>
              )}
              {runtimes.map((r) => (
                <TableRow key={r.name}>
                  <TableCell>
                    <Link
                      to="/b/$backend/runtimes/$name"
                      params={{ backend, name: r.name }}
                      className="font-medium hover:underline"
                    >
                      {r.name}
                    </Link>
                  </TableCell>
                  {omni && (
                    <TableCell>
                      <EngineBadge engine={runtimeEngine(r)} />
                    </TableCell>
                  )}
                  <TableCell className="tabular-nums">{omni ? runtimeVersionLabel(r) : (r.version ?? '—')}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1">
                      <Mono className="break-all">{r.vllm_executable}</Mono>
                      <CopyButton value={r.vllm_executable} label="Copy path" />
                    </span>
                  </TableCell>
                  <TableCell>
                    <RuntimeStateBadge runtime={r} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {usage.get(r.name)?.length ?? 0}
                  </TableCell>
                  <TableCell>
                    <Link to="/b/$backend/runtimes/$name" params={{ backend, name: r.name }}>
                      <ChevronRight className="text-muted-foreground size-4" />
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  )
}

export function RuntimeDetailPage() {
  const { backend, name } = useParams({ from: '/b/$backend/runtimes/$name' })
  const { data: rt, isPending, error } = useRuntime(backend, name)
  const status = useBackend(backend)
  const isAdmin = hasScope(status, 'admin')
  const { omni } = useBackendFeatures(backend)
  const rescan = useRescanRuntime(backend, name)
  const { data: instances } = useInstances(backend)
  const using = useMemo(() => instancesByRuntime(instances).get(name) ?? [], [instances, name])

  if (error instanceof ApiError && error.status === 404) {
    return (
      <div className="space-y-4">
        <NotFound message={`No runtime named “${name}” on this backend.`} />
        <div className="text-center">
          <Link to="/b/$backend/runtimes" params={{ backend }} className="text-sm hover:underline">
            Back to runtimes
          </Link>
        </div>
      </div>
    )
  }
  if (error) return <ErrorState error={error} />
  if (isPending || !rt) return <Skeleton className="h-96 rounded-xl" />
  const isOmni = omni && runtimeEngine(rt) === 'vllm-omni'
  const description = isOmni
    ? `vLLM-Omni ${rt.engine_version ?? '—'} (vLLM ${rt.version ?? '—'})`
    : rt.version
      ? `vLLM ${rt.version}`
      : undefined

  return (
    <>
      <PageHeader
        title={`Runtime · ${rt.name}`}
        description={description}
        actions={
          <>
            <RuntimeStateBadge runtime={rt} />
            {isAdmin && (
              <RescanButton
                label="Re-probe runtime"
                pending={rescan.isPending}
                onClick={() => rescan.mutate()}
                slow={isOmni}
              />
            )}
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Runtime</CardTitle>
          </CardHeader>
          <CardContent>
            <KeyValues
              items={[
                ...(omni ? ([['Engine', <EngineBadge key="engine" engine={runtimeEngine(rt)} />]] as [string, ReactNode][]) : []),
                [isOmni ? 'vLLM version' : 'Version', rt.version],
                ...(isOmni ? ([['vLLM-Omni version', rt.engine_version]] as [string, ReactNode][]) : []),
                [
                  'Executable',
                  <span className="inline-flex items-center gap-1">
                    <Mono className="break-all">{rt.vllm_executable}</Mono>
                    <CopyButton value={rt.vllm_executable} label="Copy path" />
                  </span>,
                ],
                ['State', <RuntimeStateBadge runtime={rt} />],
                ...(rt.error
                  ? ([['Error', <span className="text-destructive whitespace-pre-wrap">{rt.error}</span>]] as [string, ReactNode][])
                  : []),
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Hugging Face cache</CardTitle>
          </CardHeader>
          <CardContent>
            <KeyValues
              items={[
                [
                  'Directory',
                  <span className="inline-flex items-center gap-1">
                    <Mono className="break-all">{rt.hf_cache_dir}</Mono>
                    <CopyButton value={rt.hf_cache_dir} label="Copy path" />
                  </span>,
                ],
                [
                  'Source',
                  <span className="inline-flex items-center gap-2">
                    <Badge variant="outline">{rt.hf_cache_source}</Badge>
                    <span className="text-muted-foreground text-xs">{HF_SOURCE_HELP[rt.hf_cache_source]}</span>
                  </span>,
                ],
              ]}
            />
          </CardContent>
        </Card>

        <CachedModelsCard backend={backend} name={name} />

        <Card>
          <CardHeader>
            <CardTitle>Instances using this runtime</CardTitle>
          </CardHeader>
          <CardContent>
            {using.length === 0 ? (
              <p className="text-muted-foreground text-sm">No instances use this runtime.</p>
            ) : (
              <ul className="space-y-2">
                {using.map((inst) => (
                  <li key={inst.id} className="flex items-center justify-between gap-2 text-sm">
                    <Link
                      to="/b/$backend/instances/$ref"
                      params={{ backend, ref: inst.name }}
                      className="font-medium hover:underline"
                    >
                      {inst.name}
                    </Link>
                    <span className="text-muted-foreground truncate text-xs">{inst.spec.model}</span>
                    <StatusBadge status={inst.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {isAdmin && <EnvCard backend={backend} name={name} />}
      </div>
    </>
  )
}

function EnvCard({ backend, name }: { backend: string; name: string }) {
  const { data, error, isPending } = useRuntimeEnv(backend, name, true)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Environment</CardTitle>
        <p className="text-muted-foreground text-xs">
          Values as configured, unmasked on the backend. They may contain tokens.
        </p>
      </CardHeader>
      <CardContent>
        {error && <ErrorState error={error} />}
        {isPending && <Skeleton className="h-24" />}
        {data && <EnvTable env={data.env} />}
      </CardContent>
    </Card>
  )
}

const SORT_LABELS: Record<ModelSort, string> = { name: 'Model', size: 'Size', modified: 'Modified' }

function CachedModelsCard({ backend, name }: { backend: string; name: string }) {
  const { data, error, isPending, isFetching, refetch } = useRuntimeModels(backend, name)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<ModelSort>('size')
  const [desc, setDesc] = useState(true)
  const [open, setOpen] = useState<Set<string>>(new Set())

  const rows = useMemo(
    () => (data ? filterSortModels(data.items, query, sort, desc) : []),
    [data, query, sort, desc],
  )

  const sortBy = (s: ModelSort) => {
    if (s === sort) setDesc(!desc)
    else {
      setSort(s)
      setDesc(s !== 'name')
    }
  }

  const header = (s: ModelSort, className?: string) => (
    <TableHead className={className}>
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:underline"
        onClick={() => sortBy(s)}
        aria-sort={sort === s ? (desc ? 'descending' : 'ascending') : undefined}
      >
        {SORT_LABELS[s]}
        {sort === s && (desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
      </button>
    </TableHead>
  )

  return (
    <Card className="gap-0 py-0 lg:col-span-2">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 py-4">
        <CardTitle>Cached models</CardTitle>
        <div className="flex items-center gap-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search models"
            className="h-8 w-56"
            aria-label="Search cached models"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-8"
            aria-label="Refresh cached models"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} />
          </Button>
        </div>
      </CardHeader>
      {error && <ErrorState error={error} className="m-4" />}
      {isPending && <Skeleton className="m-4 h-32" />}
      {data && !data.cache_exists && (
        <p className="text-muted-foreground border-t px-6 py-8 text-center text-sm">
          Cache directory does not exist: <Mono>{data.cache_dir}</Mono>
        </p>
      )}
      {data && data.cache_exists && (
        <Table>
          <TableHeader>
            <TableRow>
              {header('name')}
              {header('size', 'text-right')}
              {header('modified')}
              <TableHead className="text-right">Revisions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground py-8 text-center">
                  {data.items.length === 0 ? 'The cache is empty.' : 'No models match.'}
                </TableCell>
              </TableRow>
            )}
            {rows.map((m) => {
              const expanded = open.has(m.repo_id)
              return (
                <Fragment key={m.repo_id}>
                  <TableRow>
                    <TableCell>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-left"
                        aria-expanded={expanded}
                        onClick={() =>
                          setOpen((prev) => {
                            const next = new Set(prev)
                            if (next.has(m.repo_id)) next.delete(m.repo_id)
                            else next.add(m.repo_id)
                            return next
                          })
                        }
                      >
                        <ChevronRight
                          className={cn('text-muted-foreground size-4 transition-transform', expanded && 'rotate-90')}
                        />
                        <Mono>{m.repo_id}</Mono>
                      </button>
                      <CopyButton value={m.repo_id} label="Copy model id" />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatBytes(m.size_bytes)}</TableCell>
                    <TableCell>
                      <RelativeTime iso={m.last_modified} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{m.revisions.length}</TableCell>
                  </TableRow>
                  {expanded &&
                    m.revisions.map((rev) => (
                      <TableRow key={rev.commit} className="bg-muted/30">
                        <TableCell className="pl-11">
                          <span className="inline-flex items-center gap-1">
                            <span title={rev.commit}>
                              <Mono>{rev.commit.slice(0, 12)}</Mono>
                            </span>
                            <CopyButton value={rev.commit} label="Copy commit" />
                            {rev.refs.map((ref) => (
                              <Badge key={ref} variant="secondary">
                                {ref}
                              </Badge>
                            ))}
                          </span>
                        </TableCell>
                        <TableCell />
                        <TableCell>
                          <RelativeTime iso={rev.last_modified} />
                        </TableCell>
                        <TableCell />
                      </TableRow>
                    ))}
                </Fragment>
              )
            })}
          </TableBody>
          {data.items.length > 0 && (
            <TableFooter>
              <TableRow>
                <TableCell>
                  {rows.length === data.items.length
                    ? `${data.items.length} models`
                    : `${rows.length} of ${data.items.length} models`}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatBytes(totalSize(rows))}</TableCell>
                <TableCell colSpan={2} />
              </TableRow>
            </TableFooter>
          )}
        </Table>
      )}
    </Card>
  )
}
