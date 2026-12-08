import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'

/**
 * The scripts folder with the script `Generator`.
 */
export const REFS_SCRIPTS = fileURLToPath(new URL('./fixtures/refs/', import.meta.url))

export const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
export const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
/**
 * A hash that no byte index of the tests holds; the script `Generator` writes it for the prompt `missing`.
 */
export const H_MISSING = 'sha256-2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881'
export const GENERATOR = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
export const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
export const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
export const PROMPT = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
export const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
export const C_GENERATOR = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
export const C_SPRITE = 'c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b'
export const C_GONE = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
export const E_SPRITE = 'e_7f8a9b0c-1d2e-4f3a-9b4c-5d6e7f8a9b0c'

/**
 * The workbench model: the `Generator` refers to `target`, with `prompt` when it is given.
 */
export const workbenchModel = (target = C_SPRITE, prompt?: string): Model => ({
  assets: [],
  definitions: [
    {
      id: GENERATOR,
      label: 'Generator',
      fields: [
        {
          id: TARGET,
          label: 'target',
          type: 'component',
          requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
        },
        { id: PROMPT, label: 'prompt', type: 'string' },
      ],
    },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [
        {
          id: C_GENERATOR,
          type: GENERATOR,
          enabled: true,
          fields: { [TARGET]: target, ...(prompt === undefined ? {} : { [PROMPT]: prompt }) },
        },
      ],
    },
  ],
})

/**
 * The product model: one `Sprite` with no image.
 */
export const productModel: Model = {
  assets: [],
  definitions: [
    { id: SPRITE, label: 'Sprite', fields: [{ id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }] },
  ],
  entities: [
    {
      id: E_SPRITE,
      enabled: true,
      components: [{ id: C_SPRITE, type: SPRITE, enabled: true, fields: {} }],
    },
  ],
}

/**
 * The image of the `Sprite` in a product model.
 */
export const imageOf = (product: unknown): unknown =>
  (product as Model).entities.flatMap((entity) => entity.components).find((component) => component.id === C_SPRITE)
    ?.fields[IMAGE]
