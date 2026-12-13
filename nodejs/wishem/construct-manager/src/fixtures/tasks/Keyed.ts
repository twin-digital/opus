import type { TaskContext } from '@thrashplay/wishem-scripts'

type Props = Readonly<Record<string, string>>

const secretOf = ({ secrets }: TaskContext): string => (secrets as Readonly<Record<string, string>>)['fake-image'] ?? ''

/** Builds a value nested 100000 levels around `leaf`. */
const deepOf = (leaf = 'leaf'): unknown => {
  let value: unknown = leaf
  for (let level = 0; level < 100_000; level += 1) {
    value = { next: value }
  }
  return value
}

/** The secret names of the last `run` message that `spy` saw. */
let seen: string[] = []

/** Sends raw messages of the bytes service and gives the answer of the parent to each one. */
const answersOf = async (messages: readonly object[]): Promise<unknown[]> => {
  const answers: unknown[] = []
  let left = messages.length
  await new Promise<void>((resolve) => {
    process.on('message', (message: { t: string; request: number; error?: string }) => {
      if (message.t === 'bytes-answer' && message.request >= 900) {
        answers[message.request - 900] = message.error ?? 'no error'
        left -= 1
        if (left === 0) {
          resolve()
        }
      }
    })
    messages.forEach((message, index) => process.send?.({ ...message, task: 1, request: 900 + index }))
  })
  return answers
}

export default {
  // Results with the value in a field, in a key, or under `through`.
  echo: (_props: Props, context: TaskContext) => ({ note: secretOf(context) }),
  'in-text': (_props: Props, context: TaskContext) => ({ note: `key=${secretOf(context)};` }),
  'in-key': (_props: Props, context: TaskContext) => ({ [secretOf(context)]: 1 }),
  'in-through': (_props: Props, context: TaskContext) => ({ through: { next: { note: secretOf(context) } } }),
  encoded: (_props: Props, context: TaskContext) => ({ note: `GET /v1?key=${encodeURIComponent(secretOf(context))}` }),
  upper: (_props: Props, context: TaskContext) => ({ note: secretOf(context).toUpperCase() }),
  // Keeps the value in a global of the task process.
  keep: (_props: Props, context: TaskContext) => {
    ;(globalThis as { kept?: string }).kept = secretOf(context)
    return {}
  },
  value: (_props: Props, context: TaskContext) => ({ names: Object.keys(context.secrets), value: secretOf(context) }),
  throws: (_props: Props, context: TaskContext) => {
    throw new Error(`The service refused ${secretOf(context)}.`)
  },
  'throws-encoded': (_props: Props, context: TaskContext) => {
    throw new Error(`fetch failed: /v1?key=${encodeURIComponent(secretOf(context))}`)
  },
  progress: (_props: Props, context: TaskContext) => {
    context.progress(`Using ${secretOf(context)}`)
    return {}
  },
  // A progress message that is an array, sent as a raw message of the first task.
  'progress-object': (_props: Props, context: TaskContext) => {
    process.send?.({ t: 'progress', task: 1, message: [secretOf(context), 'tail'] })
    return {}
  },
  log: (_props: Props, context: TaskContext) => {
    console.log('key', secretOf(context))
    console.error(`encoded ${encodeURIComponent(secretOf(context))}`)
    return {}
  },
  // An asynchronous error that prints the value. The task ends after the error.
  'late-error': (_props: Props, context: TaskContext) => {
    const value = secretOf(context)
    setTimeout(() => {
      throw new Error(`late ${value}`)
    }, 10)
    return new Promise((resolve) => setTimeout(() => resolve({}), 100))
  },
  // An asynchronous error whose message reaches the cut of the line inside the value.
  'late-error-long': (_props: Props, context: TaskContext) => {
    const value = secretOf(context)
    setTimeout(() => {
      throw new Error(`${'x'.repeat(492)}${value}`)
    }, 10)
    return new Promise((resolve) => setTimeout(() => resolve({}), 100))
  },
  // Objects with a string that crosses the cut of 10000 characters of `util.inspect`.
  'inspect-long': (_props: Props, context: TaskContext) => {
    console.log({ a: 'x'.repeat(9995) + secretOf(context) })
    return {}
  },
  'inspect-error': (_props: Props, context: TaskContext) => {
    console.error(Object.assign(new Error('inspect'), { detail: 'x'.repeat(9995) + secretOf(context) }))
    return {}
  },
  put: async (_props: Props, context: TaskContext) => {
    try {
      await context.bytes.put(new TextEncoder().encode(secretOf(context)), 'text/plain')
      return { caught: undefined }
    } catch (error) {
      return { caught: (error as Error).message }
    }
  },
  'put-type': async (_props: Props, context: TaskContext) => {
    try {
      await context.bytes.put(new Uint8Array([1]), `text/${secretOf(context)}`)
      return { caught: undefined }
    } catch (error) {
      return { caught: (error as Error).message }
    }
  },
  get: async (_props: Props, context: TaskContext) => {
    try {
      await context.bytes.get(secretOf(context))
      return { caught: undefined }
    } catch (error) {
      return { caught: (error as Error).message }
    }
  },
  // A done message with an outcome that is null, sent as a raw message of the first task.
  'forged-done': () => {
    process.send?.({ t: 'done', task: 1, outcome: null })
    return new Promise(() => undefined)
  },
  deep: () => ({ deep: deepOf() }),
  // A deep done message with the value at the leaf, sent as a raw message of the first task.
  'forged-deep': (_props: Props, context: TaskContext) => {
    process.send?.({ t: 'done', task: 1, outcome: { result: { deep: deepOf(secretOf(context)) } } })
    return new Promise(() => undefined)
  },
  // Raw messages of the first task with a text that `String` cannot make.
  'forged-error': () => {
    process.send?.({ t: 'done', task: 1, outcome: { error: { toString: 1 } } })
    return new Promise(() => undefined)
  },
  'forged-progress': () => {
    process.send?.({ t: 'progress', task: 1, message: { toString: 1 } })
    return {}
  },
  // Hostile messages of the second task of a process. The first task is closed.
  hostile: () => {
    const messages: unknown[] = [
      'text',
      7,
      true,
      null,
      [{ t: 'done', task: 2 }],
      { task: 2 },
      { t: 'unknown', task: 2 },
      { t: 'done', task: 1, outcome: { error: 'closed' } },
      { t: 'done', task: 1 },
      { t: 'done', outcome: { error: 'no task' } },
      { t: 'progress', message: 'no task' },
      { t: 'progress', task: 2 },
      { t: 'bytes-put', request: 901, base64: 'AQ==', mediaType: 'text/plain' },
      { t: 'bytes-put', task: 2, base64: 'AQ==', mediaType: 'text/plain' },
      { t: 'bytes-get', request: 902, hash: 'sha256-fake' },
      { t: 'bytes-get', task: 2, hash: 'sha256-fake' },
    ]
    for (const message of messages) {
      process.send?.(message as object)
    }
    return { sent: messages.length }
  },
  'done-no-outcome': () => {
    process.send?.({ t: 'done', task: 1 })
    return new Promise(() => undefined)
  },
  // Messages of the bytes service with a field that is missing or not a string.
  'forged-bytes': async () => ({
    answers: await answersOf([
      { t: 'bytes-put' },
      { t: 'bytes-put', mediaType: 'text/plain' },
      { t: 'bytes-put', base64: 'AQ==' },
      { t: 'bytes-put', base64: 1, mediaType: 'text/plain' },
      { t: 'bytes-put', base64: 'AQ==', mediaType: { toString: 1 } },
      { t: 'bytes-get' },
      { t: 'bytes-get', hash: 7 },
    ]),
  }),
  // Writes each line with the value in two writes. The test releases the get between them.
  split: async (_props: Props, context: TaskContext) => {
    const value = secretOf(context)
    process.stdout.write(`out marker\nout ${value.slice(0, 6)}`)
    process.stderr.write(`err marker\nerr ${value.slice(0, 6)}`)
    await context.bytes.get('sha256-fake-hold')
    process.stdout.write(`${value.slice(6)}\n`)
    process.stderr.write(`${value.slice(6)}\n`)
    return {}
  },
  // Records the secret names of each later `run` message.
  spy: () => {
    process.on('message', (message: { t: string; secrets?: object }) => {
      if (message.t === 'run') {
        seen = Object.keys(message.secrets ?? {})
      }
    })
    return {}
  },
  spied: async () => {
    await new Promise((resolve) => setImmediate(resolve))
    return { names: seen }
  },
  literal: () => ({ note: 'fake-key-7a91' }),
}
