import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inProcessLauncher } from '@thrashplay/wishem-construct-manager/node'
import { codeInputs } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  connect,
  COUNT_TEN,
  COUNTER_COMPONENT,
  sampleProductModel,
  startFixture,
  wishemPath,
  within,
} from '../test-support.js'
import type { Connection, Fixture } from '../test-support.js'
import type { WishSession } from '../tool-server.js'
import { newWishId } from '../wish-id.js'
import type { PlayTestOptions, PlayTestResult } from './types.js'

const TEST_MS = 30_000
/**
 * The limit of each wait of a test.
 */
const WAIT_MS = 5000
/**
 * The limit of the wait for the files in the tests that end the wait with a write or a close.
 */
const FILES_MS = 20_000

const NOT_WRITTEN = 'The script files of the product are not written yet. Call playTest again.'
const BUSY = 'A play-test runs. Call playTest again after it ends.'
const STEPS = { steps: [{ advance: { ticks: 1 } }], read: [COUNTER_COMPONENT] }

let scripts: string
let launched: string[]
let fixture: Fixture | undefined
let connection: Connection | undefined

beforeEach(async () => {
  scripts = await mkdtemp(join(tmpdir(), 'wishem-play-test-files-'))
  await cp(wishemPath('sample-product/scripts'), scripts, { recursive: true })
  launched = []
})

afterEach(async () => {
  try {
    await connection?.close().catch(() => undefined)
    await fixture?.stop()
  } finally {
    connection = undefined
    fixture = undefined
    await rm(scripts, { recursive: true, force: true })
  }
})

const open = async (options: Partial<PlayTestOptions> = {}) => {
  const inner = inProcessLauncher({ productScripts: scripts })
  fixture = await startFixture({
    product: await sampleProductModel(),
    folders: { product: { scripts } },
    playTest: {
      launch: (start, hooks) => {
        launched.push(start.id)
        return inner(start, hooks)
      },
      filesLimitMs: FILES_MS,
      ...options,
    },
  })
  const session: WishSession = fixture.server.openSession(newWishId())
  connection = await connect(session)
  return { session, hub: fixture.hub, client: connection.client }
}

type Client = Connection['client']

const call = async (client: Client, args: Record<string, unknown> = STEPS) => {
  const result = await client.callTool({ name: 'playTest', arguments: args })
  return { isError: result.isError === true, text: (result.content as { text: string }[])[0]?.text ?? '' }
}

/**
 * Starts a call, and waits until a second call finds that it runs.
 */
const startCall = async (client: Client) => {
  const state = { settled: false }
  const result = call(client).finally(() => {
    state.settled = true
  })
  result.catch(() => undefined)
  expect(await within(call(client, { steps: [], read: [] }), WAIT_MS)).toEqual({ isError: true, text: BUSY })
  return { state, result }
}

/**
 * Puts a new `Count.ts` in the code part of the product, as `writeScript` does. The file stays as it is.
 */
const changeCode = async (hub: Fixture['hub']) => {
  const port = hub.attach({ id: 'writer', kind: 'input' })
  const sent = await port.submit(codeInputs('product-code').setFiles({ 'scripts/Count.ts': COUNT_TEN }))
  expect(sent.ok).toBe(true)
  port.close()
}

const countOf = (text: string) => {
  const step = (JSON.parse(text) as PlayTestResult).steps.at(0)
  return step?.kind === 'advance' ? step.values[0]?.fields[0]?.value : undefined
}

describe('playTest and the script files of the product', { timeout: TEST_MS }, () => {
  it('waits for the file of a new script text and then runs it', async () => {
    const { hub, client } = await open()
    await changeCode(hub)
    const { state, result } = await startCall(client)

    expect(launched).toEqual([])
    expect(state.settled).toBe(false)
    await writeFile(join(scripts, 'Count.ts'), COUNT_TEN)
    const ended = await within(result, WAIT_MS)
    expect(countOf(ended.text)).toBe(10)
    expect(launched).toEqual(['play-test-1'])
  })

  it('waits while the folder has a script file that the code part does not have', async () => {
    const { client } = await open()
    await writeFile(join(scripts, 'Extra.ts'), 'export const extra = 1\n')
    const { state, result } = await startCall(client)

    expect(launched).toEqual([])
    expect(state.settled).toBe(false)
    await rm(join(scripts, 'Extra.ts'))
    expect(countOf((await within(result, WAIT_MS)).text)).toBe(1)
  })

  it('gives an error and starts no construct when the file is not written in the limit', async () => {
    const { hub, client } = await open({ filesLimitMs: 300 })
    await changeCode(hub)
    const before = performance.now()

    expect(await within(call(client), WAIT_MS)).toEqual({ isError: true, text: NOT_WRITTEN })
    expect(performance.now() - before).toBeGreaterThanOrEqual(300)
    expect(launched).toEqual([])
  })

  it('ends the wait and starts no construct when the session closes', async () => {
    const { session, hub, client } = await open()
    await changeCode(hub)
    const { result } = await startCall(client)
    await session.close()

    expect(await within(result, WAIT_MS)).toEqual({ isError: true, text: 'The wish session is closed.' })
    expect(launched).toEqual([])
  })
})
