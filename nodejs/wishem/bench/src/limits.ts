/**
 * Gives the result of `work`, or rejects when `work` does not end in `ms` milliseconds. It does not stop `work`.
 */
export const within = <T>(what: string, ms: number, work: Promise<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${what} did not end in ${String(ms)} ms.`))
    }, ms)
    work
      .finally(() => {
        clearTimeout(timer)
      })
      .then(resolve, reject)
  })

/**
 * Adds a cleanup step. A step that comes after the cleanup runs at once.
 */
export type Defer = (what: string, step: () => unknown) => void

interface Step {
  readonly what: string
  readonly run: () => unknown
}

/**
 * Runs `work`, and then each step that it deferred, the last one first. Each step has `limitMs` milliseconds. A step
 * that fails or does not end stops no other step. Throws the error of `work`, or else of the first step that failed.
 *
 * ```ts
 * await withCleanup(10_000, async (defer) => {
 *   const server = await start()
 *   defer('the close of the server', () => server.close())
 * })
 * ```
 */
export const withCleanup = async <T>(limitMs: number, work: (defer: Defer) => Promise<T>): Promise<T> => {
  const steps: Step[] = []
  const failures: unknown[] = []
  let closed = false
  const runStep = async ({ what, run }: Step) => {
    try {
      await within(what, limitMs, Promise.resolve(run()))
    } catch (error) {
      failures.push(error)
      console.error(`bench: ${what} failed.`, error)
    }
  }
  const cleanUp = async () => {
    // A step can be added while another step runs.
    for (let step = steps.pop(); step !== undefined; step = steps.pop()) {
      await runStep(step)
    }
    closed = true
  }
  let value: T
  try {
    value = await work((what, run) => {
      if (closed) {
        void runStep({ what, run })
      } else {
        steps.push({ what, run })
      }
    })
  } catch (error) {
    await cleanUp()
    throw error
  }
  await cleanUp()
  if (failures.length > 0) {
    throw failures[0]
  }
  return value
}
