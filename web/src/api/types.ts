import type { components } from './schema'

type Schemas = components['schemas']

export type InstanceStatus = Schemas['InstanceStatus']
export type InstanceView = Schemas['InstanceView']
export type InstanceSpec = Schemas['InstanceSpec']
export type GpuView = Schemas['GpuView']
export type MetricsSummary = Schemas['MetricsSummary']
export type ErrorBody = Schemas['ErrorBody']
export type InstanceSpecPatch = Schemas['InstanceSpecPatch']
export type GpuRequest = Schemas['GpuRequest']
export type HealthOverride = Schemas['HealthOverride']
export type RestartOverride = Schemas['RestartOverride']
export type PlacementView = Schemas['PlacementView']
export type RunView = Schemas['RunView']
export type EventView = Schemas['EventView']
export type InstanceMetrics = Schemas['InstanceMetrics']
export type GpuSummary = Schemas['GpuSummary']
export type RuntimeSummary = Schemas['RuntimeSummary']
export type RuntimeEngine = RuntimeSummary['engine']
export type OmniOptions = Schemas['OmniOptions']
export type VllmStats = Schemas['VllmStats']
export type RuntimeDetail = Schemas['RuntimeDetail']
export type RuntimeEnv = Schemas['RuntimeEnv']
export type RuntimeModels = Schemas['RuntimeModels']
export type CachedModel = Schemas['CachedModel']
export type CachedRevision = Schemas['CachedRevision']
export type PlanResult = Schemas['PlanResult']
export type ApiKeyView = Schemas['ApiKeyView']
export type ApiKeyCreated = Schemas['ApiKeyCreated']

export type Scope = 'read' | 'write' | 'admin'

/** A configured backend as reported by the control plane (never includes URLs or keys). */
export interface BackendStatus {
  id: string
  name: string
  reachable: boolean
  ready: boolean
  version: string | null
  scopes: Scope[]
  /** Public 8-hex prefix of the key this console uses for the backend. */
  key_prefix: string | null
  error: string | null
}
