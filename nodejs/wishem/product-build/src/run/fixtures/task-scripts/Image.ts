import { task } from '@thrashplay/wishem-scripts'

type Props = Readonly<Record<string, string>>

const BODY = { description: 'a slime', image_size: { width: 32, height: 32 } }

export default {
  // Fetches the PNG from the image service and puts it through `bytes`.
  fetch: task<Props>(async (props, { fetch, signal, bytes }) => {
    const response = await fetch(props.url, {
      method: 'POST',
      signal,
      headers: { authorization: `Bearer ${props.key}`, 'content-type': 'application/json' },
      body: JSON.stringify(BODY),
    })
    const body = (await response.json()) as { image: { base64: string } }
    const data = Buffer.from(body.image.base64.split(',')[1], 'base64')
    return { picture: await bytes.put(new Uint8Array(data), 'image/png') }
  }),
  put: task<Props>(async (_props, { bytes }) => ({
    picture: await bytes.put(new Uint8Array([1, 2, 3]), 'application/octet-stream'),
  })),
  // Reports what the task sees of the values of its event.
  inspect: task<Props>((_props, context) => {
    const { values } = context.event as unknown as { values: Record<string, unknown> }
    return Promise.resolve({
      note: JSON.stringify({
        values,
        nullPrototype: Object.getPrototypeOf(values) === null,
        frozen: Object.isFrozen(context.event) && Object.isFrozen(values),
        toString: typeof values.toString,
      }),
    })
  }),
  // Throws an asynchronous error with the key near the cut of the error line.
  late: task<Props>((props) => {
    setTimeout(() => {
      throw new Error('x'.repeat(492) + props.key)
    }, 10)
    return Promise.resolve({})
  }),
  // Logs an object with a string that crosses the cut of 10000 characters of `util.inspect`.
  'inspect-long': task<Props>((props) => {
    console.log({ a: 'x'.repeat(9995) + props.key })
    return Promise.resolve({})
  }),
  pid: task<Props>(() => Promise.resolve({ note: String(process.pid) })),
  // Sends a progress line, then blocks the event loop.
  block: task<Props>((_props, context) => {
    context.progress('blocking')
    for (;;) {
      // The loop never ends.
    }
  }),
}
