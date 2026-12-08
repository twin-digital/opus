import {
  fieldName,
  mappedProps as coreMappedProps,
  newPropMap as coreNewPropMap,
  propNames as corePropNames,
  type ComponentTypeDefinition,
  type PropMap,
  type PropNames,
} from '@thrashplay/wishem-core'

export { fieldName }
export type { MapProblem, NameProblem, PropNames } from '@thrashplay/wishem-core'

/**
 * The names that no field can use as a prop.
 */
export const RESERVED_PROP_NAMES = ['wishem', 'key'] as const

export const propNames = (definition: ComponentTypeDefinition): PropNames =>
  corePropNames(definition, RESERVED_PROP_NAMES)

/**
 * The prop map of a new sidecar, from the labels. A problem means: write no map.
 */
export const newPropMap = (definition: ComponentTypeDefinition): ReturnType<typeof coreNewPropMap> =>
  coreNewPropMap(definition, RESERVED_PROP_NAMES)

/**
 * The names of a map with their fields, in the order of the map. A name with a problem has no entry.
 */
export const mappedProps = (props: PropMap, definition: ComponentTypeDefinition): ReturnType<typeof coreMappedProps> =>
  coreMappedProps(props, definition, RESERVED_PROP_NAMES)
