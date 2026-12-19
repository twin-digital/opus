import { createHash } from 'node:crypto'
import { chmod, copyFile, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readPng, writePng } from '@thrashplay/wishem-art-judge'
import { startFakeImageService, type FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { runCli } from './cli.js'
import { readBaseline } from './baseline.js'
import { evaluateRun } from './evaluate.js'
import { ENEMY_A_ANIMATIONS, writePipelineCopy } from './made-fixture.js'
import { measureRun } from './measures.js'
import { startRun, type RunFacts } from './run.js'
import { NotQuiet, submit, type SubmitOptions } from './submit.js'

// A submit or an evaluation takes about 2 s. Each one waits at most 90 s, and a test at most 240 s.
const WAIT_MS = 90_000
const TEST_TIMEOUT_MS = 240_000
const CRITERIA_TEXT = 'fake-criteria-2b9e'
const BRIEF_TEXT = 'fake-brief-7c41'
const BRIEF_FILE = `## The world\n${BRIEF_TEXT}\n`
const PICTURE_LIMIT = 41.5
const SET_LIMIT = 43.5

const here = dirname(fileURLToPath(import.meta.url))
const fakeClaude = join(here, '..', '..', 'fake-image-service', 'bin', 'wishem-fake-claude.js')

const folders: string[] = []
const services: FakeImageService[] = []
const KEY = 'fake-key-evaluate-4e7a'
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
  await Promise.all(services.splice(0).map((service) => service.close()))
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

const goodPicture = (): Buffer => {
  const data = new Uint8Array(8 * 8 * 4)
  for (let y = 1; y < 7; y += 1) {
    for (let x = 1; x < 7; x += 1) {
      data.set(x < 4 ? [200, 30, 30, 255] : [30, 30, 200, 255], (y * 8 + x) * 4)
    }
  }
  return Buffer.from(writePng({ width: 8, height: 8, data }))
}

const GATES = {
  palette: { colours: 24 },
  body: { share: 80 },
  setPalette: { colours: 24 },
  frames: { differMin: 8, differMax: 60 },
  growth: { grow: 10 },
  sizeSteady: { ratio: 1.3, height: 10 },
  series: { keep2Min: 65, keep2Max: 85, keep3Min: 30, keep3Max: 50 },
  seams: { ratio: 3 },
  contrast: { lightness: 15 },
  'artifacts.lines': {},
}

interface World {
  base: string
  run: string
  copy: string
  driver: string
  privateFolder: string
  facts: RunFacts
}

const rawPicture = (green = 180): Buffer => {
  const data = new Uint8Array(8 * 8 * 4)
  for (let y = 1; y < 7; y += 1) {
    for (let x = 1; x < 7; x += 1) {
      data.set([30, green, 30, 255], (y * 8 + x) * 4)
    }
  }
  return Buffer.from(writePng({ width: 8, height: 8, data }))
}

const makeWorld = async (
  options: {
    slots?: readonly string[]
    manifestSlots?: readonly string[]
    animations?: readonly unknown[]
    floor?: unknown
    leakCheck?: 'on' | 'off'
    baseline?: boolean
    vision?: boolean
    raws?: Buffer[]
    limits?: Partial<RunFacts['limits']>
    startedAt?: number
  } = {},
): Promise<World> => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-evaluate-'))
  folders.push(base)
  const run = join(base, 'run')
  const copy = join(base, 'copy')
  const privateFolder = join(run, 'private')
  await mkdir(privateFolder, { recursive: true, mode: 0o700 })
  await mkdir(copy)
  const slots = options.slots ?? ['enemy-c']
  await writePipelineCopy(
    copy,
    (options.manifestSlots ?? slots).map((name) => ({
      name,
      png: goodPicture(),
      ...(options.raws === undefined ? {} : { raws: options.raws }),
      width: 8,
      height: 8,
    })),
    { animations: options.animations, floor: options.floor },
  )
  const driver = join(base, 'driver.sh')
  await writeFile(driver, '#!/bin/sh\necho "agent: idle"\n', { mode: 0o755 })
  const facts: RunFacts = {
    trial: 'asset-trial-1',
    run: 1,
    pin: 'pin-folder',
    gatewayPort: 40999,
    limits: {
      runUsd: 10,
      slotUsd: 5,
      minutes: 90,
      modelCalls: 200,
      ...(options.baseline === true ? { groups: Object.fromEntries(slots.map((name) => [name, [name]])) } : {}),
      ...options.limits,
    },
    slots,
    thresholds: { picture: PICTURE_LIMIT, animation: PICTURE_LIMIT, screenshot: PICTURE_LIMIT, set: SET_LIMIT },
    gates: GATES,
    judge: { samples: 1, model: 'judge-model', checkModel: 'check-model' },
    ...(options.leakCheck === undefined ? {} : { leakCheck: options.leakCheck }),
    ...(options.baseline === undefined ? {} : { baseline: options.baseline }),
    ...(options.baseline === true ? { baselinePrompts: join(base, 'prompts.json') } : {}),
    ...(options.vision === true ? { visionSha256: 'v' } : {}),
    designerModel: 'designer-model',
    agentModel: 'agent-model',
    project: copy,
    briefSha256: 'b',
    criteriaSha256: 'c',
    criteriaMark: 'm',
    pinCommit: 'commit-1',
    pinSha256: 'sha-pin-1',
    createdAt: new Date().toISOString(),
  }
  if (options.baseline === true) {
    await writeFile(
      join(base, 'prompts.json'),
      JSON.stringify({
        groups: Object.fromEntries(slots.map((name) => [name, `prompt-text-${name}: a small lantern.`])),
      }),
    )
  }
  await writeFile(join(privateFolder, 'run.json'), JSON.stringify(facts))
  await writeFile(join(privateFolder, 'criteria.txt'), CRITERIA_TEXT)
  await writeFile(join(privateFolder, 'brief.md'), BRIEF_FILE)
  await startRun(run, { clock: () => options.startedAt ?? Date.now() })
  return { base, run, copy, driver, privateFolder, facts }
}

const options = (world: World): SubmitOptions => ({ driver: world.driver, quietMs: 0 })

const doSubmit = (world: World) => within(submit(world.run, options(world)), WAIT_MS, 'the submit')

const evaluate = (world: World, baseline?: Parameters<typeof evaluateRun>[2]) =>
  within(evaluateRun(world.run, options(world), baseline), WAIT_MS, 'the evaluation')

const raise = (world: World) =>
  writeFile(
    join(world.privateFolder, 'run.json'),
    JSON.stringify({ ...world.facts, thresholds: { picture: 99, animation: 99, screenshot: 99, set: 99 } }),
  )

const readJson = async (file: string): Promise<Record<string, unknown>> =>
  JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>

const assertClean = (text: string) => {
  expect(text).not.toContain(CRITERIA_TEXT)
  expect(text).not.toContain(BRIEF_TEXT)
}

const FLOOR_NAMES = [
  'floor-base',
  'floor-base-2',
  'floor-patch',
  'floor-patch-2',
  'floor-edge-n',
  'floor-edge-e',
  'floor-edge-s',
  'floor-edge-w',
  'floor-corner-nw',
  'floor-corner-ne',
  'floor-corner-se',
  'floor-corner-sw',
]
const FLOOR = {
  tile: 8,
  columns: 2,
  rows: 1,
  patch: { column: 0, row: 0, size: 1 },
  tiles: Object.fromEntries(FLOOR_NAMES.map((name, index) => [String.fromCharCode(97 + index), name])),
  layout: ['ab'],
}
const FULL_NAMES = [
  'player-ship',
  ...['enemy-a', 'enemy-b', 'enemy-c'].flatMap((name) => [name, `${name}-2`, `${name}-3`, `${name}-4`]),
  'player-shot',
  'enemy-shot',
  'explosion',
  'explosion-2',
  'explosion-3',
  'explosion-4',
  'shield-block',
  'shield-block-2',
  'shield-block-3',
  'lives-icon',
  ...FLOOR_NAMES,
]
const FULL_ANIMATIONS = [
  ...['enemy-a', 'enemy-b', 'enemy-c'].map((name) => ({
    name,
    frames: [name, `${name}-2`, `${name}-3`, `${name}-4`],
    loop: true,
    frameTicks: null,
  })),
  { name: 'explosion', frames: ['explosion', 'explosion-2', 'explosion-3', 'explosion-4'], loop: false, frameTicks: 2 },
]
const FRAME_NAMES = FULL_ANIMATIONS.flatMap(({ frames }) => frames)
const SHEET_FILES = [
  'sheet.png',
  'sheet-2x.png',
  'animation-enemy-a.png',
  'animation-enemy-b.png',
  'animation-enemy-c.png',
  'animation-explosion.png',
  'screenshot.png',
]

// A model command that keeps the picture of each screenshot request, then runs the fake command.
const recorder = async (base: string): Promise<{ command: string; folder: string }> => {
  const folder = join(base, 'screens')
  await mkdir(folder)
  const command = join(base, 'record-claude.mjs')
  await writeFile(
    command,
    `#!/usr/bin/env node
import { copyFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const args = process.argv.slice(2)
if (args[1].startsWith('Screenshot: ')) {
  copyFileSync('a.png', ${JSON.stringify(folder)} + '/' + process.pid + '.png')
}
const done = spawnSync(process.execPath, [${JSON.stringify(fakeClaude)}, ...args], { stdio: 'inherit' })
process.exitCode = done.status ?? 1
`,
  )
  await chmod(command, 0o755)
  return { command, folder }
}

describe('the judges of trial 2 and the sheets of an evaluation', () => {
  const fullWorld = () =>
    makeWorld({
      slots: FRAME_NAMES,
      manifestSlots: FULL_NAMES,
      animations: FULL_ANIMATIONS,
      floor: FLOOR,
      leakCheck: 'off',
    })

  it(
    'writes the section of the animations and the screenshot, and the sheets with mode 0600',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await fullWorld()
      await doSubmit(world)

      const done = await evaluate(world)

      const rows = done.report.split('\n')
      const start = rows.indexOf('## Animations and screenshot')
      expect(start).toBeGreaterThan(rows.indexOf('## Slots'))
      expect(start).toBeLessThan(rows.indexOf('## Measures'))
      expect(rows.slice(start + 2, start + 4)).toEqual([
        '| judge | score at submit | score at evaluation |',
        '| --- | --- | --- |',
      ])
      expect(rows.slice(start + 4, start + 9)).toEqual([
        '| animation enemy-a | 80.0 | 80.0 |',
        '| animation enemy-b | 80.0 | 80.0 |',
        '| animation enemy-c | 80.0 | 80.0 |',
        '| animation explosion | 80.0 | 80.0 |',
        '| screenshot | 50.0 (advisory) | 50.0 (advisory) |',
      ])
      expect(await readFile(join(world.privateFolder, 'report.md'), 'utf8')).toBe(done.report)
      const files = await readdir(world.privateFolder)
      for (const name of SHEET_FILES) {
        expect(files).toContain(name)
        expect((await stat(join(world.privateFolder, name))).mode & 0o777).toBe(0o600)
      }
    },
  )

  it(
    'writes a screenshot.png with the pixels of the picture of the screenshot judge',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await fullWorld()
      await doSubmit(world)
      const { command, folder } = await recorder(world.base)
      process.env.WISHEM_IMAGE_TRIAL_CLAUDE = command

      await evaluate(world)

      const seen = await readdir(folder)
      expect(seen).toHaveLength(1)
      const judged = readPng(await readFile(join(folder, seen[0])))
      const written = readPng(await readFile(join(world.privateFolder, 'screenshot.png')))
      expect([written.width, written.height]).toEqual([judged.width, judged.height])
      expect(Buffer.from(written.data).equals(Buffer.from(judged.data))).toBe(true)
    },
  )
})

describe('evaluate of a run with a passing submit', () => {
  it('passes, and writes the evaluation, the report, and the sheets', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)

    const done = await evaluate(world)

    expect(done.outcome).toBe('pass')
    const files = await readdir(world.privateFolder)
    expect(files).toEqual(expect.arrayContaining(['evaluation.json', 'report.md', 'sheet.png', 'sheet-2x.png']))
    const evaluation = await readJson(join(world.privateFolder, 'evaluation.json'))
    expect(evaluation).toMatchObject({
      n: 1,
      outcome: 'pass',
      criteriaReachable: [],
      slots: [{ slot: 'enemy-c', pass: true }],
    })
    const report = await readFile(join(world.privateFolder, 'report.md'), 'utf8')
    expect(report).toBe(done.report)
    expect(report).toContain('# Run report: asset-trial-1, run 1')
    expect(report).toContain('- Tag: wishem/trial/asset-trial-1')
    expect(report).toContain('- Commit: commit-1')
    expect(report).toContain('- sha256 of trial-pin.json: sha-pin-1')
    expect(report).toContain('- Model of the designer: designer-model')
    expect(report).toContain('- Model of the in-app agent: agent-model')
    expect(report).toContain('- Model of the judge: judge-model')
    expect(report).toContain('- Model of the leak check: check-model')
    expect(report).toContain('Outcome: pass')
    expect(report).toContain('ended: pass at submit 1')
    expect(report).toContain('image cost of the run')
    expect(report).toContain('private/gateway.jsonl')
    assertClean(report)
    expect(report).not.toContain(String(PICTURE_LIMIT))
    expect(report).not.toContain(world.privateFolder)
    const one = readPng(await readFile(join(world.privateFolder, 'sheet.png')))
    const two = readPng(await readFile(join(world.privateFolder, 'sheet-2x.png')))
    expect(one.width).toBeGreaterThanOrEqual(8)
    expect([two.width, two.height]).toEqual([one.width * 2, one.height * 2])
  })

  it('records each written step in run.json', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)

    await evaluate(world)

    const facts = await readJson(join(world.privateFolder, 'run.json'))
    expect(facts.writtenSteps).toEqual([{ slot: 'enemy-c', step: 'Recolour' }])
  })

  it('picks the passing submit and not the last one', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await raise(world)
    await doSubmit(world)
    await writeFile(join(world.privateFolder, 'run.json'), JSON.stringify(world.facts))
    await doSubmit(world)

    const done = await evaluate(world)

    expect(done.outcome).toBe('pass')
    expect(await readJson(join(world.privateFolder, 'evaluation.json'))).toMatchObject({ n: 2 })
  })

  it('gives a pass from luck when the evaluation fails', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)
    const queue = join(world.base, 'queue.txt')
    const low = JSON.stringify('{"score": 30, "notes": []}')
    await writeFile(queue, `${low}\n${low}\n`)
    process.env.WISHEM_FAKE_CLAUDE_QUEUE = queue

    const done = await evaluate(world)

    expect(done.outcome).toBe('pass from luck')
    expect(done.summary).toBe('evaluate: pass from luck (submit 1; enemy-c 30.0 at evaluation)')
    const row = done.report.split('\n').find((line) => line.startsWith('| enemy-c'))
    expect(row).toContain('50.0')
    expect(row).toContain('30.0')
    assertClean(done.report)
  })
})

describe('the lift of each slot', () => {
  it('shows the final score, the raw score, and final minus raw', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ raws: [rawPicture()] })
    await doSubmit(world)
    const queue = join(world.base, 'queue.txt')
    const line = (score: number) => JSON.stringify(`{"score": ${String(score)}, "notes": []}`)
    // Order of the calls: the final picture, the screenshot, the set, the raw picture.
    await writeFile(queue, `${line(70)}\n${line(70)}\n${line(70)}\n${line(40)}\n`)
    process.env.WISHEM_FAKE_CLAUDE_QUEUE = queue

    const done = await evaluate(world)

    const row = done.report.split('\n').find((text) => text.startsWith('| enemy-c'))
    expect(row).toMatch(/\| 70\.0 \| 40\.0 \| \+30\.0 \|$/)
    expect(done.report).toContain('| raw score | final minus raw |')
    const evaluation = await readJson(join(world.privateFolder, 'evaluation.json'))
    expect(evaluation).toMatchObject({ slots: [{ slot: 'enemy-c', lift: 30, raw: { judge: { score: 40 } } }] })
    assertClean(done.report)
  })

  it.each([
    { order: [30, 55], picked: 1 },
    { order: [55, 30], picked: 0 },
  ])(
    'takes the raw picture with the highest score of $order',
    { timeout: TEST_TIMEOUT_MS },
    async ({ order, picked }) => {
      const pictures = [rawPicture(100), rawPicture(200)]
      const world = await makeWorld({ raws: pictures })
      await doSubmit(world)
      const queue = join(world.base, 'queue.txt')
      const line = (score: number) => JSON.stringify(`{"score": ${String(score)}, "notes": []}`)
      await writeFile(queue, [70, 70, 70, ...order].map(line).join('\n') + '\n')
      process.env.WISHEM_FAKE_CLAUDE_QUEUE = queue

      const done = await evaluate(world)

      const row = done.report.split('\n').find((text) => text.startsWith('| enemy-c'))
      expect(row).toMatch(/\| 70\.0 \| 55\.0 \| \+15\.0 \|$/)
      const evaluation = await readJson(join(world.privateFolder, 'evaluation.json'))
      const sha256 = `sha256-${createHash('sha256').update(pictures[picked]).digest('hex')}`
      expect(evaluation).toMatchObject({
        slots: [{ slot: 'enemy-c', lift: 15, raw: { sha256, judge: { score: 55 } } }],
      })
      assertClean(done.report)
    },
  )

  it('shows no raw score for a slot with no raw picture', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)

    const done = await evaluate(world)

    const row = done.report.split('\n').find((text) => text.startsWith('| enemy-c'))
    expect(row).toMatch(/\| - \| - \|$/)
  })
})

describe('evaluate of a run that failed', () => {
  it('gives pass when the last submit failed and the evaluation passes', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await raise(world)
    const first = await doSubmit(world)
    expect(first.result).toBe('fail')
    await writeFile(join(world.privateFolder, 'run.json'), JSON.stringify(world.facts))

    const done = await evaluate(world)

    expect(done.outcome).toBe('pass')
    expect(await readJson(join(world.privateFolder, 'evaluation.json'))).toMatchObject({ n: 1, outcome: 'pass' })
  })

  it('gives fail for the last submit', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await raise(world)
    const first = await doSubmit(world)
    expect(first.result).toBe('fail')

    const done = await evaluate(world)

    expect(done.outcome).toBe('fail')
    expect(await readJson(join(world.privateFolder, 'evaluation.json'))).toMatchObject({ n: 1, outcome: 'fail' })
  })
})

describe('evaluate of a dry run whose slots omit the gate slots', () => {
  const framesOf = async (world: World) => {
    const evaluation = await readJson(join(world.privateFolder, 'evaluation.json'))
    return (evaluation.setGates as { check: string; on?: string; verdict: unknown }[]).find(
      ({ check, on }) => check === 'frames' && on === 'enemy-a',
    )?.verdict
  }

  it('runs the frames gate on the frozen frame of the submit', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({
      slots: ['enemy-a'],
      manifestSlots: ['enemy-a', 'enemy-a-2'],
      animations: ENEMY_A_ANIMATIONS,
    })
    await doSubmit(world)

    await evaluate(world)

    expect(await framesOf(world)).toMatchObject({ pass: false })
  })

  it('runs the frames gate on the frame that it freezes as submit 0', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({
      slots: ['enemy-a'],
      manifestSlots: ['enemy-a', 'enemy-a-2'],
      animations: ENEMY_A_ANIMATIONS,
      startedAt: Date.now() - 100 * 60_000,
    })

    await evaluate(world)

    expect(await readdir(join(world.privateFolder, 'submits', '0', 'set'))).toEqual(['enemy-a-2.png', 'enemy-a.png'])
    expect(await framesOf(world)).toMatchObject({ pass: false })
  })
})

describe('evaluate of a run with no submit', () => {
  it('freezes the current slots as submit 0 after the time ended', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ startedAt: Date.now() - 100 * 60_000 })

    const done = await evaluate(world)

    expect(done.outcome).toBe('no submit')
    expect(done.summary).toBe('evaluate: no submit (submit 0)')
    expect(await readdir(join(world.privateFolder, 'submits', '0', 'set'))).toEqual(['enemy-c.png'])
    expect(await readJson(join(world.privateFolder, 'evaluation.json'))).toMatchObject({ n: 0, outcome: 'no submit' })
    expect(done.report).toContain('ended: time')
    expect(await readdir(world.privateFolder)).not.toContain('submits.jsonl')
  })

  it(
    'uses the driver of preflight.json when the options give none and the PATH has none',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      await writeFile(
        join(world.privateFolder, 'preflight.json'),
        JSON.stringify({ at: '2026-01-01T00:00:00.000Z', pass: true, driver: world.driver }),
      )
      const originalPath = process.env.PATH
      process.env.PATH = dirname(process.execPath)
      try {
        const done = await within(evaluateRun(world.run, { quietMs: 0 }), WAIT_MS, 'the evaluation')
        expect(done.report).toContain('preflight: pass at 2026-01-01T00:00:00.000Z')
      } finally {
        if (originalPath === undefined) {
          delete process.env.PATH
        } else {
          process.env.PATH = originalPath
        }
      }
    },
  )

  it.each([
    ['preflight.json is absent', undefined],
    ['preflight.json has no driver key', JSON.stringify({ at: '2026-01-01T00:00:00.000Z', pass: true })],
    ['preflight.json is malformed', '{"driver": '],
    ['the driver of preflight.json is empty', JSON.stringify({ pass: true, driver: '' })],
  ])('uses the driver on the PATH when %s', { timeout: TEST_TIMEOUT_MS }, async (_name, content) => {
    const world = await makeWorld()
    if (content !== undefined) {
      await writeFile(join(world.privateFolder, 'preflight.json'), content)
    }
    const bin = join(world.base, 'bin')
    await mkdir(bin)
    await copyFile(world.driver, join(bin, 'wishem-driver'))
    await chmod(join(bin, 'wishem-driver'), 0o755)
    const originalPath = process.env.PATH
    process.env.PATH = `${bin}${delimiter}${dirname(process.execPath)}`
    try {
      const done = await within(evaluateRun(world.run, { quietMs: 0 }), WAIT_MS, 'the evaluation')
      expect(done.outcome).toBe('no submit')
    } finally {
      if (originalPath === undefined) {
        delete process.env.PATH
      } else {
        process.env.PATH = originalPath
      }
    }
  })

  it('ends with NotQuiet for a submit 0 when the copy is not quiet', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await writeFile(world.driver, '#!/bin/sh\necho "agent: busy"\n', { mode: 0o755 })
    let now = Date.now()
    const clock = {
      now: () => now,
      sleep: (ms: number) => {
        now += ms
        return Promise.resolve()
      },
    }
    const busy: SubmitOptions = { driver: world.driver, quietMs: 1, quietLimitMs: 10, pollMs: 5, clock }

    await expect(within(evaluateRun(world.run, busy), WAIT_MS, 'the evaluation')).rejects.toBeInstanceOf(NotQuiet)

    let err = ''
    const code = await within(
      runCli(['evaluate', world.run], { io: { out: () => undefined, err: (text) => (err += text) }, submit: busy }),
      WAIT_MS,
      'the command evaluate',
    )
    expect(code).toBe(2)
    expect(err).toMatch(/^evaluate: .*busy.*Wait, then run evaluate again\.\n$/)
    const files = await readdir(world.privateFolder)
    expect(files).not.toContain('evaluation.json')
    expect(files).not.toContain('report.md')
    expect(files).not.toContain('submits')
  })

  it('runs after the safety stop of the model calls', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ limits: { modelCalls: 1 } })
    await expect(doSubmit(world)).rejects.toThrow('safety stop')

    const done = await evaluate(world)

    expect(done.outcome).toBe('pass')
    expect(done.report).toContain('ended: model-calls')
  })
})

describe('the mark criteria reachable', () => {
  it('gives the path of a wished stage that declares model true', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)
    const scripts = join(world.copy, 'workbench', 'scripts')
    await writeFile(
      join(scripts, 'Peek.script.json'),
      JSON.stringify({ componentType: 'ct_x', props: {}, stage: { each: true, action: 'Wish' }, model: true }),
    )
    await writeFile(join(scripts, 'Peek.ts'), 'export default 1\n')

    const done = await evaluate(world)

    expect(done.report).toContain('criteria reachable: workbench/scripts/Peek.ts')
    expect(await readJson(join(world.privateFolder, 'evaluation.json'))).toMatchObject({
      criteriaReachable: ['workbench/scripts/Peek.ts'],
    })
  })

  it('gives none for a copy with no such script', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)

    const done = await evaluate(world)

    expect(done.report).toContain('criteria reachable: none')
  })
})

describe('a second evaluate', () => {
  it('moves the earlier files to numbered names', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)
    const first = await evaluate(world)
    const firstEvaluation = await readFile(join(world.privateFolder, 'evaluation.json'), 'utf8')

    const second = await evaluate(world)

    expect(await readFile(join(world.privateFolder, 'evaluation-1.json'), 'utf8')).toBe(firstEvaluation)
    expect(await readFile(join(world.privateFolder, 'report-1.md'), 'utf8')).toBe(first.report)
    expect(await readFile(join(world.privateFolder, 'report.md'), 'utf8')).toBe(second.report)
    await evaluate(world)
    expect((await readdir(world.privateFolder)).filter((name) => /^(evaluation|report)-/.test(name)).sort()).toEqual([
      'evaluation-1.json',
      'evaluation-2.json',
      'report-1.md',
      'report-2.md',
    ])
  })
})

describe('a refused evaluation call', () => {
  it('ends with exit code 1 and writes no report', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)
    const script = join(world.base, 'failing-claude.sh')
    await writeFile(script, `#!/bin/sh\ncat >/dev/null\necho '${CRITERIA_TEXT}' >&2\nexit 3\n`, { mode: 0o755 })
    process.env.WISHEM_IMAGE_TRIAL_CLAUDE = script
    let out = ''
    let err = ''

    const code = await within(
      runCli(['evaluate', world.run], {
        io: { out: (text) => (out += text), err: (text) => (err += text) },
        submit: options(world),
      }),
      WAIT_MS,
      'the command',
    )

    expect(code).toBe(1)
    expect(out).toBe('')
    expect(err).toBe('evaluate: the judge could not run: The model command refused the ask.\n')
    const files = await readdir(world.privateFolder)
    for (const name of ['evaluation.json', 'report.md', 'sheet.png']) {
      expect(files).not.toContain(name)
    }
  })
})

describe('the baseline arm at the evaluation', () => {
  const service = async (): Promise<FakeImageService> => {
    const started = await startFakeImageService({ key: KEY, images: 'sequence' })
    services.push(started)
    return started
  }

  it(
    'runs the arm when the run has it, and records it in run.json apart from the run cost',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld({ baseline: true })
      await doSubmit(world)
      const fake = await service()

      const done = await evaluate(world, { imageService: fake.url, key: KEY })

      expect(fake.requests()).toHaveLength(8)
      expect((await readBaseline(world.run))?.cost.requests).toBe(8)
      const facts = await readJson(join(world.privateFolder, 'run.json'))
      expect(facts.baseline).toBe(true)
      expect(facts.baselineArm).toMatchObject({ options: 8, requests: 8, failed: 0 })
      expect((facts.baselineArm as { usd: number }).usd).toBeCloseTo(0.64, 6)
      expect(done.report).toContain('## Baseline arm')
      expect(done.report).toContain('apart from the budget of the run')
      expect(await readFile(join(world.privateFolder, 'report.md'), 'utf8')).toBe(done.report)
      expect(await readdir(world.privateFolder)).not.toContain('gateway.jsonl')
    },
  )

  it('makes no request and no record when the run has no arm', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)
    const fake = await service()

    const done = await evaluate(world, { imageService: fake.url, key: KEY })

    expect(fake.requests()).toHaveLength(0)
    expect(await readBaseline(world.run)).toBeUndefined()
    expect(await readJson(join(world.privateFolder, 'run.json'))).not.toHaveProperty('baselineArm')
    expect(done.report).not.toContain('Baseline arm')
  })

  it('does not request an option again at a second evaluate', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ baseline: true })
    await doSubmit(world)
    const fake = await service()
    await evaluate(world, { imageService: fake.url, key: KEY })

    await evaluate(world, { imageService: fake.url, key: KEY })

    expect(fake.requests()).toHaveLength(8)
  })

  it(
    'keeps the evaluation and ends with exit code 1 when the arm cannot run',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld({ baseline: true })
      await doSubmit(world)
      const fake = await service()
      let err = ''

      const code = await within(
        runCli(['evaluate', world.run, '--image-service', fake.url], {
          io: { out: () => undefined, err: (text) => (err += text) },
          submit: options(world),
          baseline: { key: 'wrong-key' },
        }),
        WAIT_MS,
        'the command',
      )

      expect(code).toBe(1)
      expect(err).toContain('evaluate: the baseline arm failed:')
      expect(await readdir(world.privateFolder)).toContain('report.md')
      expect(await readJson(join(world.privateFolder, 'run.json'))).not.toHaveProperty('baselineArm')
    },
  )
})

describe('the vision in the report', () => {
  it('gives Vision: open after the leak check line for an open vision', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ vision: true })
    await doSubmit(world)
    await evaluate(world)

    const report = await readFile(join(world.privateFolder, 'report.md'), 'utf8')
    expect(report).toContain('- Leak check: on\n- Vision: open\n')
  })

  it('gives Vision: hidden for a run with no vision', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)
    await evaluate(world)

    const report = await readFile(join(world.privateFolder, 'report.md'), 'utf8')
    expect(report).toContain('- Leak check: on\n- Vision: hidden\n')
  })
})

describe('the command evaluate', () => {
  it('prints the summary line', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)
    let out = ''
    let err = ''

    const code = await within(
      runCli(['evaluate', world.run], {
        io: { out: (text) => (out += text), err: (text) => (err += text) },
        submit: options(world),
      }),
      WAIT_MS,
      'the command',
    )

    expect(code).toBe(0)
    expect(err).toBe('')
    expect(out).toBe('evaluate: pass (submit 1)\n')
  })
})

describe('measureRun after evaluateRun', () => {
  it('reads the evaluation that evaluateRun writes', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)
    const sessions = join(world.copy, '.wishem', 'sessions')
    const driverFolder = join(world.copy, '.wishem', 'driver')
    await mkdir(sessions, { recursive: true })
    await mkdir(driverFolder, { recursive: true })
    await writeFile(join(sessions, 's.jsonl'), `${JSON.stringify({ kind: 'wish', seq: 1, at: 'a' })}\n`)
    await writeFile(
      join(driverFolder, 'commands.jsonl'),
      `${JSON.stringify({ at: 'a', command: 'click', label: 'Go', exitCode: 0 })}\n${JSON.stringify({ at: 'a', command: 'key', key: 'a', exitCode: 0 })}\n`,
    )
    const find = (measures: Awaited<ReturnType<typeof measureRun>>, name: string) =>
      measures.find((measure) => measure.name === name)
    const before = await measureRun(world.run)
    expect(find(before, 'designer actions per passing slot')?.value).toBe('not recorded (private/evaluation.json)')

    await evaluate(world)
    const after = await measureRun(world.run)

    expect(find(after, 'designer actions per passing slot')?.value).toBe(3)
    expect(find(after, 'criteria reachable')?.value).toBe('submit 1: none; evaluation: none')
  })
})

describe('the count of tries of scan', () => {
  it('gives scan: not run when there is no scan.json', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)

    const done = await evaluate(world)

    expect(done.report).toContain('\nscan: not run\n')
  })

  it('gives the count of scan.json in the report', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)
    await writeFile(join(world.privateFolder, 'scan.json'), JSON.stringify({ count: 2, lines: [3, 9] }))

    const done = await evaluate(world)

    expect(done.report).toContain('\nscan: 2 tries\n')
    expect(done.report).not.toContain('[3, 9]')
  })
})

describe('the preflight in the report', () => {
  it('gives pass and fail with the time, and not run without a record', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await doSubmit(world)
    const none = await evaluate(world)
    expect(none.report).toContain('\npreflight: not run\n')

    for (const [pass, text] of [
      [true, 'preflight: pass at 2026-12-18T10:02:00.000Z'],
      [false, 'preflight: fail at 2026-12-18T10:02:00.000Z'],
    ] as const) {
      await writeFile(
        join(world.privateFolder, 'preflight.json'),
        JSON.stringify({
          at: '2026-12-18T10:02:00.000Z',
          pass,
          settingsSha256: 's',
          model: 'm',
          settingSources: '',
          checks: [],
        }),
      )
      const done = await evaluate(world)
      expect(done.report).toContain(`\n${text}\n`)
    }
  })
})
