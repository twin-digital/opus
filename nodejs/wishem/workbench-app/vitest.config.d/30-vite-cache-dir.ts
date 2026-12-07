import { defineConfig } from 'vitest/config'

// Each test file gets its own Vite cache folder, so parallel test files never share one dependency cache.
export default defineConfig({
  test: {
    globalSetup: ['./src/test-setup/vite-cache-global.ts'],
    setupFiles: ['./src/test-setup/vite-cache-dir.ts'],
  },
})
