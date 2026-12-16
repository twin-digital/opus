// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePng } from '@thrashplay/wishem-art-judge'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { calibrate } from './calibrate.js'
import { runCli } from './cli.js'
import type { RunFacts } from './run.js'

// A calibration of 10 pictures takes about 10 s. Each one waits at most 90 s, and a test at most 240 s.
const WAIT_MS = 90_000
const TEST_TIMEOUT_MS = 240_000
const CRITERIA_TEXT = 'fake-criteria-5d17'

const here = dirname(fileURLToPath(import.meta.url))
const fakeClaude = join(here, '..', '..', 'fake-image-service', 'bin', 'wishem-fake-claude.js')

const folders: string[] = []
const saved = { claude: process.env.WISHEM_IMAGE_TRIAL_CLAUDE, queue: process.env.WISHEM_FAKE_CLAUDE_QUEUE }

beforeAll(() => {
  process.env.WISHEM_IMAGE_TRIAL_CLAUDE = fakeClaude
  delete process.env.WISHEM_FAKE_CLAUDE_QUEUE
})

afterAll(() => {
  for (const [name, value] of [
    ['WISHEM_IMAGE_TRIAL_CLAUDE', saved.claude],
    ['WISHEM_FAKE_CLAUDE_QUEUE', saved.queue],
  ] as const) {
    if (value === undefined) {
      Reflect.deleteProperty(process.env, name)
    } else {
      process.env[name] = value
    }
  }
})

afterEach(async () => {
  process.env.WISHEM_IMAGE_TRIAL_CLAUDE = fakeClaude
  delete process.env.WISHEM_FAKE_CLAUDE_QUEUE
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

const within = <T>(promise: Promise<T>, ms: number, label: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label}: no result in ${String(ms)} ms`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

const picture = (): Buffer => {
  const data = new Uint8Array(8 * 8 * 4)
  for (let y = 1; y < 7; y += 1) {
    for (let x = 1; x < 7; x += 1) {
      data.set(x < 4 ? [200, 30, 30, 255] : [30, 30, 200, 255], (y * 8 + x) * 4)
    }
  }
  return Buffer.from(writePng({ width: 8, height: 8, data }))
}

const FACTS: Omit<RunFacts, 'project'> = {
  trial: 't',
  run: 1,
  pin: 'p',
  gatewayPort: 40999,
  limits: { runUsd: 10, slotUsd: 5, minutes: 180, modelCalls: 50 },
  slots: ['enemy-a', 'enemy-b'],
  thresholds: { picture: null, set: null },
  gates: {},
  judge: { samples: 1, model: 'judge-m', checkModel: 'check-m' },
  designerModel: 'd',
  agentModel: 'a',
  briefSha256: 'b',
  criteriaSha256: 'c',
  criteriaMark: 'mark',
  pinCommit: 'p',
  pinSha256: 's',
  createdAt: '2026-12-16T00:00:00.000Z',
}

type Labels = Partial<Record<'good' | 'middle' | 'bad', readonly string[]>>

interface World {
  base: string
  run: string
  pictures: string
}

const makeWorld = async (labels: Labels): Promise<World> => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-calibrate-'))
  folders.push(base)
  const run = join(base, 'cal')
  const pictures = join(base, 'pictures')
  await mkdir(join(run, 'private'), { recursive: true, mode: 0o700 })
  await writeFile(join(run, 'private', 'run.json'), JSON.stringify({ ...FACTS, project: join(base, 'copy') }))
  await writeFile(join(run, 'private', 'criteria.txt'), CRITERIA_TEXT)
  for (const [label, names] of Object.entries(labels)) {
    await mkdir(join(pictures, label), { recursive: true })
    for (const name of names) {
      await writeFile(join(pictures, label, `${name}.png`), picture())
    }
  }
  return { base, run, pictures }
}

/**
 * The model answers in the order of the calls: the pictures of a label by name, then the set of the label.
 */
const answer = async (world: World, scores: readonly number[]): Promise<void> => {
  const queue = join(world.base, 'queue.txt')
  await writeFile(
    queue,
    scores.map((score) => `${JSON.stringify(`{"score": ${String(score)}, "notes": []}`)}\n`).join(''),
  )
  process.env.WISHEM_FAKE_CLAUDE_QUEUE = queue
}

const BOTH = ['enemy-a', 'enemy-b']

describe('calibrate', () => {
  it('proposes the thresholds of the scores', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ good: BOTH, middle: BOTH, bad: ['enemy-a'] })
    await answer(world, [80, 90, 85, 55, 70, 60, 10])

    const done = await within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')

    expect(done.picture).toBe(75)
    expect(done.set).toBe(72.5)
    expect(done.labels.good).toEqual({ mean: 85, low: 80, high: 90, set: 85 })
    expect(done.labels.middle).toEqual({ mean: 62.5, low: 55, high: 70, set: 60 })
    expect(done.labels.bad).toEqual({ mean: 10, low: 10, high: 10 })
    const saved = JSON.parse(await readFile(join(world.run, 'private', 'calibration.json'), 'utf8')) as Record<
      string,
      unknown
    >
    expect(saved).toMatchObject({ picture: 75, set: 72.5 })
    const facts = JSON.parse(await readFile(join(world.run, 'private', 'run.json'), 'utf8')) as RunFacts
    expect(facts.thresholds).toEqual({ picture: null, set: null })
    expect(JSON.stringify(saved)).not.toContain(CRITERIA_TEXT)
    const record = await readFile(join(world.run, 'private', 'model.jsonl'), 'utf8')
    expect(record).toContain('"phase":"operator"')
  })

  it('rounds the threshold to one decimal', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ good: ['enemy-a'], middle: ['enemy-a'], bad: ['enemy-a'] })
    await answer(world, [80.3, 70.2, 20])

    const done = await within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')

    expect(done.picture).toBe(75.3)
    expect(done.set).toBeNull()
  })

  it('gives no set threshold when a label has no full set', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ good: BOTH, middle: ['enemy-b'], bad: ['enemy-a'] })
    await answer(world, [80, 90, 85, 60, 10])

    const done = await within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')

    expect(done.set).toBeNull()
    expect(done.labels.middle.set).toBeUndefined()
  })

  it('rejects a label with no picture', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ good: BOTH, middle: [] })

    await expect(calibrate(world.run, world.pictures)).rejects.toThrow(`${world.pictures}/middle has no picture`)
    await expect(calibrate(world.run, world.pictures)).rejects.toThrow(/has no picture/)
  })

  it('rejects a missing label folder', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ good: BOTH, middle: BOTH })

    await expect(calibrate(world.run, world.pictures)).rejects.toThrow(`${world.pictures}/bad has no picture`)
  })

  it('rejects a judge that could not run', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ good: ['enemy-a'], middle: ['enemy-a'], bad: ['enemy-a'] })
    await answer(world, [])
    await writeFile(join(world.base, 'queue.txt'), `${JSON.stringify('not json')}\n`.repeat(6))

    await expect(within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')).rejects.toThrow(
      /the judge could not run/,
    )
  })
})

describe('calibrate command', () => {
  const capture = () => {
    const out: string[] = []
    const err: string[] = []
    return { out, err, io: { out: (t: string) => out.push(t), err: (t: string) => err.push(t) } }
  }

  it('prints the scores and the proposed thresholds', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ good: BOTH, middle: BOTH, bad: ['enemy-a'] })
    await answer(world, [80, 90, 85, 55, 70, 60, 10])
    const { out, io } = capture()

    const code = await within(runCli(['calibrate', world.run, '--pictures', world.pictures], { io }), WAIT_MS, 'cli')

    expect(code).toBe(0)
    const lines = out.join('').trimEnd().split('\n')
    expect(lines.map((line) => line.split(/\s+/).join(' '))).toEqual([
      'good mean 85.0 low 80.0 high 90.0 set 85.0',
      'middle mean 62.5 low 55.0 high 70.0 set 60.0',
      'bad mean 10.0 low 10.0 high 10.0',
      'picture threshold 75.0, set threshold 72.5: the owner approves the thresholds',
    ])
    expect(out.join('')).not.toContain(CRITERIA_TEXT)
  })

  it('gives the line about the missing pictures and exit code 1', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ good: BOTH, middle: BOTH })
    const { err, io } = capture()

    const code = await runCli(['calibrate', world.run, '--pictures', world.pictures], { io })

    expect(code).toBe(1)
    expect(err.join('')).toBe(`calibrate: ${world.pictures}/bad has no picture\n`)
  })

  it('needs the option --pictures', async () => {
    const world = await makeWorld({})
    const { err, io } = capture()

    expect(await runCli(['calibrate', world.run], { io })).toBe(2)

    expect(err.join('')).toContain('usage:')
  })
})
