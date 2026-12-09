import { isPropName, type PropMap } from '@thrashplay/wishem-core'
import { parseSecretNames } from './secret-names.js'
import { ScriptError, type ScriptSidecar } from './types.js'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isPropMap = (value: unknown): value is PropMap =>
  isObject(value) && Object.entries(value).every(([name, field]) => isPropName(name) && typeof field === 'string')

/**
 * The names that a script prop map cannot hold.
 */
export const SCRIPT_RESERVED_PROP_NAMES = ['through', 'newAssets'] as const

/**
 * `file` is the name of the sidecar file, for the error text.
 */
export const parseScriptSidecar = (file: string, value: unknown): ScriptSidecar => {
  if (!isObject(value) || typeof value.componentType !== 'string') {
    throw new ScriptError(`${file}: the sidecar is not an object with a text "componentType"`)
  }
  if (value.props === undefined) {
    throw new ScriptError(`${file}: the sidecar has no prop map. Run the generator to write it.`)
  }
  if (!isPropMap(value.props)) {
    throw new ScriptError(`${file}: the entry "props" is not a map from names to field IDs`)
  }
  const reserved = Object.keys(value.props).find((name) =>
    (SCRIPT_RESERVED_PROP_NAMES as readonly string[]).includes(name),
  )
  if (reserved !== undefined) {
    throw new ScriptError(`${file}: the prop map has the reserved name "${reserved}"`)
  }
  const { names, problem } = parseSecretNames(file, value)
  if (problem !== undefined) {
    throw new ScriptError(problem)
  }
  return {
    componentType: value.componentType,
    props: { ...value.props },
    ...(names.length === 0 ? {} : { secrets: names }),
  }
}
