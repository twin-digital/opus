import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

// The tests give the virtual module of the views a stub file, so that `main.tsx` can load.
export default defineConfig({
  resolve: {
    alias: {
      'virtual:wishem-product-views': resolve(import.meta.dirname, '..', 'src', 'page', 'virtual-views.stub.ts'),
    },
  },
})
