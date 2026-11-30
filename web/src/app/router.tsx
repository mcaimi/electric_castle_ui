import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
} from '@tanstack/react-router'
import { BackendLayout } from '@/app/backend-layout'
import { NotFound } from '@/components/not-found'
import { FleetPage } from '@/features/fleet/fleet-page'

// Feature pages load on demand so the first paint only ships the shell.
const dashboard = () => import('@/features/dashboard/dashboard-page')
const gpus = () => import('@/features/gpus/gpus-page')
const instances = () => import('@/features/instances/instances-page')
const instanceDetail = () => import('@/features/instances/instance-detail')
const instanceForms = () => import('@/features/instances/instance-form-pages')
const runtimes = () => import('@/features/runtimes/runtimes-page')
const events = () => import('@/features/events/events-page')
const apiKeys = () => import('@/features/api-keys/api-keys-page')

const rootRoute = createRootRoute({
  component: Outlet,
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
])

export const router = createRouter({ routeTree, defaultPreload: 'intent' })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
