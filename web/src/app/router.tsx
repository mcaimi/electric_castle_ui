import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from '@tanstack/react-router'
import { BackendLayout } from '@/app/backend-layout'
import { NotFound } from '@/components/not-found'
import { FleetPage } from '@/features/fleet/fleet-page'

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

const routeTree = rootRoute.addChildren([
  fleetRoute,
  backendRoute,
])

export const router = createRouter({ routeTree, defaultPreload: 'intent' })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
