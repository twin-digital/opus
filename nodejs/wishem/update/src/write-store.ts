import { storeInputs, type Model } from '@thrashplay/wishem-core'
import type { ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { UPDATE_ID, updateInputTypes } from './names.js'
import type { StoreWrite } from './part.js'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/** The store input that a write stands for, with the source and the sequence number of the input of the write. */
export const writeInput = (store: ModelSubsystem<Model>, input: RecordedInput, write: StoreWrite): RecordedInput => {
  const inputs = storeInputs(store.id)
  const made = write.type === 'set-field' ? inputs.setField(write.payload) : inputs.clearField(write.payload)
  return { ...input, type: made.type, payload: made.payload }
}

/**
 * The wrapped store (the ID and the first part of `store`): it applies each input of the store as the store does,
 * and then the `writes` of the part `update`. It needs no script.
 */
export const createWritesStore = (store: ModelSubsystem<Model>): ModelSubsystem<Model> => {
  const storeTypes = new Set(store.inputs)
  return {
    id: store.id,
    inputs: updateInputTypes(store.inputs),
    initial: store.initial,
    apply: (part, input, context) => {
      let next = storeTypes.has(input.type) ? store.apply(part, input, context) : part
      const state = context.read()[UPDATE_ID]
      const writes = isRecord(state) ? (state.writes as readonly StoreWrite[] | undefined) : undefined
      for (const write of writes ?? []) {
        next = store.apply(next, writeInput(store, input, write), context)
      }
      return next
    },
  }
}
