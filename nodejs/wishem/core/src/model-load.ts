import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { ModelSubsystem } from '@thrashplay/wishem-hub'
import type { Model } from './model.js'

export const PRODUCT_LOAD_ID = 'product-load'
export const PRODUCT_LOADER_ID = 'product-loader'
export const HELD_STORE_MESSAGE =
  'The model of the product on the disk is not correct, so the product cannot change. Repair the file that the problems panel names.'

export interface ModelLoadPart {
  readonly loaded: boolean
}

export interface ModelLoadOptions {
  /**
   * Default `product-load`.
   */
  id?: string
  /**
   * The ID of the held store, for example `product`.
   */
  store: string
  /**
   * The source whose `<store>/replace-model` loads the model.
   */
  loader: string
  loaded: boolean
}

const LOADED: ModelLoadPart = Object.freeze({ loaded: true })
const NOT_LOADED: ModelLoadPart = Object.freeze({ loaded: false })

/**
 * The load part. It applies only `<store>/replace-model`:
 * from the loader source it gives `{ loaded: true }`, and from each other source it keeps the part.
 */
export const createModelLoad = (options: ModelLoadOptions): ModelSubsystem<ModelLoadPart> => {
  const type = `${options.store}/replace-model`
  return {
    id: options.id ?? PRODUCT_LOAD_ID,
    inputs: [type],
    initial: options.loaded ? LOADED : NOT_LOADED,
    apply: (part, input) => (input.source === options.loader && !part.loaded ? LOADED : part),
  }
}

/**
 * `true` for `{ loaded: true }` and for a value that is not a load part (no part).
 */
export const isModelLoaded = (part: unknown): boolean =>
  typeof part !== 'object' || part === null || (part as { loaded?: unknown }).loaded !== false

/**
 * Refuses each input of `store` while the part `load` is not loaded, except `replace-model` from `loader`.
 */
export const holdStore = (
  store: ModelSubsystem<Model>,
  options: { load: string; loader: string },
): ModelSubsystem<Model> => ({
  ...store,
  apply: (part, input, context) => {
    const held = !isModelLoaded(context.read()[options.load])
    if (held && !(input.type === `${store.id}/replace-model` && input.source === options.loader)) {
      throw new InputRefusedError([{ message: HELD_STORE_MESSAGE }])
    }
    return store.apply(part, input, context)
  },
})
