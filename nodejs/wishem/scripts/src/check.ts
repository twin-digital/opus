import { isCustomEventName } from './custom-event.js'
import { errorText } from './error-text.js'
import { parseScriptSidecar } from './sidecar.js'
import { isTask } from './task.js'
import {
  SCRIPT_EVENTS,
  ScriptError,
  type Handler,
  type LoadedScript,
  type PropValue,
  type ScriptSource,
} from './types.js'

type AnyHandler = Handler<Record<string, PropValue>>

const readHandlers = (name: string, code: unknown): Record<string, AnyHandler> => {
  const exported = typeof code === 'object' && code !== null ? (code as { default?: unknown }).default : undefined
  if (typeof exported !== 'object' || exported === null || Array.isArray(exported)) {
    throw new ScriptError(`${name}.ts: the default export is not an object of handlers`)
  }
  const handlers: Record<string, AnyHandler> = {}
  for (const [key, value] of Object.entries(exported)) {
    if (typeof value !== 'function') {
      throw new ScriptError(`${name}.ts: the handler "${key}" is not a function`)
    }
    if (!(SCRIPT_EVENTS as readonly string[]).includes(key) && !isCustomEventName(key)) {
      throw new ScriptError(
        `${name}.ts: the handler name "${key}" is not correct. A custom name has lowercase letters, digits, and hyphens.`,
      )
    }
    handlers[key] = value as AnyHandler
  }
  return handlers
}

/**
 * False for a value that throws at `instanceof`.
 */
const isScriptError = (error: unknown): error is ScriptError => {
  try {
    return error instanceof ScriptError
  } catch {
    return false
  }
}

/**
 * Reads the default export in the scope of the script. A read that throws gives a `ScriptError`.
 */
const handlersOf = (name: string, code: unknown): Record<string, AnyHandler> => {
  try {
    return readHandlers(name, code)
  } catch (error) {
    if (isScriptError(error)) {
      throw error
    }
    throw new ScriptError(`${name}.ts: the default export cannot be read: ${errorText(error)}`)
  }
}

export interface CheckScriptsOptions {
  /**
   * Runs the read of the code of a source (the default export and the text of a thrown value). Default: a direct call.
   * A process that handles asynchronous errors of scripts gives the scope of the source.
   */
  inScript?: <T>(source: ScriptSource, body: () => T) => T
}

/**
 * Checks each source, in order. Throws a `ScriptError` for the first fault.
 */
export const checkScripts = (
  sources: readonly ScriptSource[],
  options: CheckScriptsOptions = {},
): readonly LoadedScript[] => {
  const inScript = options.inScript ?? (<T>(_source: ScriptSource, body: () => T): T => body())
  const scripts: LoadedScript[] = []
  const nameOfType = new Map<string, string>()
  for (const source of sources) {
    const { name, sidecar, code, scope } = source
    const { componentType, props, secrets, model, stage } = parseScriptSidecar(`${name}.script.json`, sidecar)
    const earlier = nameOfType.get(componentType)
    if (earlier !== undefined) {
      throw new ScriptError(
        `${earlier}.script.json and ${name}.script.json have the same component type ${componentType}`,
      )
    }
    nameOfType.set(componentType, name)
    const handlers = Object.freeze(inScript(source, () => handlersOf(name, code)))
    if (stage !== undefined && !isTask(handlers.run)) {
      throw new ScriptError(`${name}: the script of a stage type is made with stage()`)
    }
    scripts.push({
      name,
      ...(scope === undefined ? {} : { scope }),
      componentType,
      props,
      code: '',
      ...(secrets === undefined ? {} : { secrets }),
      ...(model === undefined ? {} : { model }),
      ...(stage === undefined ? {} : { stage }),
      handlers,
    })
  }
  return scripts
}
