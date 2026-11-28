import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defaultClientConditions } from 'vite'
import type { InlineConfig, Plugin } from 'vite'

export const VIEWS_MODULE_ID = 'virtual:wishem-product-views'

const SIDECAR_SUFFIX = '.view.json'

const PAGE_ROOT = resolve(import.meta.dirname, '..', 'page')

const isReactSidecar = async (file: string): Promise<boolean> => {
  try {
    const sidecar = JSON.parse(await readFile(file, 'utf8')) as { kind?: unknown } | null
    return sidecar?.kind === 'react'
  } catch {
    // A sidecar that is not JSON stops the page build in the import.
    return true
  }
}

/** The module `virtual:wishem-product-views`: the views table of the React views of a folder. */
const viewsPlugin = (views: string): Plugin => ({
  name: 'wishem-product-views',
  resolveId: (id) => (id === VIEWS_MODULE_ID ? `\0${VIEWS_MODULE_ID}` : undefined),
  load: async (id) => {
    if (id !== `\0${VIEWS_MODULE_ID}`) {
      return undefined
    }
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

/** The Vite settings that build the product page of a folder of React views into `outDir`. */
export const pageConfig = (views: string, outDir: string): InlineConfig => ({
  root: PAGE_ROOT,
  base: './',
  configFile: false,
  logLevel: 'warn',
  plugins: [react(), viewsPlugin(views)],
  resolve: {
    conditions: ['source', ...defaultClientConditions],
    dedupe: ['react', 'react-dom'],
  },
  build: {
    outDir,
    emptyOutDir: true,
    sourcemap: false,
  },
})
