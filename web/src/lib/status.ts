import type { InstanceStatus } from '@/api/types'
import { POLL } from './poll'

export type StatusTone = 'success' | 'info' | 'warning' | 'alert' | 'neutral' | 'danger'

export interface StatusStyle {
  label: string
  tone: StatusTone
  /** The instance is moving between states; show a spinner and poll faster. */
  transitional: boolean
}

export const STATUS_STYLES: Record<InstanceStatus, StatusStyle> = {
  running: { label: 'Running', tone: 'success', transitional: false },
  starting: { label: 'Starting', tone: 'info', transitional: true },
  scheduled: { label: 'Scheduled', tone: 'info', transitional: true },
  pending: { label: 'Pending', tone: 'warning', transitional: false },
  backoff: { label: 'Backoff', tone: 'warning', transitional: true },
  unhealthy: { label: 'Unhealthy', tone: 'alert', transitional: true },
  stopping: { label: 'Stopping', tone: 'neutral', transitional: true },
  stopped: { label: 'Stopped', tone: 'neutral', transitional: false },
  failed: { label: 'Failed', tone: 'danger', transitional: false },
}

export const TONE_CLASSES: Record<StatusTone, string> = {
  success: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  info: 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30',
  warning: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
  alert: 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30',
  neutral: 'bg-muted text-muted-foreground border-border',
  danger: 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30',
}

/** Statuses that need operator attention on the dashboard. */
export const PROBLEM_STATUSES: readonly InstanceStatus[] = [
  'failed',
  'backoff',
  'unhealthy',
  'pending',
]

export function statusStyle(status: InstanceStatus): StatusStyle {
  return STATUS_STYLES[status]
}

/** Poll interval for an instance detail view. */
export function instancePollMs(status: InstanceStatus | undefined): number {
  return status && STATUS_STYLES[status].transitional ? POLL.instanceBusy : POLL.live
}
