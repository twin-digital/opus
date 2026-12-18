import { readdirSync, readFileSync, readlinkSync } from 'node:fs'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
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
   * Closes the workbench when it starts, also when the start took longer than START_MS. Resolves also after a refused start. Can be called more than once; rejects with an error that names the stop after CLOSE_MS (20 s).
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
  const starting = (async () => startWorkbench({ ...optionsFromArgs(args), log, ...extra }))()
  starting.catch(() => undefined)
  const started = within('start', starting, START_MS)
  // A run that nobody awaits gives no unhandled rejection.
  started.catch(() => undefined)
  let closing: Promise<void> | undefined
  const close = () => {
    closing ??= within(
      'stop',
      starting.then(
        (workbench) => workbench.close(),
        () => undefined,
      ),
      CLOSE_MS,
    )
    return closing
  }
  return { output: () => text, started, close }
}

/**
 * Opens a link at the address with one input subsystem and one output subsystem.
 */
export const openTestLink = async (address: string) => {
  const socket = new WebSocket(address)
  const channel = await webSocketChannel(socket)
  const link = await openLink(channel, [
    { id: 'tester', kind: 'input' },
    { id: 'reader', kind: 'output' },
  ])
  return { link, socket, tester: link.ports.tester, reader: link.ports.reader }
}

/**
 * The process IDs whose command line or working folder is under the folder.
 */
export const processesUnder = (folder: string): number[] =>
  readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name))
    .filter((name) => {
      try {
        const cwd = readlinkSync(`/proc/${name}/cwd`)
        return cwd.startsWith(folder) || readFileSync(`/proc/${name}/cmdline`, 'utf8').includes(folder)
      } catch {
        return false
      }
    })
    .map(Number)
