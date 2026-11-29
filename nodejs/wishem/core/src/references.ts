import type { FieldDefinition, FieldRequirement } from './model.js'

/** True when `requires` is the list of a `component` field, and false for the ID of a component type or no value. */
export const isFieldRequirementList = (value: FieldDefinition['requires']): value is FieldRequirement[] =>
  Array.isArray(value)
