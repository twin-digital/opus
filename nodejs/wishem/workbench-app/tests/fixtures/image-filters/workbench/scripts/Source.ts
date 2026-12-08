import { task } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Source.script.gen.js'

export default {
  generate: task(
    async ({ service, count, images, target }, { secrets, fetch, bytes }) => {
      const made = [...(images ?? [])]
      for (let request = 0; request < (count ?? 0); request += 1) {
        const response = await fetch(service ?? '', {
          method: 'POST',
          headers: { authorization: `Bearer ${secrets['fake-image']}`, 'content-type': 'application/json' },
          body: JSON.stringify({ description: 'a square', image_size: { width: 32, height: 32 } }),
        })
        if (response.status !== 200) {
          throw new Error(`The service answered ${String(response.status)}.`)
        }
        const { image } = (await response.json()) as { image: { base64: string } }
        const data = Uint8Array.from(atob(image.base64.split(',')[1] ?? ''), (character) => character.charCodeAt(0))
        made.push({ image: await bytes.put(data, 'image/png'), notes: {} })
      }
      return { images: made, ...(target === undefined ? {} : { through: { target: { images: made } } }) }
    },
    { timeLimit: 20 },
  ),
} satisfies Handlers<'generate'>
