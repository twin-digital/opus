import { defineConfig } from 'vitest/config'

// The guide tests in tests/ run with node --test (test:ui).
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
})
