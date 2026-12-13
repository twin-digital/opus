import { isPropName, type PropMap } from '@thrashplay/wishem-core'
import { parseSecretNames } from './secret-names.js'
import { ScriptError, type ScriptSidecar, type StageSidecar } from './types.js'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isPropMap = (value: unknown): value is PropMap =>
  isObject(value) && Object.entries(value).every(([name, field]) => isPropName(name) && typeof field === 'string')

/**
 * The names that a script prop map cannot hold.
 */
export const SCRIPT_RESERVED_PROP_NAMES = ['through', 'newAssets'] as const

const MAX_ACTION_LENGTH = 24

const parseStage = (file: string, value: unknown, props: PropMap): StageSidecar => {
  const fail = (problem: string): never => {
    throw new ScriptError(`${file}: ${problem}`)
  }
  if (!isObject(value)) {
    return fail('the entry "stage" is not an object')
  }
  const { run, from, action } = value
  if (run !== 'automatic' && run !== 'manual') {
    return fail('the entry "stage.run" is not "automatic" or "manual"')
  }
  const flag = (key: 'cost' | 'each'): boolean | undefined => {
    const given = value[key]
    return given === undefined || typeof given === 'boolean' ?
        given
      : fail(`the entry "stage.${key}" is not true or false`)
  }
  const names = (key: 'state' | 'references'): string[] | undefined => {
    const given = value[key]
    if (given === undefined) {
      return undefined
    }
    if (!Array.isArray(given) || !given.every((name): name is string => typeof name === 'string')) {
      return fail(`the entry "stage.${key}" is not a list of prop names`)
    }
    const missing = given.find((name) => !Object.hasOwn(props, name))
    return missing === undefined ? [...given] : fail(`the entry "stage.${key}" names "${missing}", which is not a prop`)
  }
  const cost = flag('cost')
  const each = flag('each')
  const state = names('state')
  const references = names('references')
  if (cost === true && run === 'automatic') {
    return fail('a stage that costs money runs by hand ("run": "manual")')
  }
  if (from !== undefined && typeof from !== 'string') {
    return fail('the entry "stage.from" is not a text')
  }
  if (action !== undefined && (typeof action !== 'string' || action.length > MAX_ACTION_LENGTH)) {
    return fail(`the entry "stage.action" is not a text of at most ${MAX_ACTION_LENGTH} characters`)
  }
  return {
    run,
    ...(cost === undefined ? {} : { cost }),
    ...(state === undefined ? {} : { state }),
    ...(from === undefined ? {} : { from }),
    ...(each === undefined ? {} : { each }),
    ...(action === undefined ? {} : { action }),
    ...(references === undefined ? {} : { references }),
  }
}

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
  const stage = value.stage === undefined ? undefined : parseStage(file, value.stage, value.props)
  return {
    componentType: value.componentType,
    props: { ...value.props },
    ...(names.length === 0 ? {} : { secrets: names }),
    ...(stage === undefined ? {} : { stage }),
  }
}
