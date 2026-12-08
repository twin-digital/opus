import { task, type TaskContext, type TaskResponse } from '../src/index.js'

interface Props {
  readonly url: string | undefined
}

// `signal` is the global `AbortSignal`, and `fetch` accepts it.
export const download = task(async (props: Props, { fetch, signal }) => {
  const response = await fetch(props.url ?? '', { signal })
  return { url: response.url }
})

export const signalOf = (context: TaskContext): AbortSignal => context.signal

// @ts-expect-error -- the signal is an `AbortSignal`, not only an object with the flag `aborted`
export const flag: TaskContext['signal'] = { aborted: true }

// `TaskResponse` is the global `Response`.
export const responseOf = (context: TaskContext): Promise<Response> => context.fetch(new URL('http://localhost'))

// @ts-expect-error -- an object with only the members of the fallback type is not a `Response`
export const partial: TaskResponse = { ok: true, status: 200, statusText: 'OK', url: '' }
