// @vitest-environment node
// Twelve builds in beforeAll (measured: 0.2 s each here, more than 1.2 s each in CI). The limits add up to 60 + 12 * 20 = 300 seconds.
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

const BUILD_MS = 60_000
const TEST_MS = 20_000

const LINE = /wishem: the script (.+?) has an asynchronous error: (.*)/

let floating: RunBuild
let socket: RunBuild
let top: RunBuild
let plain: RunBuild
let hostile: RunBuild
let getter: RunBuild
let twoTops: RunBuild
let topAndHandler: RunBuild
let messageLeak: RunBuild
let getterAndHandler: RunBuild
let loadOrder: RunBuild
let helper: RunBuild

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
  hostile = await makeRunBuild({
    scripts: {
      Count: onTrigger(
        "const error = new Error('a'); Object.defineProperty(error, 'message', { value: Symbol('m') }); void Promise.reject(error)",
      ),
    },
  })
  getter = await makeRunBuild({
    scripts: {
      Count:
        "export default { get changed() { void Promise.reject(new Error('getter boom')); return () => undefined } }\n",
    },
  })
  twoTops = await makeRunBuild({
    scripts: {
      Count: `setTimeout(() => { throw new Error('count top') }, 0)\n${onTrigger('')}`,
      Color: "setTimeout(() => { throw new Error('color top') }, 0)\nexport default {}\n",
    },
  })
  topAndHandler = await makeRunBuild({
    scripts: {
      Count: `void Promise.reject(new Error('top boom'))\n${onTrigger("(async () => { throw new Error('float boom') })()")}`,
    },
  })
  messageLeak = await makeRunBuild({
    scripts: {
      Count: onTrigger(
        "const error = new Error('a'); Object.defineProperty(error, 'message', { value: { toString() { void Promise.reject(new Error('leak boom')); return 'object text' } } }); throw error",
      ),
    },
  })
  getterAndHandler = await makeRunBuild({
    scripts: {
      Count: `export default { get changed() { void Promise.reject(new Error('getter boom')); return ({ count }) => { if (count === ${String(TRIGGER)}) { (async () => { throw new Error('float boom') })() } } } }\n`,
    },
  })
  loadOrder = await makeRunBuild({
    scripts: {
      Color:
        "await new Promise((resolve) => setTimeout(resolve, 300))\nconsole.log('order Color')\nexport default {}\n",
      Count: `console.log('order Count')\n${onTrigger('')}`,
    },
  })
  helper = await makeRunBuild({
    helper: "setTimeout(() => { throw new Error('helper boom') }, 0)\nexport const x = 1\n",
    scripts: {
      Color: "import './helper.ts'\nexport default {}\n",
      Count: `import './helper.ts'\n${onTrigger('')}`,
    },
  })
}, BUILD_MS)

afterAll(async () => {
  await Promise.all([
    floating.dispose(),
    socket.dispose(),
    top.dispose(),
    plain.dispose(),
    hostile.dispose(),
    getter.dispose(),
    twoTops.dispose(),
    topAndHandler.dispose(),
    messageLeak.dispose(),
    getterAndHandler.dispose(),
    loadOrder.dispose(),
    helper.dispose(),
  ])
})

afterEach(cleanupRuns)

/**
 * Resolves with the match of `pattern` in the output, raced with the exit of `run.mjs`. Rejects after `WAIT_MS`.
 */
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

/**
 * Opens one link and gives a function that sets the count of the sample component through it.
 */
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
    expect(found[1]).toBe('Count')
    expect(found[2]).toContain('top boom')
    const pid = await linkedConstruct(started)
    expect(pidAlive(pid)).toBe(true)
  })

  it('prints one line for a message that is a Symbol, and the product runs', { timeout: TEST_MS }, async () => {
    const started = runProduct(hostile.folder, ['--port', String(await freePort())])
    const pid = await linkedConstruct(started)
    const setCount = await countSetter(started)
    expect((await setCount(TRIGGER)).ok).toBe(true)
    expect((await outputMatching(started, LINE))[2]).toContain('Symbol(m)')
    expect((await setCount(5)).ok).toBe(true)
    expect(pidAlive(pid)).toBe(true)
  })

  it(
    'prints one line for an error that a getter of the default export starts in the check',
    { timeout: TEST_MS },
    async () => {
      const started = runProduct(getter.folder, ['--port', String(await freePort())])
      const found = await outputMatching(started, LINE)
      expect(found[1]).toBe('Count')
      expect(found[2]).toContain('getter boom')
      const pid = await linkedConstruct(started)
      expect(pidAlive(pid)).toBe(true)
    },
  )

  it(
    'prints one line for each script whose top-level code has an error, with its name',
    { timeout: TEST_MS },
    async () => {
      const started = runProduct(twoTops.folder, ['--port', String(await freePort())])
      const pid = await linkedConstruct(started)
      const setCount = await countSetter(started)
      expect((await setCount(5)).ok).toBe(true)
      expect(pidAlive(pid)).toBe(true)
      // The process has ended after the stop, so no later line is possible.
      started.child.kill('SIGTERM')
      await started.exit
      const found = lines(started).map((line) => LINE.exec(line))
      expect(found.map((match) => match?.[1])).toEqual(['Color', 'Count'])
      expect(found.find((match) => match?.[1] === 'Count')?.[2]).toContain('count top')
      expect(found.find((match) => match?.[1] === 'Color')?.[2]).toContain('color top')
    },
  )

  it(
    'prints one line for an error of the top-level code and an error of a handler of one script',
    { timeout: TEST_MS },
    async () => {
      const started = runProduct(topAndHandler.folder, ['--port', String(await freePort())])
      const pid = await linkedConstruct(started)
      const setCount = await countSetter(started)
      expect((await setCount(TRIGGER)).ok).toBe(true)
      expect((await setCount(5)).ok).toBe(true)
      expect(pidAlive(pid)).toBe(true)
      // The process has ended after the stop, so no later line is possible.
      started.child.kill('SIGTERM')
      await started.exit
      expect(lines(started)).toHaveLength(1)
      expect(LINE.exec(lines(started)[0] ?? '')?.[2]).toContain('top boom')
    },
  )

  it('records a fault with a string for an error whose message is an object', { timeout: TEST_MS }, async () => {
    const started = runProduct(messageLeak.folder, ['--port', String(await freePort())])
    const pid = await linkedConstruct(started)
    const setCount = await countSetter(started)
    expect((await setCount(TRIGGER)).ok).toBe(true)
    await outputMatching(started, /wishem: the script Count failed at the event changed: object text/)
    expect((await outputMatching(started, LINE))[2]).toContain('leak boom')
    expect((await setCount(5)).ok).toBe(true)
    expect(pidAlive(pid)).toBe(true)
  })

  it('prints one line for a getter of the check and a handler of one script', { timeout: TEST_MS }, async () => {
    const started = runProduct(getterAndHandler.folder, ['--port', String(await freePort())])
    const pid = await linkedConstruct(started)
    const setCount = await countSetter(started)
    expect((await setCount(TRIGGER)).ok).toBe(true)
    expect((await setCount(5)).ok).toBe(true)
    expect(pidAlive(pid)).toBe(true)
    // The process has ended after the stop, so no later line is possible.
    started.child.kill('SIGTERM')
    await started.exit
    expect(lines(started)).toHaveLength(1)
  })

  it('imports the scripts one after the other, in the order of the names', { timeout: TEST_MS }, async () => {
    const started = runProduct(loadOrder.folder, ['--port', String(await freePort())])
    await linkedConstruct(started)
    const output = started.output()
    expect(output).toContain('order Color')
    expect(output).toContain('order Count')
    expect(output.indexOf('order Color')).toBeLessThan(output.indexOf('order Count'))
  })

  it(
    'prints one line with the name of the script that loads a shared helper file first',
    { timeout: TEST_MS },
    async () => {
      const started = runProduct(helper.folder, ['--port', String(await freePort())])
      const pid = await linkedConstruct(started)
      expect(pidAlive(pid)).toBe(true)
      // The process has ended after the stop, so no later line is possible.
      started.child.kill('SIGTERM')
      await started.exit
      expect(lines(started).map((line) => LINE.exec(line)?.[1])).toEqual(['Color'])
      expect(LINE.exec(lines(started)[0] ?? '')?.[2]).toContain('helper boom')
    },
  )

  it('ends with exit code 1 and the text for an error of our own code', { timeout: TEST_MS }, async () => {
    const started = runProduct(plain.folder, ['--port', String(await freePort())], { preload: REJECT_AT_LISTENING })

    expect(await started.exit).toBe(1)
    expect(started.output()).toContain('own boom')
    expect(lines(started)).toEqual([])
  })
})
