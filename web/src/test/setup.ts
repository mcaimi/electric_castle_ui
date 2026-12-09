import '@testing-library/jest-dom/vitest'

// jsdom lacks ResizeObserver; Radix dialogs (useSize) need it.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver
