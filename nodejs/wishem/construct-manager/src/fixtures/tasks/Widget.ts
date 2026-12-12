import { readFileSync, writeFileSync } from 'node:fs'
import type { TaskContext } from '@thrashplay/wishem-scripts'

type Props = Readonly<Record<string, string>>

const BODY = { description: 'a slime', image_size: { width: 32, height: 32 } }

export default {
  // Fetches the PNG from the image service and puts it through `bytes`.
  fetch: async (props: Props, { fetch, signal, bytes, progress }: TaskContext) => {
    progress('fetching')
    const response = await fetch(props.url, {
      method: 'POST',
      signal,
      headers: { authorization: `Bearer ${props.key}`, 'content-type': 'application/json' },
      body: JSON.stringify(BODY),
    })
    const body = (await response.json()) as { image: { base64: string } }
    const data = Buffer.from(body.image.base64.split(',')[1], 'base64')
    return { image: await bytes.put(new Uint8Array(data), 'image/png') }
  },
  // Reads the reference of the prop `target`.
  ref: (_props: Props, { ref }: TaskContext) => ({ target: ref('target') }),
  'put-big': async (_props: Props, { bytes }: TaskContext) => {
    try {
      await bytes.put(new Uint8Array(32 * 1024 * 1024 + 1), 'application/octet-stream')
      return { caught: undefined }
    } catch (error) {
      return { caught: (error as Error).message }
    }
  },
  'put-exact': async (_props: Props, { bytes }: TaskContext) => {
    try {
      await bytes.put(new Uint8Array(32 * 1024 * 1024), 'application/octet-stream')
      return { caught: undefined }
    } catch (error) {
      return { caught: (error as Error).message }
    }
  },
  pid: () => ({ pid: process.pid }),
  version: () => ({ version: 1 }),
  'put-get': async (_props: Props, { bytes }: TaskContext) => {
    const hash = await bytes.put(new Uint8Array([1, 2, 3]), 'application/octet-stream')
    const back = await bytes.get(hash)
    const none = await bytes.get('sha256-none')
    return {
      hash,
      back: back === undefined ? undefined : Array.from(back),
      none: none === undefined ? undefined : 'some',
    }
  },
  'put-fails': async (_props: Props, { bytes }: TaskContext) => {
    try {
      await bytes.put(new Uint8Array([9]), 'text/plain')
      return { caught: undefined }
    } catch (error) {
      return { caught: (error as Error).message }
    }
  },
  warn: () => {
    console.error('line from the task')
    return {}
  },
  // Sends a progress line, then blocks the event loop.
  block: (_props: Props, { progress }: TaskContext): never => {
    progress('blocking')
    for (;;) {
      // The loop never ends.
    }
  },
  die: () => {
    process.kill(process.pid, 'SIGKILL')
  },
  read: (props: Props) => ({ text: readFileSync(props.path, 'utf8') }),
  write: (props: Props) => {
    writeFileSync(props.path, 'written')
    return {}
  },
}
