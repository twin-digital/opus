import type { Handlers } from './Step.script.gen.js'

export default {
  push: ({ images }) => ({ through: { target: { images: images ?? [] } } }),
} satisfies Handlers<'push'>
