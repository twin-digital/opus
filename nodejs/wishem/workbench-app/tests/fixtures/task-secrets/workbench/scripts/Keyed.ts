import { task } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Keyed.script.gen.js'

const BODY = { description: 'a slime', image_size: { width: 32, height: 32 } }

export default {
  shout: task((_props, { secrets }) => Promise.resolve({ note: secrets['fake-image'].toUpperCase() }), {
    timeLimit: 20,
  }),
  leak: task((_props, { secrets }) => Promise.resolve({ note: secrets['fake-image'] }), { timeLimit: 20 }),
  noisy: task(
    async (_props, context) => {
      const key = context.secrets['fake-image']
      context.progress('Using ' + key)
      // eslint-disable-next-line wishem/no-fixed-wait -- the delay is the work of the fixture task
      await new Promise((resolve) => setTimeout(resolve, 1500))
      console.log('key', key)
      throw new Error('The service refused ' + key + '.')
    },
    { timeLimit: 20 },
  ),
  put: task(
    async (_props, { secrets, bytes }) => {
      await bytes.put(new TextEncoder().encode(secrets['fake-image']), 'text/plain')
    },
    { timeLimit: 20 },
  ),
  generate: task(
    async ({ service }, { secrets, fetch, signal, bytes }) => {
      const response = await fetch(service ?? '', {
        method: 'POST',
        signal,
        headers: { authorization: `Bearer ${secrets['fake-image']}`, 'content-type': 'application/json' },
        body: JSON.stringify(BODY),
      })
      if (response.status !== 200) {
        throw new Error(`The service answered ${String(response.status)}.`)
      }
      const { image } = (await response.json()) as { image: { base64: string } }
      const data = new Uint8Array(Buffer.from(image.base64.split(',')[1] ?? '', 'base64'))
      return { image: await bytes.put(data, 'image/png') }
    },
    { timeLimit: 20 },
  ),
  // Keeps the key in a global for the task of `Plain`.
  stash: task(
    (_props, { secrets }) => {
      Object.assign(globalThis, { wishemStash: secrets['fake-image'] })
      return Promise.resolve()
    },
    { timeLimit: 20 },
  ),
} satisfies Handlers<'shout' | 'leak' | 'noisy' | 'put' | 'generate' | 'stash'>
