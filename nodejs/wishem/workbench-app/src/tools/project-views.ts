import {
  collectViews,
  ViewCollectionError,
  type CollectedView,
  type ViewTable,
} from '@thrashplay/wishem-renderer-react'
import { failedView } from '../view-guard.js'

export interface LoadProjectViewsOptions {
  fetch?: typeof fetch
  /**
   * Default: a dynamic `import()`.
   */
  load?: (url: string) => Promise<unknown>
}

export interface ProjectViews {
  views: ViewTable
  /**
   * The `/@fs/` paths of the sidecars and view files of the failed entries.
   */
  failed: ReadonlySet<string>
}

interface Entry {
  sidecar: string
  view: string | null
  problem?: string
}

const LIST_URL = '/@wishem/workbench-views.json'
const SIDECAR_SUFFIX = '.view.json'

const fileName = (url: string): string => url.slice(url.lastIndexOf('/') + 1)

const entriesOf = (body: unknown): Entry[] | undefined => {
  const list = (body as { views?: unknown } | null)?.views
  if (!Array.isArray(list)) {
    return undefined
  }
  const entries: Entry[] = []
  for (const item of list as unknown[]) {
    const { sidecar, view, problem } = (item ?? {}) as Partial<Entry>
    if (typeof sidecar !== 'string' || (typeof view !== 'string' && view !== null)) {
      return undefined
    }
    entries.push({ sidecar, view, problem: typeof problem === 'string' ? problem : undefined })
  }
  return entries
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const componentTypeOf = (module: unknown): string | undefined => {
  const data = (module as { default?: unknown } | null)?.default
  const type = (data as { componentType?: unknown } | null)?.componentType
  return typeof type === 'string' ? type : undefined
}

const failedEntry = (sidecar: string, componentType: string, message: string): CollectedView => ({
  sidecar,
  componentType,
  props: {},
  view: failedView(sidecar.slice(0, -SIDECAR_SUFFIX.length) + '.tsx', message),
})

/**
 * Fetches the list of the project views and imports each pair alone. A pair that fails gives a failed entry
 * for its component type, so the other views still draw. A 404 gives an empty table.
 */
export const loadProjectViews = async (options: LoadProjectViewsOptions = {}): Promise<ProjectViews> => {
  const fetchList = options.fetch ?? ((url: string) => fetch(url))
  const load: (url: string) => Promise<unknown> = options.load ?? ((url) => import(/* @vite-ignore */ url))
  const table = new Map<string, CollectedView>()
  const failed = new Set<string>()
  const none = (): ProjectViews => ({ views: table, failed })
  const pathsOf = new Map<string, string[]>()

  let entries: Entry[] | undefined
  try {
    const response = await fetchList(LIST_URL)
    if (response.status === 404) {
      return none()
    }
    if (!response.ok) {
      console.error(`wishem: the list of the project views gave the status ${response.status}.`)
      return none()
    }
    entries = entriesOf(await response.json())
  } catch (error) {
    console.error(`wishem: the list of the project views failed. ${messageOf(error)}`)
    return none()
  }
  if (!entries) {
    console.error('wishem: the list of the project views is not correct.')
    return none()
  }

  for (const entry of entries) {
    const sidecarFile = fileName(entry.sidecar)
    const paths = entry.view === null ? [entry.sidecar] : [entry.sidecar, entry.view]
    let sidecarModule: unknown
    try {
      sidecarModule = await load(entry.sidecar)
    } catch (error) {
      console.error(`wishem: the sidecar ${sidecarFile} cannot be loaded. ${messageOf(error)}`)
      continue
    }
    const componentType = componentTypeOf(sidecarModule)
    if (componentType === undefined) {
      console.error(`wishem: the sidecar ${sidecarFile} has no "componentType" that is text. No view is drawn.`)
      continue
    }

    let result: CollectedView
    try {
      if (entry.view === null) {
        throw new Error(entry.problem ?? `the view file of ${sidecarFile} is missing`)
      }
      const viewModule = await load(entry.view)
      const name = sidecarFile.slice(0, -SIDECAR_SUFFIX.length)
      const collected = collectViews({ [`./${sidecarFile}`]: sidecarModule }, { [`./${name}.tsx`]: viewModule })
      const found = collected.get(componentType)
      if (!found) {
        continue
      }
      result = found
    } catch (error) {
      const message = error instanceof ViewCollectionError ? error.message : messageOf(error)
      result = failedEntry(sidecarFile, componentType, message)
      for (const path of paths) {
        failed.add(path)
      }
    }

    const earlier = table.get(componentType)
    if (earlier) {
      const names = [earlier.sidecar, sidecarFile].sort()
      const message = `wishem: the sidecars ${names[0]} and ${names[1]} name the same component type ${componentType}. No view is drawn.`
      table.set(componentType, failedEntry(names[0] ?? sidecarFile, componentType, message))
      for (const path of [...(pathsOf.get(componentType) ?? []), ...paths]) {
        failed.add(path)
      }
    } else {
      table.set(componentType, result)
    }
    pathsOf.set(componentType, [...(pathsOf.get(componentType) ?? []), ...paths])
  }

  return none()
}
