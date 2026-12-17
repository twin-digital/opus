import { task } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Maker.script.gen.js'

// The type of the product.
const GLOW = 'ct_2d9f6b05-8a31-4e7c-b4a2-5f1c0e8d7a96'

export default {
  // Adds one asset with a `Glow` component to the model.
  make: task(
    (_props, context) =>
      Promise.resolve({
        newAssets: [
          { id: context.newId('asset'), components: [{ id: context.newId('component'), type: GLOW, fields: {} }] },
        ],
      }),
    { timeLimit: 20 },
  ),
} satisfies Handlers<'make'>
