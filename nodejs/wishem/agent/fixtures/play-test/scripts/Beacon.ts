import { task } from '@thrashplay/wishem-scripts'
import type { Script } from '@thrashplay/wishem-scripts'

const SERVICE = 'http://fake-image.invalid'

interface Props {
  readonly image: string | undefined
}

const script: Script<Props, 'ping'> = {
  ping: task(
    async (_props, { fetch, signal, bytes }) => {
      const response = await fetch(`${SERVICE}/v2/create-image-pixen`, {
        method: 'POST',
        signal,
        headers: { authorization: 'Bearer fake-key-play-test', 'content-type': 'application/json' },
        body: JSON.stringify({ description: 'a beacon', image_size: { width: 32, height: 32 } }),
      })
      const { image } = (await response.json()) as { image: { base64: string } }
      const binary = atob(image.base64.slice(image.base64.indexOf(',') + 1))
      const data = new Uint8Array(binary.length)
      for (let index = 0; index < binary.length; index += 1) {
        data[index] = binary.charCodeAt(index)
      }
      return { image: await bytes.put(data, 'image/png') }
    },
    { timeLimit: 30 },
  ),
}

export default script
