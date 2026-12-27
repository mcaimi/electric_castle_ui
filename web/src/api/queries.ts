import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError, backendClient, unwrap } from './client'
import type {
  BackendStatus,
  GpuRequest,
  InstanceSpec,
  InstanceSpecPatch,
  InstanceStatus,
  RuntimeDetail,
  RuntimeSummary,
  Scope,
} from './types'
import { backendKeys } from './backends'
import { POLL } from '@/lib/poll'
import { instancePollMs } from '@/lib/status'
import { useEventStream } from './events'

export const queryKeys = {
  backend: (b: string) => ['backend', b] as const,
  summary: (b: string) => ['backend', b, 'summary'] as const,
  gpus: (b: string) => ['backend', b, 'gpus'] as const,
  gpu: (b: string, uuid: string) => ['backend', b, 'gpus', uuid] as const,
  instances: (b: string) => ['backend', b, 'instances'] as const,
  instance: (b: string, ref: string) => ['backend', b, 'instances', ref] as const,
  instanceSub: (b: string, ref: string, sub: string, ...rest: unknown[]) =>
    ['backend', b, 'instances', ref, sub, ...rest] as const,
  plan: (b: string, gpu: GpuRequest) => ['backend', b, 'plan', gpu] as const,
  runtimes: (b: string) => ['backend', b, 'runtimes'] as const,
  runtime: (b: string, name: string) => ['backend', b, 'runtimes', name] as const,
  runtimeSub: (b: string, name: string, sub: 'env' | 'models') =>
    ['backend', b, 'runtimes', name, sub] as const,
}

/**
 * The same per-backend query across every readable backend, results aligned with the
 * returned `readable` list. Unreachable or read-less backends are skipped, matching the
 * fleet views' behavior. Build functions come from the shared factories below
 * (`instancesQuery`, `summaryQuery`), so every consumer of a cache key polls at the
 * same pace.
 */
export function useAcrossBackends<T>(
  backends: BackendStatus[],
  build: (b: string) => { queryKey: QueryKey; queryFn: () => Promise<T> },
) {
  const readable = backends.filter((b) => b.reachable && b.scopes.includes('read'))
  const results = useQueries({
    queries: readable.map((b) => build(b.id)),
  })
  return { results, readable }
}

/** Metrics summary options, shared by the per-node hooks and the fleet resources card. */
export function summaryQuery(backend: string) {
  return {
    queryKey: queryKeys.summary(backend),
    queryFn: () => unwrap(backendClient(backend).GET('/api/v1/metrics/summary')),
    refetchInterval: POLL.live,
  }
}

export function useMetricsSummary(backend: string, enabled = true) {
  return useQuery({ ...summaryQuery(backend), enabled })
}

export function useGpus(backend: string) {
  return useQuery({
    queryKey: queryKeys.gpus(backend),
    queryFn: () => unwrap(backendClient(backend).GET('/api/v1/gpus')).then((r) => r.items),
    refetchInterval: POLL.live,
  })
}

export function useGpu(backend: string, uuid: string) {
  return useQuery({
    queryKey: queryKeys.gpu(backend, uuid),
    queryFn: () =>
      unwrap(backendClient(backend).GET('/api/v1/gpus/{uuid}', { params: { path: { uuid } } })),
    refetchInterval: POLL.live,
  })
}

// Versions come from the backend's startup probe; poll fast only while a probe is running.
export function useDeleteGpu(backend: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { uuid: string; label: string }) =>
      unwrap(backendClient(backend).DELETE('/api/v1/gpus/{uuid}', { params: { path: { uuid: v.uuid } } })),
    onSuccess: (_d, v) => {
      // Deferred one tick so the detail page can navigate away before its query is dropped.
      const key = queryKeys.gpu(backend, v.uuid)
      void qc.cancelQueries({ queryKey: key, exact: true })
      setTimeout(() => qc.removeQueries({ queryKey: key, exact: true }), 0)
      toast.success(`Removed ${v.label}`)
    },
    onError: (e, v) => toast.error(`Removing ${v.label} failed`, { description: e.message }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.gpus(backend), exact: true })
      void qc.invalidateQueries({ queryKey: queryKeys.summary(backend) })
    },
  })
}

function runtimesPollMs(items: { checked: boolean }[] | undefined): number {
  return items?.some((r) => !r.checked) ? POLL.live : POLL.settled
}

export function useRuntimes(backend: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.runtimes(backend),
    queryFn: () => unwrap(backendClient(backend).GET('/api/v1/runtimes')).then((r) => r.items),
    refetchInterval: (q) => runtimesPollMs(q.state.data),
    enabled,
  })
}

export function useRuntime(backend: string, name: string) {
  return useQuery({
    queryKey: queryKeys.runtime(backend, name),
    queryFn: () =>
      unwrap(
        backendClient(backend).GET('/api/v1/runtimes/{name}', { params: { path: { name } } }),
      ),
    refetchInterval: (q) => runtimesPollMs(q.state.data ? [q.state.data] : undefined),
  })
}

/** Fold fresh probe results into the cached runtime list and any cached detail views. */
function useStoreRuntimeSummaries(backend: string) {
  const qc = useQueryClient()
  return (items: RuntimeSummary[]) => {
    const byName = new Map(items.map((r) => [r.name, r]))
    qc.setQueryData<RuntimeSummary[]>(queryKeys.runtimes(backend), (old) =>
      old ? old.map((r) => ({ ...r, ...byName.get(r.name) })) : items,
    )
    for (const r of items) {
      qc.setQueryData<RuntimeDetail>(queryKeys.runtime(backend, r.name), (old) =>
        old ? { ...old, ...r } : old,
      )
    }
  }
}

/** Re-run the version probe for every runtime (admin). Resolves once all probes finish. */
export function useRescanRuntimes(backend: string) {
  const store = useStoreRuntimeSummaries(backend)
  return useMutation({
    mutationFn: () =>
      unwrap(backendClient(backend).POST('/api/v1/runtimes/rescan')).then((r) => r.items),
    onSuccess: (items) => {
      store(items)
      const broken = items.filter((r) => r.error)
      if (broken.length === 0) toast.success(`Re-probed ${items.length} runtimes`)
      else
        toast.warning(`Re-probed ${items.length} runtimes, ${broken.length} broken`, {
          description: broken.map((r) => r.name).join(', '),
        })
    },
    onError: (e) => toast.error('Re-probe failed', { description: e.message }),
  })
}

/** Re-run the version probe for one runtime (admin). Resolves once the probe finishes. */
export function useRescanRuntime(backend: string, name: string) {
  const store = useStoreRuntimeSummaries(backend)
  return useMutation({
    mutationFn: () =>
      unwrap(
        backendClient(backend).POST('/api/v1/runtimes/{name}/rescan', {
          params: { path: { name } },
        }),
      ),
    onSuccess: (rt) => {
      store([rt])
      if (rt.error) toast.warning(`Re-probed ${rt.name}: broken`, { description: rt.error })
      else toast.success(`Re-probed ${rt.name}`, { description: rt.version ? `vLLM ${rt.version}` : undefined })
    },
    onError: (e) => toast.error(`Re-probe ${name} failed`, { description: e.message }),
  })
}

/** Unmasked env values (may hold tokens): admin only, never polled, dropped from cache on unmount. */
export function useRuntimeEnv(backend: string, name: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.runtimeSub(backend, name, 'env'),
    queryFn: () =>
      unwrap(
        backendClient(backend).GET('/api/v1/runtimes/{name}/env', { params: { path: { name } } }),
      ),
    enabled,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
}

export function useRuntimeModels(backend: string, name: string | undefined) {
  return useQuery({
    queryKey: queryKeys.runtimeSub(backend, name ?? '', 'models'),
    queryFn: () =>
      unwrap(
        backendClient(backend).GET('/api/v1/runtimes/{name}/models', {
          params: { path: { name: name! } },
        }),
      ),
    enabled: !!name,
    staleTime: 30_000,
    refetchInterval: POLL.runtimeModels,
  })
}

/** Instance list options, shared by the per-node page, the fleet grid and the expose picker. */
export function instancesQuery(backend: string) {
  return {
    queryKey: queryKeys.instances(backend),
    queryFn: () => unwrap(backendClient(backend).GET('/api/v1/instances')).then((r) => r.items),
    refetchInterval: POLL.instanceList,
  }
}

export function useInstances(backend: string) {
  return useQuery(instancesQuery(backend))
}

export function useInstance(backend: string, ref: string) {
  return useQuery({
    queryKey: queryKeys.instance(backend, ref),
    queryFn: () =>
      unwrap(
        backendClient(backend).GET('/api/v1/instances/{ref}', { params: { path: { ref } } }),
      ),
    refetchInterval: (q) => instancePollMs(q.state.data?.status),
  })
}

export function useInstanceMetrics(backend: string, ref: string, status?: InstanceStatus) {
  return useQuery({
    queryKey: queryKeys.instanceSub(backend, ref, 'metrics'),
    queryFn: () =>
      unwrap(
        backendClient(backend).GET('/api/v1/instances/{ref}/metrics', {
          params: { path: { ref } },
        }),
      ),
    refetchInterval: instancePollMs(status),
  })
}

export function useInstanceRuns(backend: string, ref: string) {
  return useQuery({
    queryKey: queryKeys.instanceSub(backend, ref, 'runs'),
    queryFn: () =>
      unwrap(
        backendClient(backend).GET('/api/v1/instances/{ref}/runs', { params: { path: { ref } } }),
      ).then((r) => r.items),
    refetchInterval: POLL.fleet,
  })
}

export function useInstanceEvents(backend: string, ref: string) {
  return useEventStream(queryKeys.instanceSub(backend, ref, 'events'), (afterId, limit) =>
    unwrap(
      backendClient(backend).GET('/api/v1/instances/{ref}/events', {
        params: { path: { ref }, query: { limit, after_id: afterId } },
      }),
    ),
  )
}

export function useInstanceLogs(
  backend: string,
  ref: string,
  opts: { tail: number; run?: number; follow: boolean },
) {
  return useQuery({
    queryKey: queryKeys.instanceSub(backend, ref, 'logs', opts.tail, opts.run ?? 'latest'),
    queryFn: () =>
      unwrap(
        backendClient(backend).GET('/api/v1/instances/{ref}/logs', {
          params: { path: { ref }, query: { tail: opts.tail, run: opts.run } },
        }),
      ),
    refetchInterval: opts.follow ? POLL.instanceList : false,
    placeholderData: keepPreviousData,
  })
}

/** Dry-run placement; reserves nothing. Errors (422) come back as data so the form can show them. */
export function usePlan(backend: string, gpu: GpuRequest | null) {
  return useQuery({
    queryKey: queryKeys.plan(backend, gpu ?? ({} as GpuRequest)),
    queryFn: async () => {
      try {
        return await unwrap(
          backendClient(backend).POST('/api/v1/scheduling/plan', { body: gpu! }),
        )
      } catch (e) {
        if (e instanceof ApiError && e.status === 422) {
          return { schedulable: false, placement: null, reason: e.message }
        }
        throw e
      }
    },
    enabled: gpu !== null,
    placeholderData: keepPreviousData,
    refetchInterval: POLL.fleet,
  })
}

// --- mutations ---------------------------------------------------------------

export type InstanceAction = 'start' | 'stop' | 'restart'

const ACTION_VERB: Record<InstanceAction, string> = {
  start: 'Start',
  stop: 'Stop',
  restart: 'Restart',
}

function useInvalidateInstances(backend: string) {
  const qc = useQueryClient()
  return (ref?: string) => {
    // exact: the list key prefixes every instance's own queries, which are handled by ref.
    void qc.invalidateQueries({ queryKey: queryKeys.instances(backend), exact: true })
    void qc.invalidateQueries({ queryKey: queryKeys.summary(backend) })
    void qc.invalidateQueries({ queryKey: queryKeys.gpus(backend) })
    if (ref) void qc.invalidateQueries({ queryKey: queryKeys.instance(backend, ref) })
  }
}

export function useInstanceAction(backend: string) {
  const invalidate = useInvalidateInstances(backend)
  return useMutation({
    mutationFn: async (v: { ref: string; action: InstanceAction; graceS?: number }) => {
      const client = backendClient(backend)
      const path = { ref: v.ref }
      if (v.action === 'start') {
        return unwrap(client.POST('/api/v1/instances/{ref}/start', { params: { path } }))
      }
      if (v.action === 'restart') {
        return unwrap(client.POST('/api/v1/instances/{ref}/restart', { params: { path } }))
      }
      return unwrap(
        client.POST('/api/v1/instances/{ref}/stop', {
          params: { path, query: { grace_s: v.graceS } },
        }),
      )
    },
    onSuccess: (_d, v) => toast.success(`${ACTION_VERB[v.action]} requested for ${v.ref}`),
    onError: (e, v) => toast.error(`${ACTION_VERB[v.action]} ${v.ref} failed`, { description: e.message }),
    onSettled: (_d, _e, v) => invalidate(v.ref),
  })
}

export function useDeleteInstance(backend: string) {
  const invalidate = useInvalidateInstances(backend)
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { ref: string; force: boolean }) =>
      unwrap(
        backendClient(backend).DELETE('/api/v1/instances/{ref}', {
          params: { path: { ref: v.ref }, query: { force: v.force } },
        }),
      ),
    onSuccess: (_d, v) => {
      // Drop the instance's cached queries so nothing polls a 404. Deferred one tick so the
      // caller can navigate away first; removing under a mounted view would refetch it.
      const key = queryKeys.instance(backend, v.ref)
      void qc.cancelQueries({ queryKey: key })
      setTimeout(() => qc.removeQueries({ queryKey: key }), 0)
      toast.success(`Deleted ${v.ref}`)
    },
    // Confirm dialogs report failure by toast (no inline surface); the caller's
    // own onError (e.g. auto-checking "Force" on stop_timeout) still runs.
    onError: (e, v) =>
      toast.error(`Deleting ${v.ref} failed`, {
        description:
          e instanceof ApiError && e.code === 'stop_timeout'
            ? 'The instance did not stop in time. Retry with “Force” to kill it immediately.'
            : e.message,
      }),
    onSettled: () => invalidate(),
  })
}

export function useCreateInstance(backend: string) {
  const invalidate = useInvalidateInstances(backend)
  return useMutation({
    mutationFn: (v: { spec: InstanceSpec; start: boolean }) =>
      unwrap(
        backendClient(backend).POST('/api/v1/instances', {
          params: { query: { start: v.start } },
          body: v.spec,
        }),
      ),
    onSuccess: (inst) => toast.success(`Created ${inst.name}`),
    onSettled: () => invalidate(),
  })
}

export function useUpdateInstance(backend: string) {
  const invalidate = useInvalidateInstances(backend)
  return useMutation({
    mutationFn: (v: { ref: string; patch: InstanceSpecPatch }) =>
      unwrap(
        backendClient(backend).PATCH('/api/v1/instances/{ref}', {
          params: { path: { ref: v.ref } },
          body: v.patch,
        }),
      ),
    onSuccess: (inst) => toast.success(`Updated ${inst.name}`),
    onSettled: (_d, _e, v) => invalidate(v.ref),
  })
}

// --- API keys (admin) --------------------------------------------------------

export function useApiKeys(backend: string, enabled = true) {
  return useQuery({
    queryKey: ['backend', backend, 'api-keys'],
    queryFn: () => unwrap(backendClient(backend).GET('/api/v1/api-keys')).then((r) => r.items),
    refetchInterval: POLL.settled,
    enabled,
  })
}

export function useCreateApiKey(backend: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { name: string; scope: Scope }) =>
      unwrap(
        backendClient(backend).POST('/api/v1/api-keys', {
          body: { name: v.name, scopes: [v.scope] },
        }),
      ),
    onSettled: () => qc.invalidateQueries({ queryKey: ['backend', backend, 'api-keys'] }),
  })
}

export function useRevokeApiKey(backend: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; name: string }) =>
      unwrap(
        backendClient(backend).DELETE('/api/v1/api-keys/{key_id}', {
          params: { path: { key_id: v.id } },
        }),
      ),
    onSuccess: (_d, v) => toast.success(`Revoked ${v.name}`),
    onError: (e, v) => toast.error(`Revoking ${v.name} failed`, { description: e.message }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['backend', backend, 'api-keys'] })
      // Revoking the console's own key changes what it can do on this backend.
      void qc.invalidateQueries({ queryKey: backendKeys.all })
    },
  })
}
