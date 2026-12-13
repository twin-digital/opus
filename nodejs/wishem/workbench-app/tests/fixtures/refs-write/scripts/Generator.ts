import type { Handlers } from './Generator.script.gen.js'

const IMAGES: Readonly<Record<string, string>> = {
  a: 'sha256-a32393543759cd58a1b5dbb5078eccd45fd69814cd60e3773e37e259f068e4ae',
  b: 'sha256-cfe82242eac1b52b5dd717913f0811d7d7c256d6261b41f8ade200c9afbe9184',
}

export default {
  changed: ({ prompt }, context) => {
    if (!context.event.props.includes('prompt')) {
      return undefined
    }
    console.log(`target image before: ${context.ref('target')?.image ?? 'no value'}`)
    const image = prompt?.startsWith('sha256-') ? prompt : IMAGES[prompt ?? '']
    return { through: { target: { image } } }
  },
} satisfies Handlers
