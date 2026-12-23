import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
} from '@tanstack/react-router'
import { AppShell } from '@/app/app-shell'
import { RouteError } from '@/app/error-boundary'
import { BackendLayout } from '@/app/backend-layout'
import { GatewayLayout } from '@/app/gateway-layout'
import { NotFound } from '@/components/not-found'
import { FleetPage } from '@/features/fleet/fleet-page'
import type { GwUsageEndpoint } from '@/api/gateway-types'
import { isUsageEndpoint } from '@/features/gateways/gateway-utils'

// Feature pages load on demand so the first paint only ships the shell.
const dashboard = () => import('@/features/dashboard/dashboard-page')
const gpus = () => import('@/features/gpus/gpus-page')
const instances = () => import('@/features/instances/instances-page')
const instanceDetail = () => import('@/features/instances/instance-detail')
const instanceForms = () => import('@/features/instances/instance-form-pages')
const runtimes = () => import('@/features/runtimes/runtimes-page')
const events = () => import('@/features/events/events-page')
const apiKeys = () => import('@/features/api-keys/api-keys-page')
const gwDashboard = () => import('@/features/gateways/gateway-dashboard')
const gwOverview = () => import('@/features/gateways/gateway-overview')
const gwEndpoints = () => import('@/features/gateways/gateway-endpoints')
const gwModels = () => import('@/features/gateways/gateway-models')
const gwKeys = () => import('@/features/gateways/gateway-keys')
const gwUsage = () => import('@/features/gateways/gateway-usage')
const gwMcp = () => import('@/features/gateways/gateway-mcp')

const rootRoute = createRootRoute({
  component: AppShell,
  notFoundComponent: () => <NotFound />,
})

const fleetRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: FleetPage,
})

export const backendRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/b/$backend',
  component: BackendLayout,
})

const dashboardRoute = createRoute({
  getParentRoute: () => backendRoute,
  path: '/',
  component: lazyRouteComponent(dashboard, 'DashboardPage'),
})

const gpusRoute = createRoute({
  getParentRoute: () => backendRoute,
  path: '/gpus',
  component: lazyRouteComponent(gpus, 'GpusPage'),
})

const gpuDetailRoute = createRoute({
  getParentRoute: () => backendRoute,
  path: '/gpus/$uuid',
  component: lazyRouteComponent(gpus, 'GpuDetailPage'),
})

const instancesRoute = createRoute({
  getParentRoute: () => backendRoute,
  path: '/instances',
  component: lazyRouteComponent(instances, 'InstancesPage'),
})

const instanceCreateRoute = createRoute({
  getParentRoute: () => backendRoute,
  path: '/instances/new',
  component: lazyRouteComponent(instanceForms, 'InstanceCreatePage'),
})

const instanceDetailRoute = createRoute({
  getParentRoute: () => backendRoute,
  path: '/instances/$ref',
  component: lazyRouteComponent(instanceDetail, 'InstanceDetailPage'),
})

const instanceEditRoute = createRoute({
  getParentRoute: () => backendRoute,
  path: '/instances/$ref/edit',
  component: lazyRouteComponent(instanceForms, 'InstanceEditPage'),
})

const runtimesRoute = createRoute({
  getParentRoute: () => backendRoute,
  path: '/runtimes',
  component: lazyRouteComponent(runtimes, 'RuntimesPage'),
})

const runtimeDetailRoute = createRoute({
  getParentRoute: () => backendRoute,
  path: '/runtimes/$name',
  component: lazyRouteComponent(runtimes, 'RuntimeDetailPage'),
})

const eventsRoute = createRoute({
  getParentRoute: () => backendRoute,
  path: '/events',
  component: lazyRouteComponent(events, 'EventsPage'),
})

const apiKeysRoute = createRoute({
  getParentRoute: () => backendRoute,
  path: '/api-keys',
  component: lazyRouteComponent(apiKeys, 'ApiKeysPage'),
})

const gatewaysRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/g',
  component: lazyRouteComponent(gwDashboard, 'GatewayDashboardPage'),
})

export const gatewayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/g/$gateway',
  component: GatewayLayout,
})

const gwOverviewRoute = createRoute({
  getParentRoute: () => gatewayRoute,
  path: '/',
  component: lazyRouteComponent(gwOverview, 'GatewayOverviewPage'),
})

const gwEndpointsRoute = createRoute({
  getParentRoute: () => gatewayRoute,
  path: '/endpoints',
  component: lazyRouteComponent(gwEndpoints, 'GatewayEndpointsPage'),
})

const gwModelsRoute = createRoute({
  getParentRoute: () => gatewayRoute,
  path: '/models',
  component: lazyRouteComponent(gwModels, 'GatewayModelsPage'),
})

const gwKeysRoute = createRoute({
  getParentRoute: () => gatewayRoute,
  path: '/keys',
  component: lazyRouteComponent(gwKeys, 'GatewayKeysPage'),
})

const gwUsageRoute = createRoute({
  getParentRoute: () => gatewayRoute,
  path: '/usage',
  component: lazyRouteComponent(gwUsage, 'GatewayUsagePage'),
  validateSearch: (
    search: Record<string, unknown>,
  ): { key?: number; model?: string; endpoint?: GwUsageEndpoint } => ({
    key: typeof search.key === 'number' ? search.key : undefined,
    model: typeof search.model === 'string' ? search.model : undefined,
    endpoint: isUsageEndpoint(search.endpoint) ? search.endpoint : undefined,
  }),
})

const gwMcpRoute = createRoute({
  getParentRoute: () => gatewayRoute,
  path: '/mcp',
  component: lazyRouteComponent(gwMcp, 'GatewayMcpPage'),
})

const routeTree = rootRoute.addChildren([
  fleetRoute,
  backendRoute.addChildren([
    dashboardRoute,
    gpusRoute,
    gpuDetailRoute,
    instancesRoute,
    instanceCreateRoute,
    instanceDetailRoute,
    instanceEditRoute,
    runtimesRoute,
    runtimeDetailRoute,
    eventsRoute,
    apiKeysRoute,
  ]),
  gatewaysRoute,
  gatewayRoute.addChildren([
    gwOverviewRoute,
    gwEndpointsRoute,
    gwModelsRoute,
    gwKeysRoute,
    gwUsageRoute,
    gwMcpRoute,
  ]),
])

// A render crash in any page lands in the shared fallback instead of a blank screen.
export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  defaultErrorComponent: RouteError,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
