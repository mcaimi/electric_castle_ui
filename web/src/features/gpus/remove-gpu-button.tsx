import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Mono } from '@/components/common'
import { hasScope, useBackend } from '@/api/backends'
import { useDeleteGpu } from '@/api/queries'
import type { GpuView } from '@/api/types'

/**
 * Removes a GPU that is no longer detected from the inventory. Rendered only for
 * admins, and only for GPUs with `present: false`.
 */
export function RemoveGpuButton({
  backend,
  gpu,
  variant = 'button',
  afterRemove,
}: {
  backend: string
  gpu: Pick<GpuView, 'uuid' | 'index' | 'name' | 'present'>
  variant?: 'button' | 'icon'
  afterRemove?: () => void
}) {
  const isAdmin = hasScope(useBackend(backend), 'admin')
  const remove = useDeleteGpu(backend)
  const [open, setOpen] = useState(false)
  if (!isAdmin || gpu.present) return null

  const label = `GPU ${gpu.index} · ${gpu.name}`
  return (
    <>
      {variant === 'icon' ? (
        <Button
          size="icon-xs"
          variant="ghost"
          className="text-destructive"
          aria-label={`Remove ${label}`}
          title="Remove from inventory"
          onClick={() => setOpen(true)}
        >
          <Trash2 />
        </Button>
      ) : (
        <Button size="sm" variant="destructive" onClick={() => setOpen(true)}>
          <Trash2 /> Remove
        </Button>
      )}
      <ConfirmDialog
        open={open}
        title={`Remove ${label}?`}
        confirmLabel="Remove"
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(
            { uuid: gpu.uuid, label },
            {
              onSuccess: () => {
                setOpen(false)
                afterRemove?.()
              },
            },
          )
        }
        onClose={() => setOpen(false)}
      >
        <p>
          <Mono>{gpu.uuid}</Mono> is no longer detected. Removing it deletes it from the
          inventory, together with any MIG slices that are also missing.
        </p>
        <p>If the device comes back, the next inventory sync adds it again.</p>
      </ConfirmDialog>
    </>
  )
}
