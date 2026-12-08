import { defineConfig } from 'vitest/config'

// The tests in tests/ run with node --test (test:ui).
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
})
