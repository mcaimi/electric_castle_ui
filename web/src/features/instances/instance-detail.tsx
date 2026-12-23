import { Link, useNavigate, useParams } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  CopyButton,
  Countdown,
  ErrorState,
  KeyValues,
  Mono,
  RelativeTime,
  useNow,
} from '@/components/common'
import { StatusBadge } from '@/components/status-badge'
import { EventsTable } from '@/components/events-table'
import { Meter } from '@/components/viz/meter'
import { StatTile } from '@/components/viz/stat-tile'
import {
  useInstance,
  useInstanceEvents,
  useInstanceMetrics,
  useInstanceRuns,
} from '@/api/queries'
import type { InstanceStatus, InstanceView } from '@/api/types'
import { omniOutputs, reportsTokens } from '@/lib/instance-metrics'
import { formatAudioSeconds, formatBytes, formatDuration, formatNumber, formatRatio } from '@/lib/format'
import { statusStyle, TONE_CLASSES } from '@/lib/status'
import { cn } from '@/lib/utils'
import { InstanceActions } from './instance-actions'
import { ExposedVia } from '@/features/gateways/exposed-via'
import { InstanceLogs } from './instance-logs'
import { placementSummary } from '@/lib/placement'
import { ENGINE_LABEL } from '@/features/runtimes/runtime-utils'
import { useRuntimeEngines } from '@/features/runtimes/use-runtime-engines'

const TABS = ['overview', 'metrics', 'logs', 'runs', 'events', 'spec'] as const
export type InstanceTab = (typeof TABS)[number]

export function InstanceDetailPage() {
  const { backend, ref } = useParams({ from: '/b/$backend/instances/$ref' })
  const navigate = useNavigate()
  const { data: inst, isPending, error } = useInstance(backend, ref)

  if (error) {
    return (
      <div className="space-y-4">
        <BackLink backend={backend} />
        <ErrorState error={error} />
      </div>
    )
  }
  if (isPending || !inst) return <Skeleton className="h-96 rounded-xl" />

  return (
    <div className="space-y-6">
      <BackLink backend={backend} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{inst.name}</h1>
            <StatusBadge status={inst.status} />
          </div>
          <p className="text-muted-foreground mt-1 truncate text-sm">{inst.spec.model}</p>
        </div>
        <InstanceActions
          backend={backend}
          instance={inst}
          variant="buttons"
          afterDelete={() => navigate({ to: '/b/$backend/instances', params: { backend } })}
        />
      </div>
      {inst.status_reason && <ReasonBanner status={inst.status} reason={inst.status_reason} />}
      <Tabs defaultValue="overview">
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t} value={t} className="capitalize">
              {t}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview" className="pt-4">
          <Overview inst={inst} backend={backend} />
        </TabsContent>
        <TabsContent value="metrics" className="pt-4">
          <Metrics backend={backend} inst={inst} />
        </TabsContent>
        <TabsContent value="logs" className="pt-4">
          <InstanceLogs backend={backend} instanceRef={inst.name} />
        </TabsContent>
        <TabsContent value="runs" className="pt-4">
          <Runs backend={backend} instanceRef={inst.name} />
        </TabsContent>
        <TabsContent value="events" className="pt-4">
          <Events backend={backend} instanceRef={inst.name} />
        </TabsContent>
        <TabsContent value="spec" className="pt-4">
          <Card>
            <CardContent>
              <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap">
                {JSON.stringify(inst.spec, null, 2)}
              </pre>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function BackLink({ backend }: { backend: string }) {
  return (
    <Link
      to="/b/$backend/instances"
      params={{ backend }}
      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
    >
      <ArrowLeft className="size-4" /> Instances
    </Link>
  )
}

function ReasonBanner({ status, reason }: { status: InstanceStatus; reason: string }) {
  return (
    <div className={cn('rounded-lg border px-4 py-3 text-sm', TONE_CLASSES[statusStyle(status).tone])}>
      <span className="font-medium">{statusStyle(status).label}: </span>
      {reason}
    </div>
  )
}

function Overview({ inst, backend }: { inst: InstanceView; backend: string }) {
  const run = inst.last_run
  const engines = useRuntimeEngines(backend)
  const engine = engines.get(inst.spec.runtime_profile)
  // The spec is shown as stored even when the backend version is unknown.
  const omniRows: [string, ReactNode][] = [
    ...(engines.size ? ([['Engine', engine ? ENGINE_LABEL[engine] : null]] as [string, ReactNode][]) : []),
    ...(engine === 'vllm-omni' || inst.spec.omni
      ? ([['Pipeline stages', inst.spec.omni?.stages ?? 1]] as [string, ReactNode][])
      : []),
  ]
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>State</CardTitle>
        </CardHeader>
        <CardContent>
          <KeyValues
            items={[
              ['Status', <StatusBadge status={inst.status} />],
              ['Desired state', inst.desired_state],
              [
                'Running since',
                inst.running_since ? <RelativeTime iso={inst.running_since} /> : null,
              ],
              ['Next relaunch', inst.backoff_until ? <Countdown until={inst.backoff_until} /> : null],
              ['Restarts', `${inst.restart_count} total · ${inst.restart_streak} in current window`],
              ['Runs', inst.run_count],
              ['Generation', inst.generation],
              ['Node', inst.node_id],
              ['ID', <span className="inline-flex items-center gap-1"><Mono>{inst.id}</Mono><CopyButton value={inst.id} label="Copy id" /></span>],
              ['Created', <RelativeTime iso={inst.created_at} />],
              ['Updated', <RelativeTime iso={inst.updated_at} />],
            ]}
          />
        </CardContent>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Serving</CardTitle>
          </CardHeader>
          <CardContent>
            <KeyValues
              items={[
                [
                  'Endpoint',
                  inst.endpoint ? (
                    <span className="inline-flex items-center gap-1">
                      <Mono>{inst.endpoint}</Mono>
                      <CopyButton value={inst.endpoint} label="Copy endpoint" />
                    </span>
                  ) : null,
                ],
                ['Port', inst.port],
                ['Exposed via', <ExposedVia backend={backend} instance={inst} />],
                ['Served model', inst.spec.served_model_name ?? inst.spec.model],
                [
                  'Runtime profile',
                  <Link
                    to="/b/$backend/runtimes/$name"
                    params={{ backend, name: inst.spec.runtime_profile }}
                    className="hover:underline"
                  >
                    {inst.spec.runtime_profile}
                  </Link>,
                ],
                ...omniRows,
                ['Max model len', inst.spec.max_model_len?.toLocaleString()],
                ['Dtype', inst.spec.dtype],
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Placement</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm">{placementSummary(inst)}</p>
            {inst.placement && (
              <div className="flex flex-wrap gap-2">
                {inst.placement.gpus.map((g) => (
                  <Link
                    key={g.uuid}
                    to="/b/$backend/gpus/$uuid"
                    params={{ backend, uuid: g.uuid }}
                  >
                    <Badge variant="outline" className="hover:bg-muted font-mono">
                      GPU {g.index ?? '?'} · {formatRatio(g.memory_fraction)}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        {run && (
          <Card>
            <CardHeader>
              <CardTitle>Last run #{run.run_no}</CardTitle>
            </CardHeader>
            <CardContent>
              <KeyValues
                items={[
                  ['PID', <Mono>{run.pid}</Mono>],
                  ['Started', <RelativeTime iso={run.started_at} />],
                  ['Ended', run.ended_at ? <RelativeTime iso={run.ended_at} /> : null],
                  ['End reason', run.end_reason],
                  ['Exit code', run.exit_code],
                  ['Signal', run.signal],
                  ['Log', <Mono className="break-all">{run.log_path}</Mono>],
                ]}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}

function Metrics({ backend, inst }: { backend: string; inst: InstanceView }) {
  const { data: m, error, isPending } = useInstanceMetrics(backend, inst.name, inst.status)
  const engine = useRuntimeEngines(backend).get(inst.spec.runtime_profile)
  if (error) return <ErrorState error={error} />
  if (isPending || !m) return <Skeleton className="h-48 rounded-xl" />
  if (!m.pids?.length) {
    return <p className="text-muted-foreground text-sm">No process is running for this instance.</p>
  }
  const v = m.vllm
  const kv = v?.kv_cache_usage_ratio ?? null
  const outputs = omniOutputs(v)
  // Diffusion and TTS pipelines report no tokens; say so instead of a bare dash.
  const noTokens = engine === 'vllm-omni' && !reportsTokens(m)
  const NOT_REPORTED = 'Not reported by this model'
  return (
    <div className="space-y-4">
      <div className={cn('grid gap-4 sm:grid-cols-2', outputs ? 'xl:grid-cols-5' : 'xl:grid-cols-4')}>
        <StatTile
          label="Generation throughput"
          value={`${formatNumber(m.generation_tokens_per_s, 1)} tok/s`}
          sub={noTokens ? NOT_REPORTED : `Prompt ${formatNumber(m.prompt_tokens_per_s, 1)} tok/s`}
        />
        <StatTile
          label="Requests"
          value={`${v?.requests_running ?? '—'} running`}
          sub={`${v?.requests_waiting ?? '—'} waiting`}
        />
        <StatTile
          label="Mean time to first token"
          value={formatDuration(m.mean_time_to_first_token_s)}
          sub={
            noTokens && m.mean_e2e_latency_s == null
              ? NOT_REPORTED
              : `End-to-end ${formatDuration(m.mean_e2e_latency_s)}`
          }
        />
        {outputs && (
          <StatTile
            label="Outputs"
            value={`${formatNumber(outputs.images, 0)} images`}
            sub={`${formatAudioSeconds(outputs.audioSeconds)} of audio`}
          />
        )}
        <StatTile label="KV cache" value={formatRatio(kv)}>
          <Meter value={kv} label="KV cache usage" />
        </StatTile>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Process</CardTitle>
          </CardHeader>
          <CardContent>
            <KeyValues
              items={[
                ['Run', m.run_no != null ? `#${m.run_no}` : null],
                ['PIDs', <Mono>{m.pids.join(', ')}</Mono>],
                ['Resident memory', formatBytes(m.rss_bytes)],
                ['CPU time', formatDuration(m.cpu_seconds)],
                ['Sampled', <RelativeTime iso={m.sampled_at} />],
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>GPU memory</CardTitle>
          </CardHeader>
          <CardContent>
            <KeyValues
              items={[
                ['Total', formatBytes(m.gpu_memory_bytes)],
                ...Object.entries(m.gpu_memory_by_gpu ?? {}).map(
                  ([uuid, bytes]) => [uuid, formatBytes(bytes)] as [string, string],
                ),
                ['Prompt tokens', formatNumber(v?.prompt_tokens_total, 0)],
                ['Generated tokens', formatNumber(v?.generation_tokens_total, 0)],
                ['Successful requests', formatNumber(v?.request_success_total, 0)],
                ...(outputs
                  ? ([
                      ['Images generated', formatNumber(outputs.images, 0)],
                      ['Audio generated', formatAudioSeconds(outputs.audioSeconds)],
                    ] as [string, string][])
                  : []),
              ]}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function Runs({ backend, instanceRef }: { backend: string; instanceRef: string }) {
  const { data, error, isPending } = useInstanceRuns(backend, instanceRef)
  const now = useNow(5_000)
  if (error) return <ErrorState error={error} />
  if (isPending) return <Skeleton className="h-48 rounded-xl" />
  return (
    <Card className="py-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Run</TableHead>
            <TableHead>Started</TableHead>
            <TableHead>Duration</TableHead>
            <TableHead>End reason</TableHead>
            <TableHead>Exit</TableHead>
            <TableHead>PID</TableHead>
            <TableHead>Port</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data?.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="text-muted-foreground h-20 text-center">
                Never started.
              </TableCell>
            </TableRow>
          )}
          {data?.map((r) => {
            const end = r.ended_at ? Date.parse(r.ended_at) : now
            return (
              <TableRow key={r.run_no}>
                <TableCell className="tabular-nums">#{r.run_no}</TableCell>
                <TableCell>
                  <RelativeTime iso={r.started_at} />
                </TableCell>
                <TableCell className="tabular-nums">
                  {formatDuration((end - Date.parse(r.started_at)) / 1000)}
                  {!r.ended_at && <span className="text-muted-foreground"> (running)</span>}
                </TableCell>
                <TableCell>{r.end_reason ?? '—'}</TableCell>
                <TableCell className="tabular-nums">
                  {r.exit_code ?? (r.signal != null ? `signal ${r.signal}` : '—')}
                </TableCell>
                <TableCell className="font-mono text-xs">{r.pid}</TableCell>
                <TableCell className="tabular-nums">{r.port}</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </Card>
  )
}

function Events({ backend, instanceRef }: { backend: string; instanceRef: string }) {
  const { data, error, isPending } = useInstanceEvents(backend, instanceRef)
  if (error) return <ErrorState error={error} />
  if (isPending || !data) return <Skeleton className="h-48 rounded-xl" />
  return <EventsTable events={data.events} backend={backend} />
}
