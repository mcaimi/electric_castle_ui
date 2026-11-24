import { Link } from '@tanstack/react-router'
import { Card } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Mono, RelativeTime } from '@/components/common'
import type { EventView } from '@/api/types'

const DATA_PREVIEW = 160

/** Event payloads can be whole specs; show a one-line preview and expand on demand. */
function EventData({ data }: { data: Record<string, unknown> }) {
  const json = JSON.stringify(data)
  if (json.length <= DATA_PREVIEW) {
    return <Mono className="text-muted-foreground break-all">{json}</Mono>
  }
  return (
    <details className="group">
      <summary className="text-muted-foreground cursor-pointer list-none font-mono text-xs break-all">
        <span className="group-open:hidden">{json.slice(0, DATA_PREVIEW)}… </span>
        <span className="text-foreground underline-offset-2 group-open:hidden hover:underline">show</span>
        <span className="text-foreground hidden underline-offset-2 group-open:inline hover:underline">hide</span>
      </summary>
      <pre className="bg-muted/40 mt-2 overflow-x-auto rounded-md p-3 font-mono text-xs">
        {JSON.stringify(data, null, 2)}
      </pre>
    </details>
  )
}

export function shortType(type: string): string {
  return type.replace(/^instance\./, '')
}

/**
 * Events, newest first. Pass `instances` (id → name) to add an instance column; ids that are
 * no longer known (deleted instances) show as a short id.
 */
export function EventsTable({
  events,
  backend,
  instances,
  empty = 'No events.',
}: {
  events: EventView[]
  backend: string
  instances?: Map<string, string>
  empty?: string
}) {
  const rows = [...events].reverse()
  const withInstance = instances !== undefined
  return (
    <Card className="py-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-36">When</TableHead>
            {withInstance && <TableHead className="w-44">Instance</TableHead>}
            <TableHead className="w-56">Event</TableHead>
            <TableHead>Details</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={withInstance ? 4 : 3} className="text-muted-foreground h-20 text-center">
                {empty}
              </TableCell>
            </TableRow>
          )}
          {rows.map((e) => {
            const name = e.instance_id ? instances?.get(e.instance_id) : undefined
            return (
              <TableRow key={e.id}>
                <TableCell className="align-top text-sm whitespace-nowrap">
                  <RelativeTime iso={e.ts} />
                </TableCell>
                {withInstance && (
                  <TableCell className="align-top">
                    {name ? (
                      <Link
                        to="/b/$backend/instances/$ref"
                        params={{ backend, ref: name }}
                        className="font-medium hover:underline"
                      >
                        {name}
                      </Link>
                    ) : e.instance_id ? (
                      <Mono className="text-muted-foreground" >{e.instance_id.slice(0, 8)} (deleted)</Mono>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                )}
                <TableCell className="align-top">
                  <Mono>{shortType(e.type)}</Mono>
                  {e.from_status && e.to_status && (
                    <div className="text-muted-foreground text-xs">
                      {e.from_status} → {e.to_status}
                    </div>
                  )}
                </TableCell>
                <TableCell className="w-full max-w-0 align-top text-sm whitespace-normal">
                  {e.message && <p className="break-words">{e.message}</p>}
                  {e.data && <EventData data={e.data} />}
                  {!e.message && !e.data && '—'}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </Card>
  )
}
