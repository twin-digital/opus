import type { Script } from '@thrashplay/wishem-scripts'

const BODY = 'ct_968eb3f3-0a73-4011-9854-c2ed23709191'

interface Props {
  readonly target: string | undefined
  readonly swinging: boolean | undefined
}

interface Refs {
  readonly target: { readonly x: number | undefined; readonly defeated: boolean | undefined }
}

const script: Script<Props, 'swing', Refs> = {
  swing: (_props, context) => {
    const x = context.components(context.self.entity, BODY)[0]?.props?.x
    const targetX = context.ref('target')?.x
    const near = typeof x === 'number' && targetX !== undefined && Math.abs(x - targetX) <= 1
    return near ? { swinging: true } : undefined
  },
  'time/advance': ({ swinging }) =>
    swinging === true ? { swinging: false, through: { target: { defeated: true } } } : undefined,
}

export default script
