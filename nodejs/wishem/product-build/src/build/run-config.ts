import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defaultServerConditions } from 'vite'
import type { InlineConfig, Plugin } from 'vite'

export const PRODUCT_CODE_MODULE_ID = 'virtual:wishem-product-code'

// Two folders below the package root in `src/build` and in `dist/build`.
const PACKAGE_ROOT = resolve(import.meta.dirname, '..', '..')
const MAIN = resolve(PACKAGE_ROOT, 'src', 'run', 'main.ts')
const RESOLVED = `\0${PRODUCT_CODE_MODULE_ID}`

/** The module `virtual:wishem-product-code`: the behaviors of the product code. It replaces `product-code.ts`. */
const productCodePlugin = (productCodeUrl: string | undefined): Plugin => ({
  name: 'wishem-product-code',
  enforce: 'pre',
  resolveId: (id, importer) =>
    id === PRODUCT_CODE_MODULE_ID || (id === './product-code.js' && importer === MAIN) ? RESOLVED : undefined,
  load: (id) => {
    if (id !== RESOLVED) {
      return undefined
    }
    return productCodeUrl === undefined ? 'export const behaviors = []' : (
        `export { behaviors } from ${JSON.stringify(fileURLToPath(productCodeUrl))}`
      )
  },
})

export interface RunConfigOptions {
  /** A `file:` URL of the product code. */
  productCodeUrl?: string | undefined
  /** The build folder. The build writes `run.mjs` and keeps the other files. */
  outDir: string
}

/** The Vite settings that build the product process into `run.mjs`. */
export const runConfig = (options: RunConfigOptions): InlineConfig => ({
  root: PACKAGE_ROOT,
  configFile: false,
  logLevel: 'warn',
  plugins: [productCodePlugin(options.productCodeUrl)],
  resolve: { conditions: ['source'] },
  ssr: {
    noExternal: true,
    target: 'node',
    resolve: { conditions: ['source', ...defaultServerConditions] },
  },
  build: {
    ssr: MAIN,
    outDir: options.outDir,
    emptyOutDir: false,
    minify: false,
    sourcemap: false,
    target: 'node24',
    rolldownOptions: {
      output: { entryFileNames: 'run.mjs', format: 'es', codeSplitting: false },
    },
  },
})
