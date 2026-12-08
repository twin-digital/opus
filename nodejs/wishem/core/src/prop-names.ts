import type { ComponentTypeDefinition, FieldDefinition, Id } from './model.js'

/**
 * The name of each prop, mapped to the ID of a field.
 */
export type PropMap = Readonly<Record<string, Id>>

/**
 * True for a name of the form `^[A-Za-z][A-Za-z0-9]*$`.
 */
export const isPropName = (name: string): boolean => /^[A-Za-z][A-Za-z0-9]*$/.test(name)

/**
 * The name of a prop for the label of a field. Can be empty or start with a digit.
 */
export const fieldName = (label: string): string =>
  label
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word !== '')
    .map((word, index) => (index === 0 ? word[0].toLowerCase() : word[0].toUpperCase()) + word.slice(1))
    .join('')

export type NameProblem =
  | { kind: 'empty-name'; field: Id }
  | { kind: 'name-starts-with-digit'; field: Id; name: string }
  | { kind: 'reserved-name'; field: Id; name: string }
  | { kind: 'same-name'; name: string; fields: [Id, Id] }

export interface PropNames {
  /**
   * One entry for each name, in the order of the definition. For two fields with one name, the first field. A field with an empty name or a reserved name has no entry.
   */
  props: { name: string; field: FieldDefinition }[]
  problems: NameProblem[]
}

/**
 * The names of the labels of a definition. `reserved` lists the names that no field can use.
 */
export const propNames = (definition: ComponentTypeDefinition, reserved: readonly string[] = []): PropNames => {
  const props: PropNames['props'] = []
  const problems: NameProblem[] = []
  const first = new Map<string, FieldDefinition>()

  for (const field of definition.fields) {
    const name = fieldName(field.label)
    if (name === '') {
      problems.push({ kind: 'empty-name', field: field.id })
      continue
    }
    if (/^[0-9]/.test(name)) {
      problems.push({ kind: 'name-starts-with-digit', field: field.id, name })
    }
    if (reserved.includes(name)) {
      problems.push({ kind: 'reserved-name', field: field.id, name })
      continue
    }
    const earlier = first.get(name)
    if (earlier) {
      problems.push({ kind: 'same-name', name, fields: [earlier.id, field.id] })
      continue
    }
    first.set(name, field)
    props.push({ name, field })
  }

  return { props, problems }
}

/**
 * The prop map of a new sidecar, from the labels. A problem means: write no map.
 */
export const newPropMap = (
  definition: ComponentTypeDefinition,
  reserved: readonly string[] = [],
): { props: Record<string, Id>; problems: NameProblem[] } => {
  const { props, problems } = propNames(definition, reserved)
  return { props: Object.fromEntries(props.map(({ name, field }) => [name, field.id])), problems }
}

export type MapProblem =
  { kind: 'field-not-defined'; name: string; field: Id } | { kind: 'reserved-name'; name: string }

/**
 * The names of a map with their fields, in the order of the map. A name with a problem has no entry.
 */
export const mappedProps = (
  props: PropMap,
  definition: ComponentTypeDefinition,
  reserved: readonly string[] = [],
): { props: { name: string; field: FieldDefinition }[]; problems: MapProblem[] } => {
  const entries: { name: string; field: FieldDefinition }[] = []
  const problems: MapProblem[] = []
  for (const [name, id] of Object.entries(props)) {
    const field = definition.fields.find((candidate) => candidate.id === id)
    if (reserved.includes(name)) {
      problems.push({ kind: 'reserved-name', name })
    } else if (field) {
      entries.push({ name, field })
    } else {
      problems.push({ kind: 'field-not-defined', name, field: id })
    }
  }
  return { props: entries, problems }
}
