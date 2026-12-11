import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { defaultServerConditions } from 'vite'
import type { InlineConfig, Plugin } from 'vite'
import { productImportsPlugin } from './product-sources.js'
import type { ImportRefusal, ProductSources } from './product-sources.js'

export const PRODUCT_SCRIPTS_MODULE_ID = 'virtual:wishem-product-scripts'

// Two folders below the package root in `src/build` and in `dist/build`.
const PACKAGE_ROOT = resolve(import.meta.dirname, '..', '..')
const ENTRIES = {
  run: { source: resolve(PACKAGE_ROOT, 'src', 'run', 'main.ts'), file: 'run.mjs' },
  construct: { source: resolve(PACKAGE_ROOT, 'src', 'run', 'construct.ts'), file: 'construct.mjs' },
}
const RESOLVED = `\0${PRODUCT_SCRIPTS_MODULE_ID}`
const SIDECAR_SUFFIX = '.script.json'

/**
 * The module text with `load(run)`. It imports each code file of the folder with its own dynamic import, one after the
 * other in the order of the names, and gives the sources with the sidecars. `run(scope, body)` runs each import.
 */
const scriptSourcesModule = (folder: string): string => {
  const names = readdirSync(folder)
    .filter((name) => name.endsWith(SIDECAR_SUFFIX))
    .sort()
    .map((name) => name.slice(0, -SIDECAR_SUFFIX.length))
  const steps = names.map((name) => {
    const sidecar = JSON.stringify(JSON.parse(readFileSync(join(folder, `${name}${SIDECAR_SUFFIX}`), 'utf8')))
    const file = JSON.stringify(join(folder, `${name}.ts`))
    return [
      `  {`,
      `    const scope = { "name": ${JSON.stringify(name)} }`,
      `    sources.push({ "name": ${JSON.stringify(name)}, scope, "sidecar":${sidecar}, code: await run(scope, () => import(${file})) })`,
      `  }`,
    ].join('\n')
  })
  return `export const load = async (run) => {\n  const sources = []\n${steps.join('\n')}\n  return sources\n}`
}

/**
 * The module `virtual:wishem-product-scripts`: the sources of the product scripts. It replaces `product-scripts.ts`.
 */
const productScriptsPlugin = (productScripts: string | undefined): Plugin => ({
  name: 'wishem-product-scripts',
  enforce: 'pre',
  resolveId: (id, importer) =>
    id === PRODUCT_SCRIPTS_MODULE_ID || (id === './product-scripts.js' && importer === ENTRIES.construct.source) ?
      RESOLVED
    : undefined,
  load: (id) => {
    if (id !== RESOLVED) {
      return undefined
    }
    return productScripts === undefined ? 'export const load = async () => []' : scriptSourcesModule(productScripts)
  },
})

export interface RunConfigOptions {
  /**
   * `run` builds the product process `run.mjs`. `construct` builds the construct process `construct.mjs`.
   */
  entry: keyof typeof ENTRIES
  /**
   * The absolute path of the folder of the product scripts.
   */
  productScripts?: string | undefined
  /**
   * The build folder. The build writes one file and keeps the other files.
   */
  outDir: string
  /**
   * The folders of the product of a project. With `sources`, the guard of `construct.mjs` refuses other files.
   */
  sources?: ProductSources | undefined
  /**
   * Receives each import that the guard refuses.
   */
  refusals?: ImportRefusal[] | undefined
}

/**
 * The Vite settings that build one process of the product into one file. Only `construct.mjs` holds the scripts.
 */
/**
 * Drops the path from each region comment of the bundle, so the bundle does not depend on the folder of the project.
 * The line count stays the same, so the source map stays correct.
 */
const plainRegionsPlugin = (): Plugin => ({
  name: 'wishem-plain-regions',
  renderChunk: (code) => ({ code: code.replace(/^\/\/#region .*$/gm, '//#region'), map: null }),
})

export const runConfig = (options: RunConfigOptions): InlineConfig => ({
  root: PACKAGE_ROOT,
  configFile: false,
  logLevel: 'warn',
  plugins:
    options.entry === 'construct' ?
      [
        productScriptsPlugin(options.productScripts),
        ...(options.sources === undefined ? [] : [productImportsPlugin(options.sources, options.refusals ?? [])]),
      ]
    : [],
  resolve: { conditions: ['source'] },
  ssr: {
    noExternal: true,
    target: 'node',
    resolve: { conditions: ['source', ...defaultServerConditions] },
  },
  build: {
    ssr: ENTRIES[options.entry].source,
    outDir: options.outDir,
    emptyOutDir: false,
    minify: false,
    sourcemap: options.entry === 'construct' ? 'hidden' : false,
    target: 'node24',
    rolldownOptions: {
      cwd: PACKAGE_ROOT,
      output: {
        entryFileNames: ENTRIES[options.entry].file,
        format: 'es',
        codeSplitting: false,
        plugins: [plainRegionsPlugin()],
        ...(options.entry === 'construct' ? { sourcemapExcludeSources: true } : {}),
      },
    },
  },
})
