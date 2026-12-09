import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { childProcessLauncher } from '@thrashplay/wishem-construct-manager/node'
import type { LaunchedConstruct, ProductConstructLauncher } from '@thrashplay/wishem-construct-manager/node'
import { createByteIndex } from '@thrashplay/wishem-core'
import { afterEach, describe, expect, it } from 'vitest'
import { connect, modelOf, startFixture, wishemPath, within } from '../test-support.js'
import type { Connection, Fixture } from '../test-support.js'
import { newWishId } from '../wish-id.js'

/**
 * Measured (plain run): the fight 0.3 s, the two random() runs 0.6 s. Each limit is at least 3 times the measured time. Each wait has its own limit, below the test timeout.
 */
const TEST_MS = 120_000
const START_MS = 15_000
const CALL_MS = 40_000
const WAIT_MS = 10_000
const HOOK_MS = 30_000
const CLOSE_MS = 5000

const HERO_BODY = 'c_bb2f95ae-c8c9-4a9d-89d2-5dd6cca0ce77'
const HERO_SWORD = 'c_e3d31698-b8ea-4c95-89fc-c4f5e320bfc6'
const CREATURE_BODY = 'c_8f0f2a51-3b7e-4b6a-9a1d-6f0c2d7e5b18'
const X_FIELD = 'fld_cd8d12b4-40f4-4608-a4b0-bf554146819e'
const DEFEATED_FIELD = 'fld_ad0db88a-aba3-446c-b100-193f4cd7aaf0'
const MOOD_FIELD = 'fld_4d24387b-1a01-4f83-83c2-07e930327be8'

const roots: string[] = []
const pids: number[] = []
const constructs: LaunchedConstruct[] = []
let fixture: Fixture | undefined
let connection: Connection | undefined

const processesOf = (text: string): number[] => {
  try {
    return execFileSync('pgrep', ['-f', text], { encoding: 'utf8' }).split('\n').filter(Boolean).map(Number)
  } catch {
    return []
  }
}

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

afterEach(async () => {
  try {
    if (connection !== undefined) {
      await within(connection.close(), CLOSE_MS).catch(() => undefined)
    }
    if (fixture !== undefined) {
      await within(fixture.stop(), CLOSE_MS)
    }
    await within(Promise.all(constructs.splice(0).map((construct) => construct.close())), CLOSE_MS)
    expect(pids.filter((pid) => pid !== process.pid && isAlive(pid))).toEqual([])
    expect(roots.flatMap(processesOf)).toEqual([])
  } finally {
    connection = undefined
    fixture = undefined
    for (const pid of [...pids.splice(0), ...roots.flatMap(processesOf)]) {
      if (pid !== process.pid && isAlive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    for (const root of roots.splice(0)) {
      await rm(root, { recursive: true, force: true })
    }
  }
}, HOOK_MS)

const copyFight = async () => {
  const root = realpathSync(await mkdtemp(join(tmpdir(), 'wishem-run-play-tests-process-')))
  roots.push(root)
  const modelFolder = join(root, 'model')
  const scripts = join(root, 'scripts')
  await cp(wishemPath('agent/fixtures/play-test/model'), modelFolder, { recursive: true })
  await cp(wishemPath('agent/fixtures/play-test/scripts'), scripts, { recursive: true })
  return { scripts, blobs: join(modelFolder, '.wishem', 'blobs'), model: await modelOf(modelFolder) }
}

const advance = (ticks: number) => ({ advance: { ticks } })
const fileOf = (rule: string, steps: unknown[], expected: unknown[]) =>
  `${JSON.stringify({ rule, steps, expect: expected }, null, 2)}\n`

const expectField = (step: number, component: string, field: string, value: unknown) => ({
  step,
  component,
  field,
  value,
})

const open = async (files: Record<string, string>) => {
  const product = await copyFight()
  const tests = join(roots[roots.length - 1] ?? '', 'tests')
  await mkdir(tests)
  for (const [file, text] of Object.entries(files)) {
    await writeFile(join(tests, file), text)
  }
  const inner = childProcessLauncher({
    productScripts: product.scripts,
    writeBytes: async (data) => {
      const hash = `sha256-${createHash('sha256').update(data).digest('hex')}`
      await mkdir(product.blobs, { recursive: true })
      await writeFile(join(product.blobs, hash), data)
      return hash
    },
    startMs: START_MS,
  })
  const launch: ProductConstructLauncher = async (start, hooks) => {
    const construct = await inner(start, {
      ...hooks,
      onProcess: (pid) => {
        pids.push(pid)
      },
    })
    constructs.push(construct)
    return construct
  }
  fixture = await within(
    startFixture({
      product: product.model,
      folders: { product: { scripts: product.scripts, tests } },
      subsystems: [createByteIndex({ id: 'product-bytes', entries: {} })],
      playTest: { launch },
    }),
    WAIT_MS,
  )
  connection = await within(connect(fixture.server.openSession(newWishId())), WAIT_MS)
  const { client } = connection
  return async () => {
    const result = await within(client.callTool({ name: 'runPlayTests', arguments: {} }), CALL_MS)
    expect(result.isError).not.toBe(true)
    return (result.structuredContent as { results: { name: string; pass: boolean; failures: string[] }[] }).results
  }
}

describe('runPlayTests with product construct processes', { timeout: TEST_MS }, () => {
  it('passes the fight with a set, a send with values, and an advance', async () => {
    const fight = fileOf(
      'the hero at x 4 defeats the creature',
      [
        { set: { component: HERO_BODY, field: X_FIELD, value: 4 } },
        { send: { component: HERO_SWORD, name: 'swing', values: {} } },
        advance(1),
      ],
      [expectField(3, CREATURE_BODY, DEFEATED_FIELD, true)],
    )
    const run = await open({ 'fight.playtest.json': fight })
    const before = pids.length
    expect(await run()).toEqual([{ name: 'fight', pass: true, failures: [] }])
    expect(pids.length).toBeGreaterThan(before)
    expect(pids.filter(isAlive)).toEqual([])
  })

  it('passes a random() play-test in two runs', async () => {
    const steps = Array.from({ length: 5 }, () => advance(1))
    // The first run of the steps gives the moods that the file expects.
    const probe = await open({
      'probe.playtest.json': fileOf(
        'probe',
        steps,
        steps.map((_step, index) => expectField(index + 1, CREATURE_BODY, MOOD_FIELD, -1)),
      ),
    })
    const moods = (await probe())[0]?.failures.map((line) => Number(/got (.*)$/.exec(line)?.[1])) ?? []
    expect(new Set(moods).size).toBeGreaterThan(1)
    await within(connection?.close() ?? Promise.resolve(), CLOSE_MS)
    await within(fixture?.stop() ?? Promise.resolve(), CLOSE_MS)
    const expected = moods.map((mood, index) => expectField(index + 1, CREATURE_BODY, MOOD_FIELD, mood))
    const run = await open({ 'moods.playtest.json': fileOf('moods', steps, expected) })
    expect(await run()).toEqual([{ name: 'moods', pass: true, failures: [] }])
    expect(await run()).toEqual([{ name: 'moods', pass: true, failures: [] }])
  })
})
