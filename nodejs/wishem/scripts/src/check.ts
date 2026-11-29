import { isCustomEventName } from './custom-event.js'
import { parseScriptSidecar } from './sidecar.js'
import {
  SCRIPT_EVENTS,
  ScriptError,
  type Handler,
  type LoadedScript,
  type PropValue,
  type ScriptSource,
} from './types.js'

type AnyHandler = Handler<Record<string, PropValue>>

const handlersOf = (name: string, code: unknown): Record<string, AnyHandler> => {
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

/** Checks each source, in order. Throws a `ScriptError` for the first fault. */
export const checkScripts = (sources: readonly ScriptSource[]): readonly LoadedScript[] => {
  const scripts: LoadedScript[] = []
  const nameOfType = new Map<string, string>()
  for (const { name, sidecar, code } of sources) {
    const { componentType, props } = parseScriptSidecar(`${name}.script.json`, sidecar)
    const earlier = nameOfType.get(componentType)
    if (earlier !== undefined) {
      throw new ScriptError(
        `${earlier}.script.json and ${name}.script.json have the same component type ${componentType}`,
      )
    }
    nameOfType.set(componentType, name)
    scripts.push({ name, componentType, props, handlers: Object.freeze(handlersOf(name, code)) })
  }
  return scripts
}
