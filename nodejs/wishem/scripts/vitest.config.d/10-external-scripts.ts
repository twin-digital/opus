import { defineConfig } from 'vitest/config'

// The folders of the loader tests load with Node.js, not with Vite.
export default defineConfig({
  test: {
    server: { deps: { external: [/wishem-scripts-load-/] } },
  },
})
