import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { backendClient, unwrap } from './client'
import type { EventView } from './types'
import { POLL } from '@/lib/poll'

export const EVENT_PAGE = 500
export const EVENT_KEEP = 1_000
/** Upper bound of pages per poll, so a wide time range can't turn into an unbounded crawl. */
export const EVENT_MAX_PAGES = 20

type FetchPage = (afterId: number | undefined, limit: number) => Promise<{ items: EventView[] }>

/**
 * Pull events forward from `afterId`, page by page, keeping the newest `keep`. Events
 * endpoints are oldest-first and paged by `after_id`, so the last seen id is the cursor.
 */
export async function pullForward(
  existing: EventView[],
  fetchPage: FetchPage,
  { page = EVENT_PAGE, keep = EVENT_KEEP, maxPages = EVENT_MAX_PAGES } = {},
): Promise<{ events: EventView[]; catchingUp: boolean }> {
  let events = existing
  for (let i = 0; i < maxPages; i++) {
    const batch = await fetchPage(events.at(-1)?.id, page)
    events = [...events, ...batch.items].slice(-keep)
    if (batch.items.length < page) return { events, catchingUp: false }
  }
  return { events, catchingUp: true }
}

export interface EventStream {
  events: EventView[]
  /** The last pull hit the page budget; more events are waiting past the cursor. */
  catchingUp: boolean
}

/** Polled, incremental event stream cached under `key`. */
export function useEventStream(key: QueryKey, fetchPage: FetchPage, live = true) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: key,
    queryFn: async (): Promise<EventStream> => {
      const prev = qc.getQueryData<EventStream>(key)
      return pullForward(prev?.events ?? [], fetchPage)
    },
    // Keep pulling quickly until caught up, then settle to the normal poll.
    refetchInterval: (q) =>
      q.state.data?.catchingUp ? POLL.eventCatchup : live ? POLL.live : false,
  })
}

export interface EventFilter {
  instanceId: string | null
  types: string[]
  /** ISO timestamp lower bound, fixed when the filter is chosen. */
  since: string | null
}

export function useBackendEvents(backend: string, filter: EventFilter, live: boolean) {
  return useEventStream(
    ['backend', backend, 'events', filter],
    (afterId, limit) =>
      unwrap(
        backendClient(backend).GET('/api/v1/events', {
          params: {
            query: {
              limit,
              after_id: afterId,
              instance_id: filter.instanceId ?? undefined,
              type: filter.types.length ? filter.types : undefined,
              since: filter.since ?? undefined,
            },
          },
        }),
      ),
    live,
  )
}

/** Event types emitted by electric_castle, grouped for the filter menu. */
export const EVENT_TYPES = [
  'instance.status',
  'instance.created',
  'instance.updated',
  'instance.deleted',
  'instance.start_requested',
  'instance.stop_requested',
  'instance.restart_requested',
  'instance.unschedulable',
  'instance.gpu_release_timeout',
  'orphan.killed',
  'orphan.adopted',
  'orphan.ignored',
  'runtime.rescanned',
] as const
