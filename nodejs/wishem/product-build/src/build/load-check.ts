import { fork } from 'node:child_process'
import { join } from 'node:path'
import { startReaper } from '@thrashplay/wishem-construct-manager/reaper'
import { constructProcessOptions } from '../run/construct-options.js'

export type LoadCheck =
  | { ok: true }
  | { ok: false; reason: 'failed'; text: string; stack: string }
  | { ok: false; reason: 'limit'; limitMs: number }
  | { ok: false; reason: 'exit'; code: number | null; signal: NodeJS.Signals | null }

export interface CheckLoadOptions {
  /**
   * The build folder.
   */
  folder: string
  /**
   * The time that the check can take. Default: 20 seconds.
   */
  limitMs?: number
  /**
   * The absolute path of a test preload for the check process.
   */
  preload?: string
}

const LIMIT_MS = 20_000

const answerOf = (message: unknown): LoadCheck | undefined => {
  const { type, text, stack } = (message ?? {}) as { type?: unknown; text?: unknown; stack?: unknown }
  if (type === 'loaded') {
    return { ok: true }
  }
  return type === 'load-failed' && typeof text === 'string' && typeof stack === 'string' ?
      { ok: false, reason: 'failed', text, stack }
    : undefined
}

/**
 * Starts `<folder>/construct.mjs --check` with the flags and the environment of the construct process of `run.mjs`,
 * and a reaper. Reads and drops all output of the process. Never rejects. Gives `loaded`, `failed`, `limit` (after
 * `SIGKILL`), or `exit` (the process ended with no answer), and waits for the end of the process.
 */
export const checkLoad = (options: CheckLoadOptions): Promise<LoadCheck> =>
  new Promise((resolve) => {
    const { folder, limitMs = LIMIT_MS, preload } = options
    const flags = constructProcessOptions(folder, preload === undefined ? {} : { preload })
    const child = fork(join(folder, 'construct.mjs'), ['--check'], {
      cwd: folder,
      execArgv: flags.execArgv,
      env: flags.env,
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    })
    startReaper(child.pid)
    child.stdout?.resume()
    child.stderr?.resume()

    let answer: LoadCheck | undefined
    let timedOut = false
    let settled = false
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, limitMs)
    const settle = (check: LoadCheck) => {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        resolve(check)
      }
    }

    child.on('message', (message) => {
      answer ??= answerOf(message)
    })
    child.on('error', () => {
      settle({ ok: false, reason: 'exit', code: null, signal: null })
    })
    child.once('close', (code, signal) => {
      if (timedOut) {
        settle({ ok: false, reason: 'limit', limitMs })
      } else {
        settle(answer ?? { ok: false, reason: 'exit', code, signal })
      }
    })
  })

/**
 * The line of a check that gave no answer.
 */
export const loadCheckLine = (check: Extract<LoadCheck, { reason: 'limit' | 'exit' }>): string =>
  check.reason === 'limit' ?
    `wishem: the load check of construct.mjs did not end in ${String(check.limitMs / 1000)} seconds`
  : `wishem: the load check of construct.mjs ended with ${
      check.signal === null ? `exit code ${String(check.code)}` : `the signal ${check.signal}`
    }`
