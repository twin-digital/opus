import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { defaultServerConditions } from 'vite'
import type { InlineConfig, Plugin } from 'vite'

export const PRODUCT_SCRIPTS_MODULE_ID = 'virtual:wishem-product-scripts'

// Two folders below the package root in `src/build` and in `dist/build`.
const PACKAGE_ROOT = resolve(import.meta.dirname, '..', '..')
const MAIN = resolve(PACKAGE_ROOT, 'src', 'run', 'main.ts')
const RESOLVED = `\0${PRODUCT_SCRIPTS_MODULE_ID}`
const SIDECAR_SUFFIX = '.script.json'

/** The module text that imports each code file and each sidecar of the folder, in the order of the names. */
const scriptSourcesModule = (folder: string): string => {
  const names = readdirSync(folder)
    .filter((name) => name.endsWith(SIDECAR_SUFFIX))
    .sort()
    .map((name) => name.slice(0, -SIDECAR_SUFFIX.length))
  const imports = names.map(
    (name, index) => `import * as code${String(index)} from ${JSON.stringify(join(folder, `${name}.ts`))}`,
  )
  const sources = names.map((name, index) => {
    const sidecar = JSON.stringify(JSON.parse(readFileSync(join(folder, `${name}${SIDECAR_SUFFIX}`), 'utf8')))
    return `  { "name": ${JSON.stringify(name)}, "sidecar":${sidecar}, code: code${String(index)} }`
  })
  return `${imports.join('\n')}\nexport const sources = [\n${sources.join(',\n')}\n]`
}

/** The module `virtual:wishem-product-scripts`: the sources of the product scripts. It replaces `product-scripts.ts`. */
const productScriptsPlugin = (productScripts: string | undefined): Plugin => ({
  name: 'wishem-product-scripts',
  enforce: 'pre',
  resolveId: (id, importer) =>
    id === PRODUCT_SCRIPTS_MODULE_ID || (id === './product-scripts.js' && importer === MAIN) ? RESOLVED : undefined,
  load: (id) => {
    if (id !== RESOLVED) {
      return undefined
    }
    return productScripts === undefined ? 'export const sources = []' : scriptSourcesModule(productScripts)
  },
})

export interface RunConfigOptions {
  /** The absolute path of the folder of the product scripts. */
  productScripts?: string | undefined
  /** The build folder. The build writes `run.mjs` and keeps the other files. */
  outDir: string
}

/** The Vite settings that build the product process into `run.mjs`. */
export const runConfig = (options: RunConfigOptions): InlineConfig => ({
  root: PACKAGE_ROOT,
  configFile: false,
  logLevel: 'warn',
  plugins: [productScriptsPlugin(options.productScripts)],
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
