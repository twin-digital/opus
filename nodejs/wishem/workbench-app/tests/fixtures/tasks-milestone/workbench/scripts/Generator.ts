import { task } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Generator.script.gen.js'

export default {
  generate: task(
    async ({ service, prompt, round, target }, context) => {
      const { secrets, fetch, bytes } = context
      context.progress('Asking the service')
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
      const made = { image: await bytes.put(data, 'image/png'), round: (round ?? 0) + 1 }
      return { ...made, ...(target === undefined ? {} : { through: { target: made } }) }
    },
    { timeLimit: 20 },
  ),
  // The secret guard refuses this result.
  leak: task((_props, { secrets }) => Promise.resolve({ note: secrets['fake-image'] }), { timeLimit: 20 }),
} satisfies Handlers<'generate' | 'leak'>
