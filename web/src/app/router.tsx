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
const gpus = () => import('@/features/gpus/gpus-page')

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

const routeTree = rootRoute.addChildren([
  fleetRoute,
  backendRoute.addChildren([
    gpusRoute,
    gpuDetailRoute,
  ]),
])

export const router = createRouter({ routeTree, defaultPreload: 'intent' })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
