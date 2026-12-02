import type { ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { KeyValues } from '@/components/common'
import { gatewayKeys } from '@/api/gateways'
import type { GatewayStatus } from '@/api/gateway-types'
import { GATEWAY_STATE_LABEL, gatewayState } from './gateway-utils'

/** Shown instead of a management page while the gateway is unreachable or rejects the key. */
export function GatewayUnavailable({ gateway }: { gateway: GatewayStatus }) {
  const qc = useQueryClient()
  const state = gatewayState(gateway)
  return (
    <Card className="mx-auto max-w-xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="text-destructive size-4" />
          {GATEWAY_STATE_LABEL[state]}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          {state === 'unauthorized'
            ? 'The gateway answers, but rejects the admin key configured for it in the control plane. Fix the key in the control plane configuration.'
            : 'The control plane cannot reach this gateway. Management is unavailable until it is back.'}
        </p>
        <KeyValues
          items={[
            ['Gateway', <span className="font-mono">{gateway.id}</span>],
            ['Version', gateway.version],
            ['Error', gateway.error],
          ]}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={() => void qc.invalidateQueries({ queryKey: gatewayKeys.all })}
        >
          <RefreshCw /> Check again
        </Button>
      </CardContent>
    </Card>
  )
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  pending,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  pending?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">{children}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={(e) => {
              e.preventDefault()
              onConfirm()
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function FormError({ error }: { error: Error | null }) {
  if (!error) return null
  return (
    <p role="alert" className="text-destructive text-sm">
      {error.message}
    </p>
  )
}

export function LoopbackWarning({ url }: { url: string }) {
  return (
    <div className="flex gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>
        <span className="font-mono">{url}</span> is a loopback address: it only resolves on the node
        running the instance. A gateway on another host cannot reach it.
      </span>
    </div>
  )
}
