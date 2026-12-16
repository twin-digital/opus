import { coversMediaType } from './media-types.js'
import { fieldName } from './prop-names.js'
import type { PropMap } from './prop-names.js'
import type {
  Component,
  ComponentOwner,
  ComponentTypeDefinition,
  FieldDefinition,
  FieldRequirement,
  Id,
  Model,
} from './model.js'

/**
 * A model and the name of its store. The model of the field is first.
 */
export interface ScopeModel {
  store: string
  model: Model
}

export type ReferenceScope = readonly ScopeModel[]

export interface ComponentTarget {
  store: string
  ownerKind: 'entity' | 'asset'
  owner: ComponentOwner
  component: Component
  definition: ComponentTypeDefinition
}

export type RequirementResult = { ok: true; props: PropMap } | { ok: false; unmet: FieldRequirement }

export type ReferenceCheck =
  | { ok: true; target: ComponentTarget; props: PropMap }
  | { ok: false; reason: 'no-target' }
  | { ok: false; reason: 'requirement'; target: ComponentTarget; unmet: FieldRequirement }

/**
 * True when `requires` is the list of a `component` field or a `component-list` field, and false for the ID of a component type or no value.
 */
export const isFieldRequirementList = (value: FieldDefinition['requires']): value is FieldRequirement[] =>
  Array.isArray(value)

/**
 * For example `"image" of the type "bytes" that accepts "image/*"`.
 */
export const describeRequirementItem = (item: FieldRequirement): string =>
  `"${item.name}" of the type "${item.type}"` + (item.accept === undefined ? '' : ` that accepts "${item.accept}"`)

const meetsItem = (field: FieldDefinition | undefined, item: FieldRequirement): field is FieldDefinition =>
  field?.type === item.type && (item.accept === undefined || coversMediaType(field.accept ?? [], item.accept))

/**
 * Gives the map from each name of the requirement to the ID of a field of the definition, or the first item that the
 * definition does not meet. An item matches the first field whose label is its name, character for character, and
 * else the first field whose prop name (`fieldName(label)`, `tileSize` for `Tile size`) is its name.
 */
export const meetsRequirement = (
  definition: ComponentTypeDefinition,
  requires: readonly FieldRequirement[],
): RequirementResult => {
  const props: Record<string, Id> = {}
  for (const item of requires) {
    const field =
      definition.fields.find((candidate) => candidate.label === item.name) ??
      definition.fields.find((candidate) => fieldName(candidate.label) === item.name)
    if (!meetsItem(field, item)) {
      return { ok: false, unmet: item }
    }
    props[item.name] = field.id
  }
  return { ok: true, props }
}

const OWNER_KINDS = [
  ['entity', (model: Model) => model.entities],
  ['asset', (model: Model) => model.assets],
] as const

/**
 * Each component of the scope, in the order of the models, then the entities, the assets, and the components.
 */
function* allComponents(scope: ReferenceScope): Generator<ComponentTarget> {
  for (const { store, model } of scope) {
    for (const [ownerKind, owners] of OWNER_KINDS) {
      for (const owner of owners(model)) {
        for (const component of owner.components) {
          const definition = model.definitions.find((candidate) => candidate.id === component.type)
          if (definition !== undefined) {
            yield { store, ownerKind, owner, component, definition }
          }
        }
      }
    }
  }
}

/**
 * The map from each component ID of the scope to its component. The first model that has an ID wins.
 */
export const indexComponents = (scope: ReferenceScope): Map<Id, ComponentTarget> => {
  const index = new Map<Id, ComponentTarget>()
  for (const target of allComponents(scope)) {
    if (!index.has(target.component.id)) {
      index.set(target.component.id, target)
    }
  }
  return index
}

/**
 * The component with the ID in the first model of the scope that has it.
 */
export const findComponent = (scope: ReferenceScope, id: Id): ComponentTarget | undefined => {
  for (const target of allComponents(scope)) {
    if (target.component.id === id) {
      return target
    }
  }
  return undefined
}

const requirementOf = (field: FieldDefinition): readonly FieldRequirement[] =>
  isFieldRequirementList(field.requires) ? field.requires : []

/**
 * `field` is a `component` field. No `requires` is the empty requirement.
 */
export const checkComponentReference = (scope: ReferenceScope, field: FieldDefinition, value: Id): ReferenceCheck => {
  const target = findComponent(scope, value)
  if (target === undefined) {
    return { ok: false, reason: 'no-target' }
  }
  const result = meetsRequirement(target.definition, requirementOf(field))
  return result.ok ?
      { ok: true, target, props: result.props }
    : { ok: false, reason: 'requirement', target, unmet: result.unmet }
}

/**
 * Each component of the scope that meets the requirement of `field`.
 */
export const componentTargets = (scope: ReferenceScope, field: FieldDefinition): ComponentTarget[] => {
  const requires = requirementOf(field)
  return [...allComponents(scope)].filter((target) => meetsRequirement(target.definition, requires).ok)
}
