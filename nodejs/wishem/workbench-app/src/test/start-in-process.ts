import { optionsFromArgs, startWorkbench, type Workbench, type WorkbenchOptions } from '../../scripts/start.js'

const START_MS = 20_000
const CLOSE_MS = 20_000

export interface InProcessRun {
  /**
   * Each line of `log`, each one with '\n', as one text.
   */
  output: () => string
  /**
   * The workbench, or the error of `startWorkbench`; rejects with an error that names the start after START_MS (20 s).
   */
  started: Promise<Workbench>
  /**
   * Closes the workbench when it started. Resolves also after a refused start. Can be called more than once; rejects with an error that names the stop after CLOSE_MS (20 s).
   */
  close: () => Promise<void>
}

/**
 * A promise that rejects when the wait is longer than `ms`.
 */
const within = <T>(what: string, promise: Promise<T>, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`no ${what} in ${String(ms)} ms`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/**
 * Starts the workbench in the test process with the command-line arguments of the start script.
 */
export const runInProcess = (args: readonly string[], extra: Partial<WorkbenchOptions> = {}): InProcessRun => {
  let text = ''
  const log = (line: string) => {
    text += `${line}\n`
  }
  const started = within('start', (async () => startWorkbench({ ...optionsFromArgs(args), log, ...extra }))(), START_MS)
  // A run that nobody awaits gives no unhandled rejection.
  started.catch(() => undefined)
  let closing: Promise<void> | undefined
  const close = () => {
    closing ??= within(
      'stop',
      started.then(
        (workbench) => workbench.close(),
        () => undefined,
      ),
      CLOSE_MS,
    )
    return closing
  }
  return { output: () => text, started, close }
}
