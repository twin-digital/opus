import type { EventValue, EventValues } from '@thrashplay/wishem-scripts'

/**
 * A frozen copy of the values of a custom event, with a null prototype. No value: an empty object.
 */
export const frozenValues = (values?: EventValues): EventValues =>
  Object.freeze(Object.assign(Object.create(null) as Record<string, EventValue>, values))
