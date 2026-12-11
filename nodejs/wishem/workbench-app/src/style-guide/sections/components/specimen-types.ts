import type { Model } from '@thrashplay/wishem-core'
import { COLOR_FIELD, COLOR_TYPE, COUNT_FIELD, COUNTER_TYPE } from '@thrashplay/wishem-sample-product'

export const SWITCH_TYPE = 'ct_3c1b7a52-0d4e-4f6a-9b8c-5e2d1f0a9c77'
export const TARGET_FIELD = 'fld_8a2f6d14-7b3c-4e90-a1d5-6c4b2e0f9d38'

export const colorType = {
  id: COLOR_TYPE,
  label: 'Color',
  fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }],
} satisfies Model['definitions'][number]
export const counterType = {
  id: COUNTER_TYPE,
  label: 'Counter',
  fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }],
} satisfies Model['definitions'][number]
export const switchType = {
  id: SWITCH_TYPE,
  label: 'Switch',
  fields: [{ id: TARGET_FIELD, label: 'target', type: 'reference' }],
} satisfies Model['definitions'][number]

/**
 * The component types of the specimens: the options of the select `Component type`.
 * This module imports no other specimen module, so that no import cycle can form.
 */
export const specimenTypes = [colorType, counterType, switchType].map(({ id, label }) => ({ id, label }))
