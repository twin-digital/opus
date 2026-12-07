import { task, type TaskContext } from '../src/index.js'

interface Props {
  readonly url: string | undefined
}

// `signal` is the global `AbortSignal`, so it passes to `fetch`.
export const download = task(async (props: Props, { signal }) => {
  const response = await fetch(props.url ?? '', { signal })
  return { url: response.url }
})

export const signalOf = (context: TaskContext): AbortSignal => context.signal

// @ts-expect-error -- the signal is an `AbortSignal`, not only an object with the flag `aborted`
export const flag: TaskContext['signal'] = { aborted: true }
