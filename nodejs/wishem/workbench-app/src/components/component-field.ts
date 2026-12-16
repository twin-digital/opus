import {
  checkComponentReference,
  entityNames,
  componentTargets,
  describeRequirementItem,
  type ComponentTarget,
  type FieldDefinition,
  type FieldValue,
  type Id,
  type ReferenceScope,
} from '@thrashplay/wishem-core'
import { assetText, pathsOf, type AssetFilesByStore } from './assets.js'
import { shortId } from './entity-name.js'
import type { ComponentListItem, ComponentOption, ComponentOptionGroup, ReferenceState } from './FieldRow.js'

const GROUP_LABELS = ['Workbench', 'Product'] as const

const groupIndex = (scope: ReferenceScope, target: ComponentTarget): number =>
  scope.findIndex(({ model }) => (target.ownerKind === 'asset' ? model.assets : model.entities).includes(target.owner))

/**
 * For example `Sprite · c_9d8c7b6a in asset hero · a_5f0e1d2c`.
 */
const optionText = (
  scope: ReferenceScope,
  target: ComponentTarget,
  names: readonly ReadonlyMap<Id, string>[],
  files?: AssetFilesByStore,
): string => {
  const head = `${target.definition.label} · ${shortId(target.component.id)}`
  const { definitions } = scope[groupIndex(scope, target)].model
  if (target.ownerKind === 'asset') {
    const paths = pathsOf(files?.[target.store], target.owner.id)
    return `${head} in asset ${assetText(target.owner, definitions, paths)}`
  }
  return `${head} in ${names[groupIndex(scope, target)]?.get(target.owner.id) ?? 'No components'} · ${shortId(target.owner.id)}`
}

/**
 * The options and the state of the value of a `component` field.
 */
export const componentFieldView = (
  scope: ReferenceScope,
  field: FieldDefinition,
  value: FieldValue | undefined,
  files?: AssetFilesByStore,
): { groups: ComponentOptionGroup[]; reference?: ReferenceState } => {
  const names = scope.map(({ model }) => entityNames(model))
  const buckets = scope.map((): ComponentOption[] => [])
  for (const target of componentTargets(scope, field)) {
    buckets[groupIndex(scope, target)]?.push({ id: target.component.id, text: optionText(scope, target, names, files) })
  }
  const groups = buckets.flatMap((options, index): ComponentOptionGroup[] => {
    if (options.length === 0) {
      return []
    }
    return scope.length > 1 ? [{ label: GROUP_LABELS[index], options }] : [{ options }]
  })
  if (typeof value !== 'string') {
    return { groups }
  }
  const check = checkComponentReference(scope, field, value)
  if (check.ok) {
    return { groups, reference: { text: optionText(scope, check.target, names, files) } }
  }
  if (check.reason === 'no-target') {
    return {
      groups,
      reference: {
        text: shortId(value),
        problem: `The reference is not valid: no component has the ID ${value}. Select a different component.`,
      },
    }
  }
  const text = optionText(scope, check.target, names, files)
  const label = `${check.target.definition.label} · ${shortId(check.target.component.id)}`
  return {
    groups,
    reference: {
      text,
      problem: `The reference is not valid: ${label} has no field ${describeRequirementItem(check.unmet)}. Select a different component.`,
    },
  }
}

/**
 * The items of the value of a `component-list` field, in order. An item with no target has no text.
 */
export const componentListView = (
  scope: ReferenceScope,
  field: FieldDefinition,
  value: FieldValue | undefined,
  files?: AssetFilesByStore,
): ComponentListItem[] => {
  const names = scope.map(({ model }) => entityNames(model))
  return (Array.isArray(value) ? (value as readonly string[]) : []).map((id) => {
    const check = checkComponentReference(scope, field, id)
    return !check.ok && check.reason === 'no-target' ?
        { id }
      : { id, text: optionText(scope, check.target, names, files) }
  })
}
