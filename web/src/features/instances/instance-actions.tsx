import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { MoreHorizontal, Pencil, Play, RotateCw, Square, Trash2, OctagonX } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ApiError } from '@/api/client'
import { hasScope, useBackend } from '@/api/backends'
import { useDeleteInstance, useInstanceAction } from '@/api/queries'
import type { InstanceView } from '@/api/types'

export interface ActionAvailability {
  start: boolean
  stop: boolean
  restart: boolean
}

/** Which lifecycle actions make sense for an instance's current state. */
export function availableActions(inst: Pick<InstanceView, 'status' | 'desired_state'>): ActionAvailability {
  const wantsRunning = inst.desired_state === 'running'
  return {
    // start also relaunches a FAILED instance whose desired state is still running
    start: !wantsRunning || inst.status === 'failed',
    stop: wantsRunning && inst.status !== 'stopped',
    restart: wantsRunning && inst.status !== 'pending' && inst.status !== 'failed',
  }
}

export function useCanWrite(backendId: string): boolean {
  return hasScope(useBackend(backendId), 'write')
}

/** Inline buttons (detail header) or a compact menu (table rows). */
export function InstanceActions({
  backend,
  instance,
  variant,
  afterDelete,
}: {
  backend: string
  instance: InstanceView
  variant: 'buttons' | 'menu'
  afterDelete?: () => void
}) {
  const canWrite = useCanWrite(backend)
  const action = useInstanceAction(backend)
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)
  if (!canWrite) return null

  const ref = instance.name
  const avail = availableActions(instance)
  const busy = action.isPending
  const run = (a: 'start' | 'stop' | 'restart', graceS?: number) =>
    action.mutate({ ref, action: a, graceS })
  const edit = () =>
    navigate({ to: '/b/$backend/instances/$ref/edit', params: { backend, ref } })

  const dialog = (
    <DeleteDialog
      backend={backend}
      instanceRef={ref}
      open={deleting}
      onOpenChange={setDeleting}
      onDeleted={afterDelete}
    />
  )

  if (variant === 'menu') {
    return (
      <>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${ref}`}>
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {avail.start && (
              <DropdownMenuItem onSelect={() => run('start')}>
                <Play /> Start
              </DropdownMenuItem>
            )}
            {avail.restart && (
              <DropdownMenuItem onSelect={() => run('restart')}>
                <RotateCw /> Restart
              </DropdownMenuItem>
            )}
            {avail.stop && (
              <>
                <DropdownMenuItem onSelect={() => run('stop')}>
                  <Square /> Stop
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => run('stop', 0)}>
                  <OctagonX /> Stop now (no grace)
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuItem onSelect={edit}>
              <Pencil /> Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {dialog}
      </>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {avail.start && (
        <Button size="sm" onClick={() => run('start')} disabled={busy}>
          <Play /> Start
        </Button>
      )}
      {avail.restart && (
        <Button size="sm" variant="outline" onClick={() => run('restart')} disabled={busy}>
          <RotateCw /> Restart
        </Button>
      )}
      {avail.stop && (
        <Button size="sm" variant="outline" onClick={() => run('stop')} disabled={busy}>
          <Square /> Stop
        </Button>
      )}
      <Button size="sm" variant="outline" onClick={edit}>
        <Pencil /> Edit
      </Button>
      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setDeleting(true)}>
        <Trash2 /> Delete
      </Button>
      {dialog}
    </div>
  )
}

function DeleteDialog({
  backend,
  instanceRef,
  open,
  onOpenChange,
  onDeleted,
}: {
  backend: string
  instanceRef: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted?: () => void
}) {
  const [force, setForce] = useState(false)
  const del = useDeleteInstance(backend)
  const timedOut = del.error instanceof ApiError && del.error.code === 'stop_timeout'

  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) del.reset()
        onOpenChange(o)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {instanceRef}?</AlertDialogTitle>
          <AlertDialogDescription>
            The instance is stopped (if running), then its spec, runs and events are removed. This
            cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex items-center gap-2">
          <Checkbox id="force-delete" checked={force} onCheckedChange={(c) => setForce(c === true)} />
          <Label htmlFor="force-delete" className="font-normal">
            Force: kill without a grace period
          </Label>
        </div>
        {del.error && (
          <p role="alert" className="text-destructive text-sm">
            {timedOut
              ? 'The instance did not stop in time. Retry with “Force” to kill it immediately.'
              : del.error.message}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={del.isPending}
            onClick={(e) => {
              e.preventDefault()
              del.mutate(
                { ref: instanceRef, force },
                {
                  onSuccess: () => {
                    onOpenChange(false)
                    onDeleted?.()
                  },
                  onError: (err) => {
                    if (err instanceof ApiError && err.code === 'stop_timeout') setForce(true)
                  },
                },
              )
            }}
          >
            {del.isPending ? 'Deleting…' : 'Delete'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
