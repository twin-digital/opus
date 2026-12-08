import type { FieldValue, Id } from '@thrashplay/wishem-core'
import type { ComponentType, ReactNode } from 'react'
import { parseSidecar, REACT_KIND, type PropMap } from './sidecar.js'
import type { ViewTools } from './view-tools.js'

/**
 * The fields by prop name, and the tools in `wishem`. A `reference` field is a `ReactNode`, and a `reference-list` field is a list of them.
 */
export type ViewProps = Readonly<Record<string, FieldValue | ReactNode>> & { readonly wishem: ViewTools }

export interface CollectedView {
  /**
   * The file name of the sidecar, for example `AppBar.view.json`.
   */
  sidecar: string
  componentType: Id
  props: PropMap
  view: ComponentType<ViewProps>
}

export type ViewTable = ReadonlyMap<Id, CollectedView>

export class ViewCollectionError extends Error {
  /**
   * The file names of the sidecars that the error is about.
   */
  readonly files: readonly string[]

  constructor(message: string, files: readonly string[]) {
    super(message)
    this.name = 'ViewCollectionError'
    this.files = files
  }
}

const SIDECAR_SUFFIX = '.view.json'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const fileName = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

/**
 * Each argument is the result of `import.meta.glob` with `eager: true`.
 */
export const collectViews = (sidecars: Record<string, unknown>, modules: Record<string, unknown>): ViewTable => {
  const table = new Map<Id, CollectedView>()

  for (const path of Object.keys(sidecars).sort()) {
    const sidecarFile = fileName(path)
    const module = sidecars[path]
    const data = isRecord(module) ? module.default : undefined
    const sidecar = parseSidecar(data)
    if (!sidecar) {
      const raw = isRecord(data) && !Array.isArray(data) ? data : undefined
      if (typeof raw?.kind === 'string' && typeof raw.componentType === 'string') {
        if (raw.kind === REACT_KIND) {
          throw new ViewCollectionError(
            `wishem: the sidecar ${sidecarFile} has an entry "props" that is not a map from names to field IDs. No view is drawn.`,
            [sidecarFile],
          )
        }
        continue
      }
      throw new ViewCollectionError(
        `wishem: the sidecar ${sidecarFile} is not a JSON object with a "kind" and a "componentType" that are text. No view is drawn.`,
        [sidecarFile],
      )
    }
    if (sidecar.kind !== REACT_KIND) {
      continue
    }
    if (!sidecar.props) {
      throw new ViewCollectionError(
        `wishem: the sidecar ${sidecarFile} has no prop map. Run the generator to write it. No view is drawn.`,
        [sidecarFile],
      )
    }

    const viewPath = `${path.slice(0, path.length - SIDECAR_SUFFIX.length)}.tsx`
    const viewFile = fileName(viewPath)
    const viewModule = viewPath.endsWith('.test.tsx') ? undefined : modules[viewPath]
    if (viewModule === undefined) {
      throw new ViewCollectionError(
        `wishem: the sidecar ${sidecarFile} has no view file ${viewFile}. No view is drawn.`,
        [sidecarFile],
      )
    }
    const view = isRecord(viewModule) ? viewModule.default : undefined
    if (typeof view !== 'function') {
      throw new ViewCollectionError(
        `wishem: the view file ${viewFile} of the sidecar ${sidecarFile} has no default export that is a function. No view is drawn.`,
        [sidecarFile],
      )
    }

    const existing = table.get(sidecar.componentType)
    if (existing) {
      throw new ViewCollectionError(
        `wishem: the sidecars ${existing.sidecar} and ${sidecarFile} name the same component type ${sidecar.componentType}. No view is drawn.`,
        [existing.sidecar, sidecarFile],
      )
    }
    table.set(sidecar.componentType, {
      sidecar: sidecarFile,
      componentType: sidecar.componentType,
      props: sidecar.props,
      view: view as ComponentType<ViewProps>,
    })
  }

  return table
}
