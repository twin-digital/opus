import {
  checkComponentReference,
  componentTargets,
  describeRequirementItem,
  type ComponentTarget,
  type FieldDefinition,
  type FieldValue,
  type ReferenceScope,
} from '@thrashplay/wishem-core'
import { entityName, shortId } from './entity-name.js'
import type { ComponentOption, ComponentOptionGroup, ReferenceState } from './FieldRow.js'

const GROUP_LABELS = ['Workbench', 'Product'] as const

/**
 * For example `Sprite · c_9d8c7b6a in asset a_5f0e1d2c`.
 */
const optionText = (scope: ReferenceScope, target: ComponentTarget): string => {
  const head = `${target.definition.label} · ${shortId(target.component.id)}`
  if (target.ownerKind === 'asset') {
    return `${head} in asset ${shortId(target.owner.id)}`
  }
  const model = scope.find(({ model: candidate }) => candidate.entities.includes(target.owner))?.model
  const name = entityName(target.owner, model?.definitions ?? [])
  return `${head} in ${name} · ${shortId(target.owner.id)}`
}

const groupIndex = (scope: ReferenceScope, target: ComponentTarget): number =>
  scope.findIndex(({ model }) => (target.ownerKind === 'asset' ? model.assets : model.entities).includes(target.owner))

/**
 * The options and the state of the value of a `component` field.
 */
export const componentFieldView = (
  scope: ReferenceScope,
  field: FieldDefinition,
  value: FieldValue | undefined,
): { groups: ComponentOptionGroup[]; reference?: ReferenceState } => {
  const buckets = scope.map((): ComponentOption[] => [])
  for (const target of componentTargets(scope, field)) {
    buckets[groupIndex(scope, target)]?.push({ id: target.component.id, text: optionText(scope, target) })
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
    return { groups, reference: { text: optionText(scope, check.target) } }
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
  const text = optionText(scope, check.target)
  const label = `${check.target.definition.label} · ${shortId(check.target.component.id)}`
  return {
    groups,
    reference: {
      text,
      problem: `The reference is not valid: ${label} has no field ${describeRequirementItem(check.unmet)}. Select a different component.`,
    },
  }
}
