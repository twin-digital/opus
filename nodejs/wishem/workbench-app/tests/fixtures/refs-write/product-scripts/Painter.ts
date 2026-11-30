import type { Handlers } from './Painter.script.gen.js'

const H1 = 'sha256-a32393543759cd58a1b5dbb5078eccd45fd69814cd60e3773e37e259f068e4ae'
const H2 = 'sha256-cfe82242eac1b52b5dd717913f0811d7d7c256d6261b41f8ade200c9afbe9184'

export default {
  'time/advance': (_props, { event }) => ({ through: { target: { image: event.ticks % 2 === 0 ? H1 : H2 } } }),
} satisfies Handlers
