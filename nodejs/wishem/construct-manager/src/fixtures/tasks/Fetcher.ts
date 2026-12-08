import type { TaskContext } from '@thrashplay/wishem-scripts'

type Props = Readonly<Record<string, string>>

// The mark of a task: a copy of this folder cannot import a value of a package.
const task = <H>(handler: H): H =>
  Object.assign(handler as object, { [Symbol.for('wishem.task')]: { timeLimit: 20 } }) as H

export default {
  // Writes the `ok` flag and the text of the answer.
  get: task(async (props: Props, { fetch }: TaskContext) => {
    const response = await fetch(`${props.url}/get`, { method: 'POST', body: 'ping' })
    return { text: `${String(response.ok)} ${await response.text()}` }
  }),
  // Aborts the request `held` with a signal of its own after the answer of the request `go`.
  'abort-call': task(async (props: Props, { fetch, signal }: TaskContext) => {
    const own = new AbortController()
    const held = fetch(`${props.url}/held`, { signal: own.signal }).then(
      () => 'answered',
      (error: unknown) => (error as Error).name,
    )
    await fetch(`${props.url}/go`)
    own.abort()
    return { text: `${await held}, task aborted: ${String(signal.aborted)}` }
  }),
}
