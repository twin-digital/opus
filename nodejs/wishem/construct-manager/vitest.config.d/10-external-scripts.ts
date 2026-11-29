import { defineConfig } from 'vitest/config'

// Node.js loads the folders of the tests that load scripts in process, not Vite.
export default defineConfig({
  test: {
    server: { deps: { external: [/wishem-scripts-load-/] } },
  },
})
