import type { ProductProblem } from '@thrashplay/wishem-core'
import {
  collectViews,
  ViewCollectionError,
  type CollectedView,
  type ViewTable,
} from '@thrashplay/wishem-renderer-react'
import { failedView } from '../view-guard.js'

export interface ProductViews {
  views: ViewTable
  error?: string
  /**
   * The rows of the page for the files of the list. No text holds the folder of the product views.
   */
  problems: readonly ProductProblem[]
  /**
   * The `/@fs<folder>/` part of the URLs of the list.
   */
  prefix?: string
  /**
   * The URLs, with no query, of the view files whose import failed.
   */
  loadFailed: ReadonlySet<string>
}

export interface LoadProductViewsOptions {
  fetch?: typeof fetch
  /**
   * Default: a dynamic `import()`.
   */
  load?: (url: string) => Promise<unknown>
}

const LIST_URL = '/@wishem/product-views.json'
const NOT_CORRECT = 'The views of the product are not correct.'
const MARKED = 'The file has an error. See the problems panel.'
const LIST_UNREADABLE = 'The list of the product views cannot be read.'
const SIDECAR_SUFFIX = '.view.json'

const empty = (): ViewTable => collectViews({}, {})

const fileName = (url: string): string => url.slice(url.lastIndexOf('/') + 1)

const firstLine = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).split('\n', 1)[0] ?? ''

interface Pair {
  sidecar: string
  view: string
  failed?: true
}

const pairsOf = (body: unknown): Pair[] | undefined => {
  const list = (body as { views?: unknown } | null)?.views
  if (!Array.isArray(list)) {
    return undefined
  }
  const pairs: Pair[] = []
  for (const item of list as unknown[]) {
    const { sidecar, view, failed } = (item ?? {}) as Partial<Pair>
    if (typeof sidecar !== 'string' || typeof view !== 'string') {
      return undefined
    }
    pairs.push({ sidecar, view, ...(failed === true ? { failed } : {}) })
  }
  return pairs
}

const componentTypeOf = (module: unknown): string | undefined => {
  const data = (module as { default?: unknown } | null)?.default
  const type = (data as { componentType?: unknown } | null)?.componentType
  return typeof type === 'string' ? type : undefined
}

const row = (file: string, message: string, viewFile: string, componentType: string | undefined): ProductProblem => ({
  severity: 'error',
  source: 'view',
  file,
  message,
  thing: {
    kind: 'view',
    view: viewFile,
    ...(componentType === undefined ? {} : { componentType }),
    label: `View ${viewFile.replace(/\.tsx$/, '')}`,
  },
})

const viewFileOf = (sidecarFile: string): string => `${sidecarFile.slice(0, -SIDECAR_SUFFIX.length)}.tsx`

const withoutQuery = (url: string): string => url.split('?', 1)[0] ?? url

/**
 * Fetches the list of the views of the product, imports each pair alone, and collects the views. A 404 gives an empty
 * table. A pair that the list marks as failed does not import its view file. A view file that does not load gives a
 * view that fails, and one row. A sidecar that does not import leaves its pair out.
 */
export const loadProductViews = async (options: LoadProductViewsOptions = {}): Promise<ProductViews> => {
  const { fetch: fetchList = (url) => fetch(url), load = (url) => import(/* @vite-ignore */ url) } = options
  const loadFailed = new Set<string>()
  const problems: ProductProblem[] = []
  const unreadable = (): ProductViews => ({
    views: empty(),
    error: NOT_CORRECT,
    problems: [{ severity: 'error', source: 'view', message: LIST_UNREADABLE }],
    loadFailed,
  })
  let pairs: Pair[] | undefined
  try {
    const response = await fetchList(LIST_URL)
    if (response.status === 404) {
      return { views: empty(), problems, loadFailed }
    }
    if (!response.ok) {
      console.error(`wishem: the list of the product views gave the status ${response.status}.`)
      return unreadable()
    }
    pairs = pairsOf(await response.json())
  } catch (error) {
    console.error(`wishem: the product views failed. ${String(error)}`)
    return unreadable()
  }
  if (!pairs) {
    console.error('wishem: the list of the product views is not correct.')
    return unreadable()
  }
  const first = pairs.at(0)
  const prefix = first === undefined ? undefined : first.view.slice(0, first.view.lastIndexOf('/') + 1)

  const sidecars: Record<string, unknown> = {}
  const modules: Record<string, unknown> = {}
  const failedEntries: CollectedView[] = []
  const types = new Map<string, string>()
  for (const pair of pairs) {
    const sidecarFile = fileName(pair.sidecar)
    const name = sidecarFile.replace(/\.view\.json$/, '')
    const viewFile = `${name}.tsx`
    let sidecar: unknown
    try {
      sidecar = await load(pair.sidecar)
    } catch (error) {
      if (!pair.failed) {
        problems.push(row(sidecarFile, firstLine(error), viewFile, undefined))
      }
      continue
    }
    const componentType = componentTypeOf(sidecar)
    if (componentType !== undefined) {
      types.set(sidecarFile, componentType)
    }
    const failEntry = (message: string) => {
      if (componentType !== undefined) {
        failedEntries.push({
          sidecar: sidecarFile,
          componentType,
          props: {},
          view: failedView(viewFile, message),
        })
      }
    }
    if (pair.failed) {
      failEntry(MARKED)
      continue
    }
    try {
      const module: unknown = await load(pair.view)
      sidecars[`./${sidecarFile}`] = sidecar
      modules[`./${name}.tsx`] = module
    } catch (error) {
      const message = `The view file cannot be loaded: ${firstLine(error)}`
      loadFailed.add(withoutQuery(pair.view))
      problems.push(row(viewFile, message, viewFile, componentType))
      failEntry(message)
    }
  }
  try {
    const table = new Map(collectViews(sidecars, modules))
    for (const entry of failedEntries) {
      if (!table.has(entry.componentType)) {
        table.set(entry.componentType, entry)
      }
    }
    return { views: table, problems, ...(prefix === undefined ? {} : { prefix }), loadFailed }
  } catch (error) {
    if (!(error instanceof ViewCollectionError)) {
      console.error(`wishem: the product views failed. ${String(error)}`)
      return { ...unreadable(), problems, ...(prefix === undefined ? {} : { prefix }) }
    }
    console.error(error.message)
    const message = error.message.replace(/^wishem: /, '')
    const rows = error.files.map((file) => row(file, message, viewFileOf(file), types.get(file)))
    return {
      views: empty(),
      error: NOT_CORRECT,
      problems: [...problems, ...rows],
      ...(prefix === undefined ? {} : { prefix }),
      loadFailed,
    }
  }
}
