import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inProcessLauncher } from '@thrashplay/wishem-construct-manager/node'
import { codeInputs } from '@thrashplay/wishem-core'
import type { CodePart } from '@thrashplay/wishem-core'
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

const TEST_MS = 60_000
/**
 * The limit of each wait of a test.
 */
const WAIT_MS = 5000
const HOOK_MS = 15_000
/**
 * The limit of the wait for the files in the tests where the files agree at the first check, or never.
 */
const SHORT_FILES_MS = 300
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
    if (connection !== undefined) {
      await within(connection.close(), WAIT_MS).catch(() => undefined)
    }
    if (fixture !== undefined) {
      await within(fixture.stop(), WAIT_MS)
    }
  } finally {
    connection = undefined
    fixture = undefined
    await rm(scripts, { recursive: true, force: true })
  }
}, HOOK_MS)

const open = async (
  options: Partial<PlayTestOptions> = {},
  server: Pick<NonNullable<Parameters<typeof startFixture>[0]>, 'folders' | 'codeParts'> = {},
) => {
  const inner = inProcessLauncher({ productScripts: scripts })
  const starting = startFixture({
    product: await sampleProductModel(),
    folders: { product: { scripts } },
    ...server,
    playTest: {
      launch: (start, hooks) => {
        launched.push(start.id)
        return inner(start, hooks)
      },
      filesLimitMs: FILES_MS,
      ...options,
    },
  })
  fixture = await within(starting, WAIT_MS)
  const session: WishSession = fixture.server.openSession(newWishId())
  connection = await within(connect(session), WAIT_MS)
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
 * Puts a file in the code part of the product, as `writeScript` does. The scripts folder does not change.
 */
const changeCode = async (hub: Fixture['hub'], path = 'scripts/Count.ts') => {
  const port = hub.attach({ id: 'writer', kind: 'input' })
  const sent = await within(port.submit(codeInputs('product-code').setFiles({ [path]: COUNT_TEN })), WAIT_MS)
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

  it('does not compare the view files of the code part with the scripts folder', async () => {
    const views = wishemPath('sample-product/views/react')
    const folders = { product: { scripts, views } }
    const { hub, client } = await open({ filesLimitMs: SHORT_FILES_MS }, { folders })

    expect(Object.keys(hub.read()['product-code'] as CodePart)).toContain('views/Count.tsx')
    expect(countOf((await within(call(client), WAIT_MS)).text)).toBe(1)
  })

  it('does not compare an entry of tests/ with the scripts folder', async () => {
    const { hub, client } = await open({ filesLimitMs: SHORT_FILES_MS })
    await changeCode(hub, 'tests/count-adds-one.playtest.json')

    expect(Object.keys(hub.read()['product-code'] as CodePart)).toContain('tests/count-adds-one.playtest.json')
    expect(countOf((await within(call(client), WAIT_MS)).text)).toBe(1)
    expect(launched).toEqual(['play-test-1'])
  })

  it('does not wait with no product scripts folder', async () => {
    const { hub, client } = await open({ filesLimitMs: SHORT_FILES_MS }, { folders: {} })
    await changeCode(hub)

    expect(countOf((await within(call(client), WAIT_MS)).text)).toBe(1)
    expect(launched).toEqual(['play-test-1'])
  })

  it('does not wait with no code part of the product', async () => {
    const codeParts = { workbench: 'code', product: 'no-code' }
    const { hub, client } = await open({ filesLimitMs: SHORT_FILES_MS }, { codeParts })

    expect(hub.read()['no-code']).toBeUndefined()
    expect(countOf((await within(call(client), WAIT_MS)).text)).toBe(1)
    expect(launched).toEqual(['play-test-1'])
  })

  it('reads a scripts folder that does not exist as an empty folder', async () => {
    const absent = join(scripts, 'absent')
    // The code part starts from an empty folder, which the test then removes.
    await mkdir(absent)
    const folders = { product: { scripts: absent } }
    const { client } = await open({ filesLimitMs: SHORT_FILES_MS }, { folders })
    await rm(absent, { recursive: true })

    expect(countOf((await within(call(client), WAIT_MS)).text)).toBe(1)
    expect(launched).toEqual(['play-test-1'])
  })

  it('does not count a folder with a code file name, and the launch refuses it', async () => {
    const { client } = await open({ filesLimitMs: SHORT_FILES_MS })
    await mkdir(join(scripts, 'Folder.ts'))
    const ended = await within(call(client), WAIT_MS)

    expect(launched).toEqual(['play-test-1'])
    expect(ended.isError).toBe(true)
    expect(ended.text).toContain('Folder.ts')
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

  it.each([
    ['the new text of a script', 'scripts/Count.ts'],
    ['a new script', 'scripts/Helper.ts'],
  ])('gives an error and starts no construct when %s is not written in the limit', async (_name, path) => {
    const { hub, client } = await open({ filesLimitMs: SHORT_FILES_MS })
    await changeCode(hub, path)
    const before = performance.now()

    expect(await within(call(client), WAIT_MS)).toEqual({ isError: true, text: NOT_WRITTEN })
    expect(performance.now() - before).toBeGreaterThanOrEqual(SHORT_FILES_MS)
    expect(launched).toEqual([])
  })

  it('ends the wait and starts no construct when the session closes', async () => {
    const { session, hub, client } = await open()
    await changeCode(hub)
    const { result } = await startCall(client)
    await within(session.close(), WAIT_MS)

    expect(await within(result, WAIT_MS)).toEqual({ isError: true, text: 'The wish session is closed.' })
    expect(launched).toEqual([])
  })
})
