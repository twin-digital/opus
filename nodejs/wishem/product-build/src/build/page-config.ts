import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { isCodeFileName } from '@thrashplay/wishem-core'
import { INPUT_MAP_SUFFIX } from '@thrashplay/wishem-renderer-react/input-map'
import react from '@vitejs/plugin-react'
import { defaultClientConditions } from 'vite'
import type { InlineConfig, Plugin } from 'vite'
import { viewImportsPlugin } from './product-sources.js'
import type { ImportRefusal, ProductSources } from './product-sources.js'

export const VIEWS_MODULE_ID = 'virtual:wishem-product-views'
export const INPUT_MAPS_MODULE_ID = 'virtual:wishem-product-input-maps'

const SIDECAR_SUFFIX = '.view.json'

// Two folders below the package root in `src/build` and in `dist/build`.
const PAGE_ROOT = resolve(import.meta.dirname, '..', '..', 'src', 'page')

const isReactSidecar = async (file: string): Promise<boolean> => {
  try {
    const sidecar = JSON.parse(await readFile(file, 'utf8')) as { kind?: unknown } | null
    return sidecar?.kind === 'react'
  } catch {
    // A sidecar that is not JSON stops the page build in the import.
    return true
  }
}

/**
 * Gives the base name of each sidecar of the kind react in a folder. Throws when there is none.
 */
export const reactViewNames = async (views: string): Promise<string[]> => {
  const names = (await readdir(views)).filter((name) => name.endsWith(SIDECAR_SUFFIX)).sort()
  const sidecars: string[] = []
  for (const name of names) {
    if (await isReactSidecar(join(views, name))) {
      sidecars.push(name.slice(0, name.length - SIDECAR_SUFFIX.length))
    }
  }
  if (sidecars.length === 0) {
    throw new Error(`wishem: the folder ${views} holds no React view`)
  }
  return sidecars
}

/**
 * The module `virtual:wishem-product-views`: the views table of the React views of a folder.
 */
const viewsPlugin = (views: string): Plugin => ({
  name: 'wishem-product-views',
  resolveId: (id) => (id === VIEWS_MODULE_ID ? `\0${VIEWS_MODULE_ID}` : undefined),
  load: async (id) => {
    if (id !== `\0${VIEWS_MODULE_ID}`) {
      return undefined
    }
    const sidecars = await reactViewNames(views)
    const imports = sidecars.flatMap((base, index) => [
      `import sidecar${String(index)} from ${JSON.stringify(join(views, `${base}${SIDECAR_SUFFIX}`))}`,
      `import * as view${String(index)} from ${JSON.stringify(join(views, `${base}.tsx`))}`,
    ])
    const sidecarTable = sidecars.map(
      (base, i) => `${JSON.stringify(`./${base}${SIDECAR_SUFFIX}`)}: { default: sidecar${String(i)} }`,
    )
    const viewTable = sidecars.map((base, i) => `${JSON.stringify(`./${base}.tsx`)}: view${String(i)}`)
    return [
      `import { collectViews } from '@thrashplay/wishem-renderer-react'`,
      ...imports,
      `export default collectViews({ ${sidecarTable.join(', ')} }, { ${viewTable.join(', ')} })`,
    ].join('\n')
  },
})

/**
 * The names of the input map files of a folder, in order. A name that is not a code file name of a view (a dot file), a
 * link, and a folder do not count.
 */
export const inputMapFiles = async (views: string): Promise<string[]> =>
  (await readdir(views, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(INPUT_MAP_SUFFIX) && isCodeFileName('views', entry.name))
    .map((entry) => entry.name)
    .sort()

/**
 * The module `virtual:wishem-product-input-maps`: the table of the input maps of a folder.
 */
const inputMapsPlugin = (views: string): Plugin => ({
  name: 'wishem-product-input-maps',
  resolveId: (id) => (id === INPUT_MAPS_MODULE_ID ? `\0${INPUT_MAPS_MODULE_ID}` : undefined),
  load: async (id) => {
    if (id !== `\0${INPUT_MAPS_MODULE_ID}`) {
      return undefined
    }
    const files = await inputMapFiles(views)
    const imports = files.map((name, i) => `import map${String(i)} from ${JSON.stringify(join(views, name))}`)
    const table = files.map((name, i) => `${JSON.stringify(name)}: map${String(i)}`)
    return [
      `import { collectInputMaps } from '@thrashplay/wishem-renderer-react'`,
      ...imports,
      `export default collectInputMaps({ ${table.join(', ')} })`,
    ].join('\n')
  },
})

/**
 * The guard of the page bundle: a view cannot import a module of a product package.
 */
export interface PageGuard {
  sources: ProductSources
  views: string
  refusals: ImportRefusal[]
}

/**
 * The Vite settings that build the product page of a folder of React views into `outDir`.
 */
export const pageConfig = (views: string, outDir: string, guard?: PageGuard): InlineConfig => ({
  root: PAGE_ROOT,
  base: './',
  configFile: false,
  logLevel: 'warn',
  plugins: [
    ...(guard === undefined ? [] : [viewImportsPlugin(guard.sources, guard.views, guard.refusals)]),
    react(),
    viewsPlugin(views),
    inputMapsPlugin(views),
  ],
  resolve: {
    conditions: ['source', ...defaultClientConditions],
    dedupe: ['react', 'react-dom'],
  },
  build: {
    outDir,
    emptyOutDir: true,
    sourcemap: false,
    modulePreload: { polyfill: false },
  },
})
