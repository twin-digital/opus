import type { Model } from '@thrashplay/wishem-core'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import type { WaitingScript } from './part.js'

/**
 * The scripts whose prop map names a field that the definition of their component type does not have, in the order of
 * the script names. A script of a type that the model does not define does not wait.
 */
export const waitingScripts = (model: Model, scripts: Iterable<LoadedScript>): readonly WaitingScript[] => {
  const fields = new Map(
    model.definitions.map(
      (definition) => [definition.id, new Set(definition.fields.map((field) => field.id))] as const,
    ),
  )
  const items: WaitingScript[] = []
  for (const { name, componentType, props } of scripts) {
    const defined = fields.get(componentType)
    if (defined === undefined) {
      continue
    }
    const missing = Object.entries(props)
      .filter(([, field]) => !defined.has(field))
      .map(([prop, field]) => ({ prop, field }))
    if (missing.length > 0) {
      items.push({ script: name, componentType, missing })
    }
  }
  return items.sort((a, b) => (a.script < b.script ? -1 : Number(a.script > b.script)))
}
