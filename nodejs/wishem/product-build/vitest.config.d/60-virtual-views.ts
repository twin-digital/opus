import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

// The tests give the virtual modules of the page stub files, so that `main.tsx` can load.
export default defineConfig({
  resolve: {
    alias: {
      'virtual:wishem-product-input-maps': resolve(import.meta.dirname, '../src/page/virtual-input-maps.stub.ts'),
      'virtual:wishem-product-views': resolve(import.meta.dirname, '..', 'src', 'page', 'virtual-views.stub.ts'),
    },
  },
})
