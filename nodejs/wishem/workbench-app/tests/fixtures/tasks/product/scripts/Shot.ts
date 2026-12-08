import { task } from '@thrashplay/wishem-scripts'

interface Props {
  readonly service: string | undefined
  readonly image: string | undefined
}

const BODY = { description: 'a slime', image_size: { width: 32, height: 32 } }

export default {
  // Reads the bytes of `image` and writes their length as the text of `service`, which proves the read.
  read: task<Props>(
    async ({ image }, { bytes }) => ({
      service: `read ${String((await bytes.get(image ?? ''))?.length ?? -1)}`,
    }),
    { timeLimit: 20 },
  ),
  generate: task<Props>(
    async ({ service }, { fetch, signal, bytes }) => {
      const response = await fetch(service ?? '', {
        method: 'POST',
        signal,
        headers: { authorization: 'Bearer test-key', 'content-type': 'application/json' },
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
}
