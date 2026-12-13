import type { Id } from '@thrashplay/wishem-core'
import { builtInDefinitions } from '@thrashplay/wishem-image-pipeline'

/**
 * The text of a change of a stage type that is in the package of Wishem.
 */
const refusalOf = (argument: string, label: string): string =>
  `${argument}: The stage type ${label} comes with Wishem and cannot be changed. Make a derived stage type.`

/**
 * The refusal of a change of a component type, or no value when the type is not a stage type of Wishem.
 */
export const builtInTypeRefusal = (argument: string, componentType: Id | undefined): string | undefined => {
  const found = builtInDefinitions.find(({ id }) => id === componentType)
  return found === undefined ? undefined : refusalOf(argument, found.label)
}

/**
 * True when a stage type of Wishem has the name: its script and its views have that name.
 */
export const isBuiltInName = (name: string): boolean => builtInDefinitions.some(({ label }) => label === name)

/**
 * The refusal of a change of a script or a view, or no value when the name is not of a stage type of Wishem.
 */
export const builtInNameRefusal = (name: string): string | undefined =>
  isBuiltInName(name) ? refusalOf('name', name) : undefined
