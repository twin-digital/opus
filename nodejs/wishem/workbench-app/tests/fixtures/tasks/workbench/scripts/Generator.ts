// A task is a function with the registry key of `@thrashplay/wishem-scripts`, so the file has no import.
interface Props {
  readonly service: string | undefined
  readonly image: string | undefined
}

interface Context {
  readonly signal: AbortSignal
  readonly bytes: {
    put(data: Uint8Array, mediaType: string): Promise<string>
    get(hash: string): Promise<Uint8Array | undefined>
  }
}

const task = (handler: (props: Props, context: Context) => unknown) =>
  Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 20 } })

const BODY = { description: 'a slime', image_size: { width: 32, height: 32 } }

export default {
  start: task(() => ({ startedAt: Date.now() })),
  // Reads the bytes of `image` and writes their length, which proves the read.
  read: task(async ({ image }, { bytes }) => ({ startedAt: (await bytes.get(image ?? ''))?.length ?? -1 })),
  generate: task(async ({ service }, { signal, bytes }) => {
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
  }),
}
