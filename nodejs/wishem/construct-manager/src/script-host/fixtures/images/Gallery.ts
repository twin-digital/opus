import type { Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly images:
    | readonly {
        readonly image: string
        readonly candidate?: string
        readonly notes: Readonly<Record<string, string | number | boolean>>
      }[]
    | undefined
}

const attempt = (what: string, change: () => void) => {
  try {
    change()
    console.log(`${what}: no error`)
  } catch (error) {
    console.log(`${what}: ${error instanceof TypeError ? 'TypeError' : 'other error'}`)
  }
}

export default {
  start: ({ images }) => {
    if (images === undefined) {
      return undefined
    }
    console.log(`images: ${images.map((item) => item.image.slice(7, 13)).join(',')}`)
    attempt('list', () => {
      ;(images as unknown as unknown[]).push({})
    })
    attempt('item', () => {
      ;(images[0] as { image: string }).image = 'x'
    })
    attempt('notes', () => {
      ;(images[0]?.notes as Record<string, number>).x = 1
    })
    return undefined
  },
} satisfies Script<Props>
