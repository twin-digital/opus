// @vitest-environment node
// Three builds in beforeAll (measured: about 0.2 s each). The limits add up to 15 + 5 * 20 = 115 seconds.
// Each test waits for at most 3 times 4 seconds, and each wait ends in less than 1 second.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { COUNT_FIELD, makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import {
  cleanupRuns,
  connectWithInput,
  freePort,
  linkOf,
  pidAlive,
  REJECT_AT_LISTENING,
  runProduct,
  WAIT_MS,
} from './run-process.js'
import type { RunningProduct } from './run-process.js'
import { COUNTER, linkedConstruct, onTrigger, TRIGGER } from './stop-support.js'

const BUILD_MS = 15_000
const TEST_MS = 20_000

const LINE = /wishem: the script (.+?) has an asynchronous error: (.*)/

let floating: RunBuild
let socket: RunBuild
let top: RunBuild
let plain: RunBuild

beforeAll(async () => {
  floating = await makeRunBuild({ scripts: { Count: onTrigger("(async () => { throw new Error('float boom') })()") } })
  socket = await makeRunBuild({
    scripts: {
      Count: `import { connect } from 'node:net'\n${onTrigger("connect(1, '127.0.0.1')")}`,
    },
  })
  top = await makeRunBuild({
    scripts: { Count: `setTimeout(() => { throw new Error('top boom') }, 0)\n${onTrigger('')}` },
  })
  plain = await makeRunBuild()
}, BUILD_MS)

afterAll(async () => {
  await Promise.all([floating.dispose(), socket.dispose(), top.dispose(), plain.dispose()])
})

afterEach(cleanupRuns)

/** Resolves with the match of `pattern` in the output, raced with the exit of `run.mjs`. Rejects after `WAIT_MS`. */
const outputMatching = (started: RunningProduct, pattern: RegExp): Promise<RegExpExecArray> =>
  new Promise((resolve, reject) => {
    const { child } = started
    const check = () => {
      const found = pattern.exec(started.output())
      if (found !== null) {
        done()
        resolve(found)
      }
    }
    const onClose = (code: number | null) => {
      done()
      reject(new Error(`run.mjs ended with ${String(code)} before the line:\n${started.output()}`))
    }
    const timer = setTimeout(() => {
      done()
      reject(new Error(`no line ${String(pattern)} in ${String(WAIT_MS)} ms:\n${started.output()}`))
    }, WAIT_MS)
    const done = () => {
      clearTimeout(timer)
      child.stdout?.off('data', check)
      child.stderr?.off('data', check)
      child.off('close', onClose)
    }
    child.stdout?.on('data', check)
    child.stderr?.on('data', check)
    child.once('close', onClose)
    check()
  })

/** Opens one link and gives a function that sets the count of the sample component through it. */
const countSetter = async (started: RunningProduct) => {
  const link = await connectWithInput(linkOf(started.output()) ?? '')
  return (value: number) =>
    link.ports.input.submit({ type: 'store/set-field', payload: { component: COUNTER, field: COUNT_FIELD, value } })
}

const lines = (started: RunningProduct) =>
  started
    .output()
    .split('\n')
    .filter((line) => LINE.test(line))

describe('run.mjs of a real build: an asynchronous error of a script', () => {
  it('prints one line for a floating async function, and the product runs', { timeout: TEST_MS }, async () => {
    const started = runProduct(floating.folder, ['--port', String(await freePort())])
    const pid = await linkedConstruct(started)
    const setCount = await countSetter(started)
    expect((await setCount(TRIGGER)).ok).toBe(true)
    const found = await outputMatching(started, LINE)
    expect(found[1]).toBe('Count')
    expect(found[2]).toContain('float boom')
    // The hub of the construct that runs on takes the next input.
    expect((await setCount(5)).ok).toBe(true)
    expect(pidAlive(pid)).toBe(true)
    expect(lines(started)).toHaveLength(1)
  })

  it('prints one line for a socket with no listener of the event error', { timeout: TEST_MS }, async () => {
    const started = runProduct(socket.folder, ['--port', String(await freePort())])
    const pid = await linkedConstruct(started)
    const setCount = await countSetter(started)
    expect((await setCount(TRIGGER)).ok).toBe(true)
    expect((await outputMatching(started, LINE))[1]).toBe('Count')
    expect((await setCount(5)).ok).toBe(true)
    expect(pidAlive(pid)).toBe(true)
  })

  it('prints one line for an error of the top-level code, and the product runs', { timeout: TEST_MS }, async () => {
    const started = runProduct(top.folder, ['--port', String(await freePort())])
    const found = await outputMatching(started, LINE)
    expect(found[1]).toBe('of the product')
    expect(found[2]).toContain('top boom')
    const pid = await linkedConstruct(started)
    expect(pidAlive(pid)).toBe(true)
  })

  it('ends with exit code 1 and the text for an error of our own code', { timeout: TEST_MS }, async () => {
    const started = runProduct(plain.folder, ['--port', String(await freePort())], { preload: REJECT_AT_LISTENING })

    expect(await started.exit).toBe(1)
    expect(started.output()).toContain('own boom')
    expect(lines(started)).toEqual([])
  })
})
