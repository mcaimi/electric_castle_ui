import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { CopyButton, ErrorState, KeyValues, Mono, RelativeTime } from '@/components/common'
import { StatusBadge } from '@/components/status-badge'
import { shortType } from '@/components/events-table'
import { ApiError } from '@/api/client'
import { useInstanceEvents, useInstanceLogs } from '@/api/queries'
import type { BackendStatus, InstanceView } from '@/api/types'
import { placementSummary } from '@/lib/placement'
import { useRuntimeEngines } from '@/features/runtimes/use-runtime-engines'

const LOG_LINES = 10

/** Quick look at one instance from the fleet view; the full page lives on its node. */
export function InstanceDrawer({
  target,
  onClose,
}: {
  target: { backend: BackendStatus; instance: InstanceView } | null
  onClose: () => void
}) {
  return (
    <Sheet open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-lg">
        {target && <DrawerBody backend={target.backend} inst={target.instance} />}
      </SheetContent>
    </Sheet>
  )
}

function DrawerBody({ backend, inst }: { backend: BackendStatus; inst: InstanceView }) {
  const run = inst.last_run
  // Empty for backends before 1.1.0, so plain vLLM instances show no badge.
  const omni = useRuntimeEngines(backend.id).get(inst.spec.runtime_profile) === 'vllm-omni'
  return (
    <>
      <SheetHeader className="border-b">
        <div className="flex items-center gap-2 pr-8">
          <SheetTitle className="truncate text-lg font-bold">{inst.name}</SheetTitle>
          <StatusBadge status={inst.status} />
        </div>
        <SheetDescription>on {backend.name}</SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-6 overflow-y-auto p-4">
        {inst.status_reason && (
          <p className="bg-muted/50 rounded-md border px-3 py-2 text-sm">{inst.status_reason}</p>
        )}

        <Section title="Properties">
          <KeyValues
            items={[
              ['Desired state', inst.desired_state],
              [
                'Endpoint',
                inst.endpoint ? (
                  <span className="inline-flex items-center gap-1">
                    <Mono className="break-all">{inst.endpoint}</Mono>
                    <CopyButton value={inst.endpoint} label="Copy endpoint" />
                  </span>
                ) : null,
              ],
              [
                'Model',
                omni ? (
                  <span key="model" className="inline-flex flex-wrap items-center gap-1.5">
                    {inst.spec.model}
                    <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-normal">
                      omni
                    </Badge>
                  </span>
                ) : (
                  inst.spec.model
                ),
              ],
              ['Served as', inst.spec.served_model_name],
              ['Runtime profile', inst.spec.runtime_profile],
              ...(omni ? ([['Pipeline stages', inst.spec.omni?.stages ?? 1]] as [string, ReactNode][]) : []),
              ['Placement', placementSummary(inst)],
              [
                'Running since',
                inst.status === 'running' && inst.running_since ? (
                  <RelativeTime iso={inst.running_since} />
                ) : null,
              ],
              ['Restarts', inst.restart_count],
              [
                'Last run',
                run
                  ? `#${run.run_no}${run.end_reason ? ` · ${run.end_reason}` : ''}${
                      run.exit_code != null ? ` · exit ${run.exit_code}` : ''
                    }`
                  : null,
              ],
              ['Node', backend.name],
            ]}
          />
        </Section>

        <Section title={`Latest ${LOG_LINES} log lines`}>
          <RecentLogs backend={backend.id} instanceRef={inst.name} />
        </Section>

        <Section title="Latest event">
          <LatestEvent backend={backend.id} instanceRef={inst.name} />
        </Section>
      </div>

      <SheetFooter className="border-t">
        <Button asChild>
          <Link to="/b/$backend/instances/$ref" params={{ backend: backend.id, ref: inst.name }}>
            Go to the instance page <ArrowRight />
          </Link>
        </Button>
      </SheetFooter>
    </>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{title}</h3>
      {children}
    </section>
  )
}

function RecentLogs({ backend, instanceRef }: { backend: string; instanceRef: string }) {
  const { data, error, isPending } = useInstanceLogs(backend, instanceRef, {
    tail: LOG_LINES,
    follow: true,
  })
  const noRun = error instanceof ApiError && error.code === 'run_not_found'
  if (error && !noRun) return <ErrorState error={error} />
  if (isPending && !noRun) return <Skeleton className="h-40 rounded-lg" />
  const lines = noRun ? [] : (data?.lines ?? [])
  return (
    <pre className="bg-muted/40 overflow-x-auto rounded-lg border p-3 font-mono text-xs leading-relaxed whitespace-pre">
      {lines.length === 0 ? <span className="text-muted-foreground">No output.</span> : lines.join('\n')}
    </pre>
  )
}

function LatestEvent({ backend, instanceRef }: { backend: string; instanceRef: string }) {
  const { data, error, isPending } = useInstanceEvents(backend, instanceRef)
  if (error) return <ErrorState error={error} />
  if (isPending || !data) return <Skeleton className="h-16 rounded-lg" />
  const e = data.events.at(-1)
  if (!e) return <p className="text-muted-foreground text-sm">No events.</p>
  return (
    <div className="space-y-1 rounded-lg border p-3 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <Mono>{shortType(e.type)}</Mono>
        <span className="text-muted-foreground text-xs">
          <RelativeTime iso={e.ts} />
        </span>
      </div>
      {e.from_status && e.to_status && (
        <div className="text-muted-foreground text-xs">
          {e.from_status} → {e.to_status}
        </div>
      )}
      {e.message && <p className="break-words">{e.message}</p>}
    </div>
  )
}
