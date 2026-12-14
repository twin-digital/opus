import type { Id } from '@thrashplay/wishem-core'
import { builtInDefinitions, PIPELINE_TYPE } from '@thrashplay/wishem-image-pipeline'

/**
 * The text of a change of a type that is in the package of Wishem.
 */
const refusalOf = (argument: string, { id, label }: { id: Id; label: string }): string =>
  id === PIPELINE_TYPE ?
    `${argument}: The type ${label} comes with Wishem and cannot be changed.`
  : `${argument}: The stage type ${label} comes with Wishem and cannot be changed. Make a derived stage type.`

/**
 * The refusal of a change of a component type, or no value when the type is not a type of Wishem.
 */
export const builtInTypeRefusal = (argument: string, componentType: Id | undefined): string | undefined => {
  const found = builtInDefinitions.find(({ id }) => id === componentType)
  return found === undefined ? undefined : refusalOf(argument, found)
}

const namedType = (name: string) => builtInDefinitions.find(({ label }) => label === name)

/**
 * True when a type of Wishem has the name: its script and its views have that name.
 */
export const isBuiltInName = (name: string): boolean => namedType(name) !== undefined

/**
 * The refusal of a change of a script or a view, or no value when the name is not of a type of Wishem.
 */
export const builtInNameRefusal = (name: string): string | undefined => {
  const found = namedType(name)
  return found === undefined ? undefined : refusalOf('name', found)
}
