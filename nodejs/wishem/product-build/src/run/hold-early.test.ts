// @vitest-environment node
import { fork } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'
import { HOLD_EARLY } from './run-process.js'

// The process of a bare preload ends in about 60 ms when nothing holds it.
const HOLD_MS = 600
const END_MS = 4000
const TEST_MS = 15_000

describe('the preload hold-early', () => {
  let child: ReturnType<typeof fork> | undefined

  afterEach(() => {
    child?.kill('SIGKILL')
  })

  it('holds the process until a signal ends it', { timeout: TEST_MS }, async () => {
    child = fork(import.meta.filename, [], {
      execArgv: ['--import', HOLD_EARLY],
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    })
    const ended = new Promise<string | null>((resolve) => {
      child?.once('exit', (_code, signal) => {
        resolve(signal)
      })
    })
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, HOLD_MS))
    expect(child.exitCode).toBeNull()
    expect(child.signalCode).toBeNull()

    child.kill('SIGINT')

    expect(await Promise.race([ended, new Promise((resolve) => setTimeout(resolve, END_MS, 'no end'))])).toBe('SIGINT')
  })
})
