import type { TaskContext } from '@thrashplay/wishem-scripts'

type Props = Readonly<Record<string, string>>

const secretOf = ({ secrets }: TaskContext): string => (secrets as Readonly<Record<string, string>>)['fake-image'] ?? ''

/** Builds a value nested 100000 levels. */
const deepOf = (): unknown => {
  let value: unknown = 'leaf'
  for (let level = 0; level < 100_000; level += 1) {
    value = { next: value }
  }
  return value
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
  put: async (_props: Props, context: TaskContext) => {
    try {
      await context.bytes.put(new TextEncoder().encode(secretOf(context)), 'text/plain')
      return { caught: null }
    } catch (error) {
      return { caught: (error as Error).message }
    }
  },
  'put-type': async (_props: Props, context: TaskContext) => {
    try {
      await context.bytes.put(new Uint8Array([1]), `text/${secretOf(context)}`)
      return { caught: null }
    } catch (error) {
      return { caught: (error as Error).message }
    }
  },
  get: async (_props: Props, context: TaskContext) => {
    try {
      await context.bytes.get(secretOf(context))
      return { caught: null }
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
}
