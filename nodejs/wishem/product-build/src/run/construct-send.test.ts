// @vitest-environment node
// Two builds in beforeAll (about 0.3 s each); the limits add up to 70 s.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { COUNT_FIELD, makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import { cleanupRuns, connectWithInput, groupAlive, linkOf, runProduct, until } from './run-process.js'
import type { RunningProduct } from './run-process.js'

const BUILD_MS = 30_000
const RUN_MS = 20_000
// Each wait takes less than 2 seconds. The limit is at least 3 times that.
const WAIT_MS = 8_000
const COUNTER = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const GENERATED = 42

let plain: RunBuild
let faulting: RunBuild
const started: RunningProduct[] = []

beforeAll(async () => {
  plain = await makeRunBuild({
    scripts: { Count: `export default { generate: () => ({ count: ${String(GENERATED)} }) }\n` },
  })
  faulting = await makeRunBuild({
    scripts: {
      Count: "export default { start: () => { throw new Error('boom') }, generate: () => ({ count: 1 }) }\n",
    },
  })
}, BUILD_MS)

afterAll(async () => {
  await Promise.all([plain.dispose(), faulting.dispose()])
})

afterEach(async () => {
  // run.mjs ends its construct process before it exits.
  const ended = started.splice(0)
  for (const product of ended) {
    product.signalGroup('SIGTERM')
    await product.exit
  }
  await cleanupRuns()
  expect(ended.filter(groupAlive)).toEqual([])
})

const run = async (build: RunBuild) => {
  const product = runProduct(build.folder, ['--port', '0', '--paused'])
  started.push(product)
  await until(
    () => linkOf(product.output()) !== undefined,
    () => product.output(),
    WAIT_MS,
  )
  return connectWithInput(linkOf(product.output()) ?? '')
}

const countOf = (store: unknown): unknown => {
  const match = new RegExp(`"${COUNT_FIELD}":(-?\\d+)`).exec(JSON.stringify(store))?.[1]
  return match === undefined ? undefined : Number(match)
}

describe('update/send in the construct process of a real build', () => {
  it('runs the handler of a custom name and writes the part store', { timeout: RUN_MS }, async () => {
    const link = await run(plain)
    expect(countOf(link.ports.viewer.read().store)).toBe(0)
    const applied: unknown[] = []
    link.ports.viewer.subscribe((event) => {
      if (event.type === 'applied') {
        applied.push(event.input)
      }
    })

    const result = await link.ports.input.submit({
      type: 'update/send',
      payload: { component: COUNTER, name: 'generate' },
    })

    expect(result.ok).toBe(true)
    await until(
      () => countOf(link.ports.viewer.read().store) === GENERATED,
      () => JSON.stringify(link.ports.viewer.read().store),
      WAIT_MS,
    )
    expect(applied.filter((input) => (input as { type: string }).type === 'update/send')).toMatchObject([
      { source: 'input', payload: { component: COUNTER, name: 'generate' } },
    ])
  })

  it('refuses update/send while a fault of the start is held', { timeout: RUN_MS }, async () => {
    const link = await run(faulting)

    const result = await link.ports.input.submit({
      type: 'update/send',
      payload: { component: COUNTER, name: 'generate' },
    })

    expect(result).toEqual({
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'A fault of the script Count holds the construct.' }],
    })
    expect(countOf(link.ports.viewer.read().store)).toBe(0)
  })
})
