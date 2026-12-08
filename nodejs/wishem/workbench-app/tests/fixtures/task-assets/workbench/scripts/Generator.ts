import { task } from '@thrashplay/wishem-scripts'
import type { ResultAsset } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Generator.script.gen.js'

// The types and fields of the workbench.
const GENERATION = 'ct_b19c4e72-8a05-4d36-bf14-2c7e9a6d3f80'
const GENERATION_PROMPT = 'fld_7f3c0a85-9e21-4b6d-a417-d2b8e5c9f036'
const IMAGE = 'ct_f4a8d0c6-1e93-47b2-8d5a-7b0c3e9f2a14'
const IMAGE_BYTES = 'fld_d5b2e8f1-3a67-4c09-8f2d-0e9a7c4b6150'
// The type `Image` of the product.
const PRODUCT_IMAGE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2'
// No model defines this type.
const UNDEFINED = 'ct_00000000-0000-4000-8000-000000000000'

export default {
  // Keeps each image as a candidate. The first run adds the product asset, and each run writes its image.
  generate: task(
    async ({ prompt, service, outputs, target }, context) => {
      const { secrets, fetch, bytes } = context
      const response = await fetch(service ?? '', {
        method: 'POST',
        headers: { authorization: `Bearer ${secrets['fake-image']}`, 'content-type': 'application/json' },
        body: JSON.stringify({ description: prompt, image_size: { width: 32, height: 32 } }),
      })
      if (response.status !== 200) {
        throw new Error(`The service answered ${String(response.status)}.`)
      }
      const { image } = (await response.json()) as { image: { base64: string } }
      const data = Uint8Array.from(atob(image.base64.split(',')[1] ?? ''), (character) => character.charCodeAt(0))
      const hash = await bytes.put(data, 'image/png')
      const candidate: ResultAsset = {
        id: context.newId('asset'),
        components: [
          { id: context.newId('component'), type: GENERATION, fields: { [GENERATION_PROMPT]: prompt ?? '' } },
          { id: context.newId('component'), type: IMAGE, fields: { [IMAGE_BYTES]: hash } },
        ],
      }
      const part =
        target === undefined ? { id: context.newId('component'), type: PRODUCT_IMAGE, fields: {} } : undefined
      return {
        newAssets: [
          candidate,
          ...(part === undefined ? [] : [{ id: context.newId('asset'), product: true, components: [part] }]),
        ],
        outputs: [...(outputs ?? []), candidate.id],
        picked: candidate.id,
        ...(part === undefined ? {} : { target: part.id }),
        through: { target: { bytes: hash } },
      }
    },
    { timeLimit: 20 },
  ),
  // The product does not define the type of its asset, so the whole result is refused.
  broken: task(
    ({ outputs }, context) => {
      const candidate: ResultAsset = {
        id: context.newId('asset'),
        components: [{ id: context.newId('component'), type: GENERATION, fields: { [GENERATION_PROMPT]: 'broken' } }],
      }
      const refused = { id: context.newId('component'), type: UNDEFINED, fields: {} }
      return Promise.resolve({
        newAssets: [candidate, { id: context.newId('asset'), product: true, components: [refused] }],
        outputs: [...(outputs ?? []), candidate.id],
      })
    },
    { timeLimit: 20 },
  ),
} satisfies Handlers<'generate' | 'broken'>
