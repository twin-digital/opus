import type { CodePart, Id, Model } from '@thrashplay/wishem-core'
import { useCount, type OwnerCount } from './type-edit.js'

export interface TypeRow {
  id: Id
  label: string
  uses: OwnerCount
  /**
   * True when a script sidecar names the type.
   */
  script: boolean
  /**
   * True when one or more view sidecars name the type.
   */
  view: boolean
}

export interface LooseFile {
  kind: 'script' | 'view'
  /**
   * The file name of the code file, for example `Orphan.ts` or `Orphan.tsx`.
   */
  file: string
  /**
   * The path of the sidecar, for example `scripts/Orphan.script.json`.
   */
  sidecar: string
}

export interface TypeList {
  rows: readonly TypeRow[]
  loose: readonly LooseFile[]
}

const SCRIPT_SIDECAR = /^scripts\/([^/]+)\.script\.json$/
const VIEW_SIDECAR = /^views\/([^/]+)\.view\.json$/

const parseObject = (text: string): Record<string, unknown> | undefined => {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null && !Array.isArray(value) ?
        (value as Record<string, unknown>)
      : undefined
  } catch {
    return undefined
  }
}

const compare = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' })

/**
 * The rows of the component types of the model and the sidecars of the code part that name no type of the model.
 *
 * Each sidecar is read one time. The rows are in the order of the labels, then of the IDs. The loose files are in the
 * order of their file names.
 */
export const typeList = (model: Model, code: CodePart): TypeList => {
  const ids = new Set<Id>(model.definitions.map((definition) => definition.id))
  const scripts = new Set<Id>()
  const views = new Set<Id>()
  const loose: LooseFile[] = []
  for (const sidecar of Object.keys(code)) {
    const script = SCRIPT_SIDECAR.exec(sidecar)?.[1]
    const view = script === undefined ? VIEW_SIDECAR.exec(sidecar)?.[1] : undefined
    const name = script ?? view
    if (name === undefined) {
      continue
    }
    const type = parseObject(code[sidecar])?.componentType
    if (typeof type === 'string' && ids.has(type)) {
      ;(script === undefined ? views : scripts).add(type)
    } else {
      loose.push({
        kind: script === undefined ? 'view' : 'script',
        file: `${name}${script === undefined ? '.tsx' : '.ts'}`,
        sidecar,
      })
    }
  }
  const rows = model.definitions
    .map((definition) => ({
      id: definition.id,
      label: definition.label,
      uses: useCount(model, definition.id),
      script: scripts.has(definition.id),
      view: views.has(definition.id),
    }))
    .sort(
      (a, b) =>
        compare(a.label, b.label) ||
        (a.id < b.id ? -1
        : a.id > b.id ? 1
        : 0),
    )
  loose.sort(
    (a, b) =>
      compare(a.file, b.file) ||
      (a.sidecar < b.sidecar ? -1
      : a.sidecar > b.sidecar ? 1
      : 0),
  )
  return { rows, loose }
}
