import type { FieldValue, Id } from '@thrashplay/wishem-core'
import type { UpdatePart } from './part.js'

/**
 * One write of a handler, with the name of its script.
 */
export interface ScriptWrite {
  readonly script: string
  readonly component: Id
  readonly field: Id
  /**
   * `undefined` for a `clear-field` write.
   */
  readonly value: FieldValue | undefined
  /**
   * The ID of the store of the target.
   */
  readonly store: string
}

/**
 * The writes of fields of the last input of the part `update`, in order, each with its script.
 * `store` is the ID of the store of the update subsystem.
 */
export const scriptWrites = (part: UpdatePart, store = 'store'): readonly ScriptWrite[] =>
  part.writes.flatMap((write) =>
    write.type === 'add-asset' ?
      []
    : [
        {
          script: write.script,
          component: write.payload.component,
          field: write.payload.field,
          value: write.type === 'set-field' ? write.payload.value : undefined,
          store: write.store ?? store,
        },
      ],
  )
