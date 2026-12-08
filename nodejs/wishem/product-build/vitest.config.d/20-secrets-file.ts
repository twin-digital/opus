import { defineConfig } from 'vitest/config'

// Each test file gets its own secret store file, so no test reads the store of the user.
export default defineConfig({
  test: {
    setupFiles: ['./src/test-setup/secrets-file.ts'],
  },
})
