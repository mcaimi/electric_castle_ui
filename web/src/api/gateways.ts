import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import { unwrap } from './client'
import { fetchGateways, gatewayClient } from './gateway-client'
import { POLL } from '@/lib/poll'
import { versionAtLeast } from '@/lib/version'
import type {
  GatewayStatus,
  GwDiscoverIn,
  GwEndpointIn,
  GwEndpointPatch,
  GwKeyIn,
  GwKeyPatch,
  GwMcpServerIn,
  GwMcpServerPatch,
  GwModel,
  GwModelIn,
  GwModelPatch,
  GwUsageQuery,
} from './gateway-types'

export const gatewayKeys = {
  all: ['gateways'] as const,
  gateway: (g: string) => ['gateway', g] as const,
  endpoints: (g: string) => ['gateway', g, 'endpoints'] as const,
  models: (g: string) => ['gateway', g, 'models'] as const,
  keys: (g: string) => ['gateway', g, 'keys'] as const,
  usage: (g: string, q?: GwUsageQuery) =>
    (q ? ['gateway', g, 'usage', q] : ['gateway', g, 'usage']) as QueryKey,
  mcpServers: (g: string) => ['gateway', g, 'mcp'] as const,
  mcpTools: (g: string, id: number) => ['gateway', g, 'mcp', id, 'tools'] as const,
}

export function useGateways() {
  return useQuery({
    queryKey: gatewayKeys.all,
    queryFn: fetchGateways,
    refetchInterval: POLL.fleet,
  })
}

export function useGateway(gatewayId: string): GatewayStatus | undefined {
  const { data } = useGateways()
  return data?.find((g) => g.id === gatewayId)
}

/** Gateway features that depend on its version. */
export interface GatewayFeatures {
  /** Model capabilities, image/speech endpoints, unit prices and media usage (0.2.0). */
  media: boolean
}

export function gatewayFeatures(g: GatewayStatus | undefined): GatewayFeatures {
  return { media: versionAtLeast(g?.version, '0.2.0') }
}

export function useGatewayFeatures(gatewayId: string): GatewayFeatures {
  return gatewayFeatures(useGateway(gatewayId))
}

/** Admin calls only make sense once the control plane's admin key is accepted. */
export function isUsable(g: GatewayStatus | undefined): boolean {
  return !!g && g.reachable && g.authorized
}

// --- reads -------------------------------------------------------------------

export function endpointsQuery(g: string) {
  return {
    queryKey: gatewayKeys.endpoints(g),
    queryFn: () => unwrap(gatewayClient(g).GET('/admin/backends')),
    refetchInterval: POLL.gatewayList,
  }
}

export function modelsQuery(g: string) {
  return {
    queryKey: gatewayKeys.models(g),
    queryFn: async () => (await unwrap(gatewayClient(g).GET('/admin/models'))) as GwModel[],
    refetchInterval: POLL.gatewayList,
  }
}

export function keysQuery(g: string) {
  return {
    queryKey: gatewayKeys.keys(g),
    queryFn: () => unwrap(gatewayClient(g).GET('/admin/keys')),
    refetchInterval: POLL.gatewayList,
  }
}

export function usageQuery(g: string, q: GwUsageQuery) {
  return {
    queryKey: gatewayKeys.usage(g, q),
    queryFn: () => unwrap(gatewayClient(g).GET('/admin/usage', { params: { query: q } })),
    refetchInterval: POLL.settled,
    placeholderData: keepPreviousData,
  }
}

export function useGwEndpoints(g: string, enabled = true) {
  return useQuery({ ...endpointsQuery(g), enabled })
}

export function useGwModels(g: string, enabled = true) {
  return useQuery({ ...modelsQuery(g), enabled })
}

export function useGwKeys(g: string, enabled = true) {
  return useQuery({ ...keysQuery(g), enabled })
}

export function useGwUsage(g: string, q: GwUsageQuery, enabled = true) {
  return useQuery({ ...usageQuery(g, q), enabled })
}

export function useGwMcpServers(g: string, enabled = true) {
  return useQuery({
    queryKey: gatewayKeys.mcpServers(g),
    queryFn: () => unwrap(gatewayClient(g).GET('/admin/mcp-servers')),
    refetchInterval: POLL.gatewayList,
    enabled,
  })
}

/** What an endpoint serves upstream (listing only, nothing is published). Not polled. */
export function useGwUpstreamModels(g: string, endpointId: number | null) {
  return useQuery({
    queryKey: [...gatewayKeys.endpoints(g), endpointId, 'upstream'],
    queryFn: () =>
      unwrap(
        gatewayClient(g).POST('/admin/backends/{backend_id}/discover', {
          params: { path: { backend_id: endpointId! } },
          body: { publish: false, prefix: '' },
        }),
      ).then((r) => r.upstream_models),
    enabled: endpointId != null,
    staleTime: 60_000,
    retry: false,
  })
}

/** Live tool listing (the gateway calls the MCP server); fetched on demand, not polled. */
export function useGwMcpTools(g: string, serverId: number | null) {
  return useQuery({
    queryKey: gatewayKeys.mcpTools(g, serverId ?? -1),
    queryFn: () =>
      unwrap(
        gatewayClient(g).GET('/admin/mcp-servers/{server_id}/tools', {
          params: { path: { server_id: serverId! } },
        }),
      ),
    enabled: serverId != null,
    staleTime: 60_000,
    retry: false,
  })
}

/** The same per-gateway query across several gateways, results aligned with `gateways`. */
export function useAcrossGateways<T>(
  gateways: GatewayStatus[],
  build: (g: string) => { queryKey: QueryKey; queryFn: () => Promise<T> },
) {
  return useQueries({
    queries: gateways.map((g) => ({ ...build(g.id), enabled: isUsable(g) })),
  })
}

// --- mutations ---------------------------------------------------------------

function useGwMutation<V, R>(
  fn: (v: V) => Promise<R>,
  opts: {
    invalidate: QueryKey[]
    success?: (v: V, r: R) => string | null
    failure?: (v: V) => string
  },
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (r, v) => {
      const msg = opts.success?.(v, r)
      if (msg) toast.success(msg)
    },
    onError: (e, v) => {
      if (opts.failure) toast.error(opts.failure(v), { description: e.message })
    },
    onSettled: () => {
      for (const key of opts.invalidate) void qc.invalidateQueries({ queryKey: key })
    },
  })
}

export function useCreateEndpoint(g: string) {
  return useGwMutation((body: GwEndpointIn) => unwrap(gatewayClient(g).POST('/admin/backends', { body })), {
    invalidate: [gatewayKeys.endpoints(g)],
  })
}

export function useUpdateEndpoint(g: string) {
  return useGwMutation((v: { id: number; name: string; patch: GwEndpointPatch }) =>
      unwrap(
        gatewayClient(g).PATCH('/admin/backends/{backend_id}', {
          params: { path: { backend_id: v.id } },
          body: v.patch,
        }),
      ),
    {
      invalidate: [gatewayKeys.endpoints(g)],
      success: (v) => `Updated ${v.name}`,
    },
  )
}

export function useDeleteEndpoint(g: string) {
  return useGwMutation((v: { id: number; name: string }) =>
      unwrap(
        gatewayClient(g).DELETE('/admin/backends/{backend_id}', {
          params: { path: { backend_id: v.id } },
        }),
      ),
    {
      // Deleting an endpoint deletes its models, which key grants may name.
      invalidate: [gatewayKeys.endpoints(g), gatewayKeys.models(g), gatewayKeys.keys(g)],
      success: (v) => `Deleted ${v.name}`,
      failure: (v) => `Deleting ${v.name} failed`,
    },
  )
}

export function useDiscover(g: string) {
  return useGwMutation((v: { id: number; body: GwDiscoverIn }) =>
      unwrap(
        gatewayClient(g).POST('/admin/backends/{backend_id}/discover', {
          params: { path: { backend_id: v.id } },
          body: v.body,
        }),
      ),
    { invalidate: [gatewayKeys.models(g)] },
  )
}

export function useCreateModel(g: string) {
  return useGwMutation((body: GwModelIn) => unwrap(gatewayClient(g).POST('/admin/models', { body })), {
    invalidate: [gatewayKeys.models(g)],
  })
}

export function useUpdateModel(g: string) {
  return useGwMutation((v: { id: number; name: string; patch: GwModelPatch }) =>
      unwrap(
        gatewayClient(g).PATCH('/admin/models/{model_id}', {
          params: { path: { model_id: v.id } },
          body: v.patch,
        }),
      ),
    {
      invalidate: [gatewayKeys.models(g)],
      success: (v) => `Updated ${v.name}`,
    },
  )
}

export function useDeleteModel(g: string) {
  return useGwMutation((v: { id: number; name: string }) =>
      unwrap(
        gatewayClient(g).DELETE('/admin/models/{model_id}', { params: { path: { model_id: v.id } } }),
      ),
    {
      invalidate: [gatewayKeys.models(g), gatewayKeys.keys(g)],
      success: (v) => `Deleted ${v.name}`,
      failure: (v) => `Deleting ${v.name} failed`,
    },
  )
}

export function useCreateKey(g: string) {
  return useGwMutation((body: GwKeyIn) => unwrap(gatewayClient(g).POST('/admin/keys', { body })), {
    invalidate: [gatewayKeys.keys(g)],
  })
}

export function useUpdateKey(g: string) {
  return useGwMutation((v: { id: number; name: string; patch: GwKeyPatch }) =>
      unwrap(
        gatewayClient(g).PATCH('/admin/keys/{key_id}', {
          params: { path: { key_id: v.id } },
          body: v.patch,
        }),
      ),
    {
      invalidate: [gatewayKeys.keys(g)],
      success: (v) => `Updated ${v.name}`,
    },
  )
}

export function useRevokeKey(g: string) {
  return useGwMutation((v: { id: number; name: string }) =>
      unwrap(gatewayClient(g).DELETE('/admin/keys/{key_id}', { params: { path: { key_id: v.id } } })),
    {
      invalidate: [gatewayKeys.keys(g)],
      success: (v) => `Revoked ${v.name}`,
      failure: (v) => `Revoking ${v.name} failed`,
    },
  )
}

export function useCreateMcpServer(g: string) {
  return useGwMutation((body: GwMcpServerIn) => unwrap(gatewayClient(g).POST('/admin/mcp-servers', { body })),
    // Creates toast at their call sites, per the mutation feedback convention
    // (see docs/frontend-architecture.md); update/delete toasts live in hooks.
    { invalidate: [gatewayKeys.mcpServers(g)] },
  )
}

export function useUpdateMcpServer(g: string) {
  return useGwMutation((v: { id: number; label: string; patch: GwMcpServerPatch }) =>
      unwrap(
        gatewayClient(g).PATCH('/admin/mcp-servers/{server_id}', {
          params: { path: { server_id: v.id } },
          body: v.patch,
        }),
      ),
    {
      invalidate: [gatewayKeys.mcpServers(g), gatewayKeys.keys(g)],
      success: (v) => `Updated ${v.label}`,
    },
  )
}

export function useDeleteMcpServer(g: string) {
  return useGwMutation((v: { id: number; label: string }) =>
      unwrap(
        gatewayClient(g).DELETE('/admin/mcp-servers/{server_id}', {
          params: { path: { server_id: v.id } },
        }),
      ),
    {
      invalidate: [gatewayKeys.mcpServers(g), gatewayKeys.keys(g)],
      success: (v) => `Deleted ${v.label}`,
      failure: (v) => `Deleting ${v.label} failed`,
    },
  )
}
