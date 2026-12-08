import { storeInputs, type Model } from '@thrashplay/wishem-core'
import type { ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { UPDATE_ID, updateInputTypes } from './names.js'
import type { StoreWrite } from './part.js'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/**
 * The store input that a write stands for, with the source and the sequence number of the input of the write.
 */
export const writeInput = (store: ModelSubsystem<Model>, input: RecordedInput, write: StoreWrite): RecordedInput => {
  const inputs = storeInputs(store.id)
  const made =
    write.type === 'add-asset' ? inputs.addAsset(write.payload.asset)
    : write.type === 'set-field' ? inputs.setField(write.payload)
    : inputs.clearField(write.payload)
  return { ...input, type: made.type, payload: made.payload }
}

export interface WritesStoreOptions {
  /**
   * The ID of the store of the update subsystem. A write with no `store` goes to it. Default: the ID of `store`.
   */
  owner?: string
  /**
   * More input types, for the wrapped store of a target: the input types that the update subsystem handles. Default: none.
   */
  inputs?: readonly string[]
}

/**
 * The wrapped store (the ID and the first part of `store`): it applies each input of the store as the store does,
 * and then, for an input that the update subsystem handles, the `writes` of the part `update` whose store is its own.
 * It needs no script.
 */
export const createWritesStore = (
  store: ModelSubsystem<Model>,
  options: WritesStoreOptions = {},
): ModelSubsystem<Model> => {
  const storeTypes = new Set(store.inputs)
  const owner = options.owner ?? store.id
  const inputs = [...new Set([...updateInputTypes(store.inputs), ...(options.inputs ?? [])])]
  const handled = new Set(options.inputs ?? updateInputTypes(store.inputs))
  return {
    id: store.id,
    inputs,
    initial: store.initial,
    apply: (part, input, context) => {
      let next = storeTypes.has(input.type) ? store.apply(part, input, context) : part
      if (!handled.has(input.type)) {
        return next
      }
      const state = context.read()[UPDATE_ID]
      const writes = isRecord(state) ? (state.writes as readonly StoreWrite[] | undefined) : undefined
      for (const write of writes ?? []) {
        if ((write.store ?? owner) === store.id) {
          next = store.apply(next, writeInput(store, input, write), context)
        }
      }
      return next
    },
  }
}
