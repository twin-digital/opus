import type { Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly target: string | undefined
  readonly prompt: string | undefined
}

type Refs = Record<'target', { image?: string }>

const IMAGES: Readonly<Record<string, string>> = {
  a: 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  b: 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  go: 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
}

export default {
  start: ({ prompt }) => {
    if (prompt !== 'go') {
      return undefined
    }
    return { through: { target: { image: IMAGES.go } } }
  },
  changed: ({ prompt }, { event, ref }) => {
    if (!event.props.includes('prompt')) {
      return undefined
    }
    console.log(`target image before: ${ref('target')?.image ?? 'no value'}`)
    return { through: { target: { image: prompt === undefined ? undefined : IMAGES[prompt] } } }
  },
} satisfies Script<Props, never, Refs>
