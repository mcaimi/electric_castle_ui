import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// The control plane (electric_castle_ctrlplane) proxies /ui-api to the electric_castle backends.
const consoleServer = process.env.EC_UI_DEV_SERVER ?? 'http://127.0.0.1:8900'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  server: {
    proxy: { '/ui-api': { target: consoleServer, changeOrigin: false } },
  },
  build: {
    outDir: 'dist',
    // The entry chunk is the framework baseline (React DOM, TanStack, Radix); pages load lazily.
    chunkSizeWarningLimit: 600,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
})
