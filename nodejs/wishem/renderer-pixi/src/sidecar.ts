import type { ComponentTypeDefinition, FieldDefinition, Id } from '@thrashplay/wishem-core'

/**
 * The name of each prop, mapped to the ID of a field.
 */
export type PropMap = Readonly<Record<string, Id>>

export interface Sidecar {
  kind: string
  componentType: Id
  /**
   * No value: the sidecar has no entry `props`.
   */
  props?: PropMap
}

export const PIXI_KIND = 'pixi'

/**
 * True for a name of the form `^[A-Za-z][A-Za-z0-9]*$`.
 */
export const isPropName = (name: string): boolean => /^[A-Za-z][A-Za-z0-9]*$/.test(name)

const isPropMap = (value: unknown): value is PropMap =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.entries(value).every(([name, field]) => isPropName(name) && typeof field === 'string')

/**
 * No value: not a sidecar, or an entry `props` that is not a correct prop map.
 */
export const parseSidecar = (value: unknown): Sidecar | undefined => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined
  }
  const { kind, componentType, props } = value as Record<string, unknown>
  if (typeof kind !== 'string' || typeof componentType !== 'string') {
    return undefined
  }
  if (props === undefined) {
    return { kind, componentType }
  }
  return isPropMap(props) ? { kind, componentType, props: { ...props } } : undefined
}

/**
 * The names of a map with their fields, in the order of the map. A name whose field does not exist is a problem.
 */
export const mappedProps = (
  props: PropMap,
  definition: ComponentTypeDefinition,
): { props: { name: string; field: FieldDefinition }[]; problems: { name: string; field: Id }[] } => {
  const entries: { name: string; field: FieldDefinition }[] = []
  const problems: { name: string; field: Id }[] = []
  for (const [name, id] of Object.entries(props)) {
    const field = definition.fields.find((candidate) => candidate.id === id)
    if (field) {
      entries.push({ name, field })
    } else {
      problems.push({ name, field: id })
    }
  }
  return { props: entries, problems }
}
