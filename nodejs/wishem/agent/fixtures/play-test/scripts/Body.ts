import type { Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly x: number | undefined
  readonly defeated: boolean | undefined
  readonly mood: number | undefined
}

const script: Script<Props> = {
  'time/advance': (_props, context) => ({ mood: Math.floor(context.random() * 1000) }),
}

export default script
