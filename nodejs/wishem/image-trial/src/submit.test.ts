import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePng } from '@thrashplay/wishem-art-judge'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { runCli } from './cli.js'
import { ENEMY_A_ANIMATIONS, writePipelineCopy } from './made-fixture.js'
import { lowestPrice } from './price.js'
import { startRun, type RunFacts } from './run.js'
import { slotFile } from '@thrashplay/wishem-trial-game'
import { designerProblem, formatResult, runStatus, submit, type SubmitOptions } from './submit.js'
import type { SubmitResult } from './final-check.js'

// A submit takes about 2 s (3 model calls of the fake command). Each submit waits at most 90 s, and a test at most 240 s.
const SUBMIT_WAIT_MS = 90_000
const TEST_TIMEOUT_MS = 240_000
const CRITERIA_TEXT = 'fake-criteria-2b9e'
const PICTURE_LIMIT = 41.5
const ANIMATION_LIMIT = 44.5
const SCREENSHOT_LIMIT = 55.5
const SET_LIMIT = 43.5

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

type Painter = (x: number, y: number) => readonly number[] | undefined

const RED = [200, 30, 30, 255]
const BLUE = [30, 30, 200, 255]

const picture = (width: number, height: number, paint: Painter): Buffer => {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data.set(paint(x, y) ?? [0, 0, 0, 0], (y * width + x) * 4)
    }
  }
  return Buffer.from(writePng({ width, height, data }))
}

/**
 * An opaque block with a margin of 1 pixel: the left half is red and the right half is blue.
 */
const goodPicture = (width = 8, height = 8): Buffer =>
  picture(width, height, (x, y) =>
    x < 1 || x >= width - 1 || y < 1 || y > height - 2 ? undefined
    : x < width / 2 ? RED
    : BLUE,
  )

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

const sha256Of = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')

interface World {
  base: string
  run: string
  copy: string
  driver: string
  privateFolder: string
}

interface WorldOptions {
  placeholders?: boolean
  slots?: readonly string[]
  manifestSlots?: readonly string[]
  animations?: readonly unknown[]
  floor?: unknown
  limits?: Partial<RunFacts['limits']>
  thresholds?: RunFacts['thresholds']
  gates?: RunFacts['gates']
  startedAt?: number
  agent?: 'idle' | 'busy'
  leakCheck?: 'on' | 'off'
}

const SLOT_NAMES = ['player-ship', 'enemy-a']

const writeFacts = (world: World, facts: RunFacts) =>
  writeFile(join(world.privateFolder, 'run.json'), JSON.stringify(facts))

const makeWorld = async (options: WorldOptions = {}): Promise<World> => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-submit-'))
  folders.push(base)
  const run = join(base, 'run')
  const copy = join(base, 'copy')
  const privateFolder = join(run, 'private')
  await mkdir(privateFolder, { recursive: true, mode: 0o700 })
  const slots = options.slots ?? SLOT_NAMES
  await mkdir(copy)
  await writePipelineCopy(
    copy,
    (options.manifestSlots ?? slots).map((name) => ({
      name,
      png: goodPicture(),
      width: 8,
      height: 8,
      ...(options.placeholders === true ? { placeholder: true } : {}),
    })),
    { animations: options.animations, floor: options.floor },
  )
  const driver = join(base, 'driver.sh')
  await writeFile(driver, '#!/bin/sh\ncat "$(dirname "$0")/driver-state"\n', { mode: 0o755 })
  await writeFile(join(base, 'driver-state'), `agent: ${options.agent ?? 'idle'}\n`)
  const world = { base, run, copy, driver, privateFolder }
  await writeFacts(world, {
    trial: 'asset-trial-1',
    run: 1,
    pin: 'pin-folder',
    gatewayPort: 40999,
    limits: { runUsd: 10, slotUsd: 5, minutes: 90, modelCalls: 200, ...options.limits },
    slots,
    thresholds: options.thresholds ?? {
      picture: PICTURE_LIMIT,
      animation: ANIMATION_LIMIT,
      screenshot: SCREENSHOT_LIMIT,
      set: SET_LIMIT,
    },
    gates: options.gates ?? GATES,
    judge: { samples: 1, model: 'judge-model', checkModel: 'check-model' },
    ...(options.leakCheck === undefined ? {} : { leakCheck: options.leakCheck }),
    designerModel: 'designer-model',
    agentModel: 'agent-model',
    project: copy,
    briefSha256: 'b',
    criteriaSha256: 'c',
    criteriaMark: 'm',
    pinCommit: 'p',
    pinSha256: 's',
    createdAt: new Date().toISOString(),
  })
  await writeFile(join(privateFolder, 'criteria.txt'), CRITERIA_TEXT)
  await startRun(run, { clock: () => options.startedAt ?? Date.now() })
  return world
}

const submitOptions = (world: World, over: SubmitOptions = {}): SubmitOptions => ({
  driver: world.driver,
  quietMs: 0,
  ...over,
})

interface Ran {
  code: number
  out: string
  err: string
}

const cli = async (world: World, args: string[], over: SubmitOptions = {}): Promise<Ran> => {
  let out = ''
  let err = ''
  const code = await within(
    runCli([...args, world.run], {
      io: {
        out: (text) => (out += text),
        err: (text) => (err += text),
      },
      submit: submitOptions(world, over),
    }),
    SUBMIT_WAIT_MS,
    `the command ${args.join(' ')}`,
  )
  return { code, out, err }
}

const lines = (text: string): string[] => text.split('\n').filter((line) => line !== '')

const readJson = async (file: string): Promise<Record<string, unknown>> =>
  JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>

const assertClean = (world: World, text: string) => {
  expect(text).not.toContain(String(PICTURE_LIMIT))
  expect(text).not.toContain(String(ANIMATION_LIMIT))
  expect(text).not.toContain(String(SCREENSHOT_LIMIT))
  expect(text).not.toContain(String(SET_LIMIT))
  expect(text).not.toContain(CRITERIA_TEXT)
  expect(text).not.toContain(world.privateFolder)
  expect(text).not.toContain('private/')
}

describe('submit of a copy whose slots hold their placeholders', () => {
  it('fails each slot with "from a file" and keeps the record', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ placeholders: true })

    const result = await cli(world, ['submit'])

    expect(result.code).toBe(0)
    const rows = lines(result.out)
    expect(rows.at(-1)).toBe('submit 1: fail')
    for (const name of SLOT_NAMES) {
      const row = rows.find((one) => one.startsWith(name))
      expect(row).toBeDefined()
      expect(row).toContain('fail')
      expect(row).toContain('from a file')
    }
    assertClean(world, result.out + result.err)
    const record = join(world.privateFolder, 'submits', '1')
    expect((await readdir(join(record, 'set'))).sort()).toEqual(['enemy-a.png', 'player-ship.png'])
    const saved = await readJson(join(record, 'result.json'))
    expect(saved).toMatchObject({
      n: 1,
      result: 'fail',
      thresholds: { picture: PICTURE_LIMIT, animation: ANIMATION_LIMIT, screenshot: SCREENSHOT_LIMIT, set: SET_LIMIT },
      criteriaReachable: [],
    })
    expect(typeof saved.at).toBe('string')
    expect(typeof saved.judge).toBe('string')
    const slots = saved.slots as { slot: string; sha256: string; made: string; judge?: { rawRefused: unknown[] } }[]
    expect(slots.map(({ made }) => made)).toEqual(['from a file', 'from a file'])
    for (const slot of slots) {
      expect(slot.sha256).toBe(sha256Of(await readFile(join(record, 'set', `${slot.slot}.png`))))
      expect(Array.isArray(slot.judge?.rawRefused)).toBe(true)
    }
    const summary = lines(await readFile(join(world.privateFolder, 'submits.jsonl'), 'utf8'))
    expect(summary).toHaveLength(1)
    expect(JSON.parse(summary[0])).toMatchObject({ n: 1, result: 'fail' })
  })
})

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

interface SavedGate {
  check: string
  on?: string
  verdict: unknown
  advisory?: boolean
}

describe('submit of a dry run whose slots omit the gate slots', () => {
  it('freezes the frames of the animation and the floor tiles of contrast', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({
      manifestSlots: ['player-ship', 'enemy-a', 'enemy-a-2', 'enemy-a-3', 'enemy-a-4', ...FLOOR_NAMES],
      animations: [
        { name: 'enemy-a', frames: ['enemy-a', 'enemy-a-2', 'enemy-a-3', 'enemy-a-4'], loop: true, frameTicks: null },
      ],
      floor: FLOOR,
    })

    const result = await cli(world, ['submit'])

    expect(result.err).toBe('')
    expect(result.code).toBe(0)
    const record = join(world.privateFolder, 'submits', '1')
    const frozen = await readdir(join(record, 'set'))
    for (const name of [
      'enemy-a-2',
      'enemy-a-3',
      'enemy-a-4',
      'floor-base',
      'floor-base-2',
      'floor-patch',
      'floor-patch-2',
    ]) {
      expect(frozen).toContain(`${name}.png`)
    }
    const saved = await readJson(join(record, 'result.json'))
    expect((saved.slots as { slot: string }[]).map(({ slot }) => slot)).toEqual(['player-ship', 'enemy-a'])
    const gates = saved.setGates as SavedGate[]
    const frames = gates.find(({ check, on }) => check === 'frames' && on === 'enemy-a')
    expect(frames?.verdict).not.toBe('skipped')
    expect(frames?.advisory).toBe(true)
    for (const on of ['player-ship', 'enemy-a']) {
      const contrast = gates.find((gate) => gate.check === 'contrast' && gate.on === on)
      expect(contrast?.verdict).not.toBe('skipped')
      expect(contrast?.advisory).toBe(true)
    }
    assertClean(world, result.out + result.err)
  })

  it('freezes the second frame of a dry run of two slots', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({
      manifestSlots: ['player-ship', 'enemy-a', 'enemy-a-2'],
      animations: ENEMY_A_ANIMATIONS,
    })

    const result = await cli(world, ['submit'])

    expect(result.err).toBe('')
    expect(result.code).toBe(0)
    const rows = lines(result.out)
    expect(rows.find((one) => one.startsWith('enemy-a'))).toContain('pass')
    expect(rows.at(-1)).toBe('submit 1: pass')
    const record = join(world.privateFolder, 'submits', '1')
    expect((await readdir(join(record, 'set'))).sort()).toEqual(['enemy-a-2.png', 'enemy-a.png', 'player-ship.png'])
    const saved = await readJson(join(record, 'result.json'))
    expect(saved.gateSlots).toEqual([
      { slot: 'enemy-a-2', sha256: sha256Of(await readFile(join(record, 'set', 'enemy-a-2.png'))) },
    ])
    const frames = (saved.setGates as SavedGate[]).find(({ check, on }) => check === 'frames' && on === 'enemy-a')
    expect(frames?.verdict).not.toBe('skipped')
    expect(frames?.advisory).toBe(true)
  })

  it('skips the frames gate when the manifest has no other frame', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ animations: ENEMY_A_ANIMATIONS })

    await cli(world, ['submit'])

    const saved = await readJson(join(world.privateFolder, 'submits', '1', 'result.json'))
    expect(saved).not.toHaveProperty('gateSlots')
    expect((saved.setGates as SavedGate[]).find(({ check }) => check === 'frames')?.verdict).toBe('skipped')
  })
})

describe('submit of a copy that passes', () => {
  it('fails, then passes, and then ends the run', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const high = { picture: 99, animation: 99, screenshot: 99, set: 99 }
    const facts = (await readJson(join(world.privateFolder, 'run.json'))) as unknown as RunFacts
    await writeFacts(world, { ...facts, thresholds: high })

    const first = await cli(world, ['submit'])
    expect(first.code).toBe(0)
    expect(lines(first.out).at(-1)).toBe('submit 1: fail')
    expect(first.out).toContain('judge 50.0')
    expect(first.out).not.toContain('from a file')
    expect(first.out).not.toContain('99')

    await writeFacts(world, facts)
    const second = await cli(world, ['submit'])
    expect(second.code).toBe(0)
    const rows = lines(second.out)
    expect(rows.at(-1)).toBe('submit 2: pass')
    expect(rows[0]).toMatch(/^player-ship {3}pass {2}judge 50\.0: fake note$/)
    expect(rows.join('\n')).toContain('set           judge 60.0: fake note')
    assertClean(world, first.out + second.out + first.err + second.err)

    for (const n of ['1', '2']) {
      expect(await readdir(join(world.privateFolder, 'submits', n))).toEqual(
        expect.arrayContaining(['set', 'result.json']),
      )
    }
    expect(lines(await readFile(join(world.privateFolder, 'submits.jsonl'), 'utf8'))).toHaveLength(2)

    const status = await cli(world, ['status'])
    expect(status.code).toBe(0)
    expect(lines(status.out)).toContain('ended: pass at submit 2')
    const again = await cli(world, ['submit'])
    expect(again.code).toBe(1)
    expect(again.err).toBe('submit: the run ended: pass.\n')
  })

  it(
    'uses the frozen picture when the live picture changes during the check',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld({ slots: ['player-ship'] })
      const live = join(world.copy, 'product', 'model', 'assets', 'player-ship.png')
      const frozen = sha256Of(await readFile(live))

      const result = await within(
        submit(world.run, {
          ...submitOptions(world),
          hold: async (point) => {
            if (point === 'frozen') {
              await writeFile(live, 'the designer changed this file')
            }
          },
        }),
        SUBMIT_WAIT_MS,
        'the submit',
      )

      expect(result.result).toBe('pass')
      expect(result.slots[0]).toMatchObject({ slot: 'player-ship', sha256: frozen, made: 'ok' })
      const saved = await readJson(join(world.privateFolder, 'submits', '1', 'result.json'))
      expect((saved.slots as { sha256: string }[])[0].sha256).toBe(frozen)
    },
  )
})

describe('the refusals of submit', () => {
  it('refuses a run with no thresholds and counts no submit', async () => {
    const world = await makeWorld({ thresholds: { picture: null, animation: null, screenshot: null, set: null } })

    const result = await cli(world, ['submit'])

    expect(result).toEqual({ code: 1, out: '', err: 'submit: the run has no thresholds.\n' })
    await expect(readdir(join(world.privateFolder, 'submits'))).rejects.toThrow()
    expect(await runStatus(world.run)).toMatchObject({ submits: 0 })
  })

  it('refuses a run with a null screenshot threshold and counts no submit', async () => {
    const world = await makeWorld({
      thresholds: { picture: PICTURE_LIMIT, animation: ANIMATION_LIMIT, screenshot: null, set: SET_LIMIT },
    })

    const result = await cli(world, ['submit'])

    expect(result).toEqual({ code: 1, out: '', err: 'submit: the run has no thresholds.\n' })
    expect(await runStatus(world.run)).toMatchObject({ submits: 0 })
  })

  it('refuses a gate set with a missing check before the freeze', async () => {
    const world = await makeWorld({ gates: {} })

    const result = await cli(world, ['submit'])

    expect(result).toEqual({
      code: 1,
      out: '',
      err: 'submit: the gate set of the run has no check: palette, body, setPalette, frames, growth, sizeSteady, series, seams, contrast, artifacts.lines.\n',
    })
    await expect(readdir(join(world.privateFolder, 'submits'))).rejects.toThrow()
    expect(await runStatus(world.run)).toMatchObject({ submits: 0 })
  })

  it('refuses with exit code 2 and counts no submit when the workbench stays busy', async () => {
    const world = await makeWorld({ agent: 'busy' })
    let now = Date.now()
    const clock = {
      now: () => now,
      sleep: (ms: number) => {
        now += ms
        return Promise.resolve()
      },
    }

    const result = await cli(world, ['submit'], { clock, quietMs: 1 })

    expect(result.code).toBe(2)
    expect(result.out).toBe('')
    expect(result.err).toMatch(/^submit: .*busy.*\n$/)
    await expect(readdir(join(world.privateFolder, 'submits'))).rejects.toThrow()
    expect(await runStatus(world.run)).toMatchObject({ submits: 0 })
  })
})

describe('the end of a run', () => {
  it('ends with the time', async () => {
    const world = await makeWorld({ startedAt: Date.now() - 100 * 60_000 })

    const status = await cli(world, ['status'])
    expect(lines(status.out)[0]).toBe('ended: time')
    expect(lines(status.out)).toContain('minutes left: 0')

    const result = await cli(world, ['submit'])
    expect(result).toEqual({ code: 1, out: '', err: 'submit: the run ended: time.\n' })
  })

  it('ends with the money when the cost plus the lowest price is more than the limit', async () => {
    const world = await makeWorld({ limits: { runUsd: 1 } })
    const lowest = await lowestPrice()
    expect(lowest).toBeGreaterThan(0)
    const line = (cost: number) =>
      `${JSON.stringify({ at: 'a', method: 'POST', path: '/v2/generate-image-v2', status: 200, cost })}\n`
    const gateway = join(world.privateFolder, 'gateway.jsonl')

    await writeFile(gateway, line(1 - lowest * 2))
    expect(await runStatus(world.run)).toMatchObject({ usdLeft: expect.closeTo(lowest * 2, 6) as number })
    expect((await runStatus(world.run)).ended).toBeUndefined()

    await writeFile(gateway, line(1 - lowest / 2))
    expect((await runStatus(world.run)).ended?.why).toBe('money')
    const result = await cli(world, ['submit'])
    expect(result).toEqual({ code: 1, out: '', err: 'submit: the run ended: money.\n' })
  })

  it('shows an open run', async () => {
    const world = await makeWorld()

    const status = await cli(world, ['status'])

    expect(status.code).toBe(0)
    expect(lines(status.out)).toEqual(['open', 'minutes left: 90', 'image money left: $10.00', 'submits: 0'])
  })

  it('ends with the safety stop of the model calls', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ limits: { modelCalls: 1 } })

    const result = await cli(world, ['submit'])

    expect(result.code).toBe(1)
    expect(result.out).toBe('')
    expect(result.err).toBe('submit: the judge could not run: The safety stop of the model calls is 1.\n')
    const record = join(world.privateFolder, 'submits', '1')
    const saved = await readJson(join(record, 'result.json'))
    expect(saved).toMatchObject({ n: 1, result: 'no-result', thresholds: { picture: PICTURE_LIMIT, set: SET_LIMIT } })
    expect(saved.slots).toEqual(
      await Promise.all(
        SLOT_NAMES.map(async (slot) => ({
          slot,
          sha256: sha256Of(await readFile(join(record, 'set', `${slot}.png`))),
        })),
      ),
    )
    expect(typeof saved.judge).toBe('string')
    expect(JSON.parse(lines(await readFile(join(world.privateFolder, 'submits.jsonl'), 'utf8'))[0])).toMatchObject({
      n: 1,
      result: 'no-result',
    })
    const state = await readJson(join(world.privateFolder, 'state.json'))
    expect(state.ended).toMatchObject({ why: 'model-calls', submit: 1 })

    const status = await cli(world, ['status'])
    expect(lines(status.out)[0]).toBe('ended: model-calls')
    const next = await cli(world, ['submit'])
    expect(next).toEqual({ code: 1, out: '', err: 'submit: the run ended: model-calls.\n' })
    assertClean(world, result.err + status.out)
  })
})

const failingClaude = async (world: World, exit: number, text: string): Promise<void> => {
  const script = join(world.base, 'failing-claude.sh')
  await writeFile(script, `#!/bin/sh\ncat >/dev/null\necho '${text}' >&2\nexit ${String(exit)}\n`, { mode: 0o755 })
  process.env.WISHEM_IMAGE_TRIAL_CLAUDE = script
}

describe('the notes of a submit and the criteria', () => {
  it('shows a note with a run of 5 words of the criteria with [removed]', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await writeFile(join(world.privateFolder, 'criteria.txt'), 'fake private alpha beta gamma delta epsilon')
    const queue = join(world.base, 'queue.txt')
    const answers = [
      JSON.stringify({ score: 80, notes: ['Soft edge. Fake private alpha beta gamma delta here.'] }),
      JSON.stringify({ score: 80, notes: ['The set is even.'] }),
    ]
    await writeFile(queue, `${answers.map((answer) => JSON.stringify(answer)).join('\n')}\n`)
    process.env.WISHEM_FAKE_CLAUDE_QUEUE = queue

    const result = await cli(world, ['submit'])

    expect(result.err).toBe('')
    expect(result.out).toContain('judge 80.0: Soft edge. [removed] here.')
    expect(result.out).not.toContain('alpha beta gamma delta')
  })
})

describe('the notes of a submit with the leak check off', () => {
  it('shows a note word for word', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ leakCheck: 'off' })
    await writeFile(join(world.privateFolder, 'criteria.txt'), 'fake private alpha beta gamma delta epsilon')
    const queue = join(world.base, 'queue.txt')
    const answers = [
      JSON.stringify({ score: 80, notes: ['Soft edge. Fake private alpha beta gamma delta here.'] }),
      JSON.stringify({ score: 80, notes: ['The set is even.'] }),
    ]
    await writeFile(queue, `${answers.map((answer) => JSON.stringify(answer)).join('\n')}\n`)
    process.env.WISHEM_FAKE_CLAUDE_QUEUE = queue

    const result = await cli(world, ['submit'])

    expect(result.err).toBe('')
    expect(result.out).toContain('judge 80.0: Soft edge. Fake private alpha beta gamma delta here.')
    expect(result.out).not.toContain('[removed]')
  })
})

describe('a slot file that is still the starting picture', () => {
  it('refuses the submit, names the slot, and counts nothing', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const facts = (await readJson(join(world.privateFolder, 'run.json'))) as unknown as RunFacts
    const slotPath = join(world.copy, 'product', 'model', 'assets', 'player-ship.png')
    await writeFacts(world, { ...facts, startSlots: { 'player-ship': sha256Of(await readFile(slotPath)) } })
    const queue = join(world.base, 'queue.txt')
    await writeFile(queue, '')
    process.env.WISHEM_FAKE_CLAUDE_QUEUE = queue

    const refused = await cli(world, ['submit'])

    expect(refused.code).not.toBe(0)
    expect(refused.err).toContain('player-ship')
    expect(refused.err).toContain('still the starting picture')
    expect(refused.err).toContain('Make the slot asset itself produce the picture')
    expect(refused.err).not.toContain('enemy-a')
    await expect(readdir(join(world.privateFolder, 'submits'))).rejects.toThrow()
    expect(await runStatus(world.run)).toMatchObject({ submits: 0 })

    await writeFile(slotPath, goodPicture(16, 16))
    const accepted = await cli(world, ['submit'])

    expect(accepted.err).not.toContain('starting picture')
    expect(await runStatus(world.run)).toMatchObject({ submits: 1 })
  })
})

describe('the output of a judge that cannot run', () => {
  it(
    'prints a fixed text for a failed model command and keeps the run open',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const leak = `${join(world.privateFolder, 'criteria.txt')} ${CRITERIA_TEXT.toUpperCase()} ${String(PICTURE_LIMIT)}`
      await failingClaude(world, 1, leak)

      const result = await cli(world, ['submit'])

      expect(result).toEqual({
        code: 1,
        out: '',
        err: 'submit: the judge could not run: 0 of 1 samples are valid. The model command failed.\n',
      })
      assertClean(world, result.err)
      expect(result.err).not.toContain(world.run)
      expect(result.err.toLowerCase()).not.toContain('criteria')
      const record = join(world.privateFolder, 'submits', '1')
      const saved = await readJson(join(record, 'result.json'))
      expect(saved.result).toBe('no-result')
      expect(JSON.stringify(saved)).toContain('samples are valid')
      expect(lines(await readFile(join(world.privateFolder, 'submits.jsonl'), 'utf8')).at(-1)).toContain(
        'submit 1: no-result',
      )
      const status = await cli(world, ['status'])
      expect(lines(status.out)[0]).toBe('open')
      expect(lines(status.out)).toContain('submits: 1')
      const next = await cli(world, ['submit'])
      expect(next.err).not.toContain('the run ended')
    },
  )

  it(
    'prints a fixed text for a refusal of the model command and keeps the run open',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      await failingClaude(world, 3, `${join(world.privateFolder, 'criteria.txt')} leaked`)

      const result = await cli(world, ['submit'])

      expect(result).toEqual({
        code: 1,
        out: '',
        err: 'submit: the judge could not run: The model command refused the ask.\n',
      })
      const state = await readJson(join(world.privateFolder, 'state.json'))
      expect(state.ended).toBeUndefined()
      expect((await readJson(join(world.privateFolder, 'submits', '1', 'result.json'))).result).toBe('no-result')
      const status = await cli(world, ['status'])
      expect(lines(status.out)[0]).toBe('open')
    },
  )
})

describe('designerProblem', () => {
  it.each([
    ['2 of 3 samples are valid.', '2 of 3 samples are valid.'],
    [
      '1 of 3 samples are valid. The model command did not answer in 120 seconds.',
      '1 of 3 samples are valid. The model command did not answer in 120 seconds.',
    ],
    [
      '0 of 3 samples are valid. The model command failed: /x/private/run.json at y',
      '0 of 3 samples are valid. The model command failed.',
    ],
    ['odd /x/private', 'The judge gave no valid result.'],
  ])('filters %j', (problem, expected) => {
    expect(designerProblem(problem)).toBe(expected)
  })
})

describe('the lock of submit', () => {
  const manual = () => {
    let now = Date.now()
    return {
      now: () => now,
      sleep: (ms: number) => {
        now += ms
        return Promise.resolve()
      },
    }
  }

  it('lets a second submit wait for 60 s of its clock and then end', async () => {
    const world = await makeWorld({ startedAt: Date.now() - 100 * 60_000 })
    let release: () => void = () => undefined
    let locked: () => void = () => undefined
    const hasLock = new Promise<void>((resolve) => {
      locked = resolve
    })
    const first = submit(world.run, {
      ...submitOptions(world),
      hold: async (point) => {
        if (point === 'locked') {
          locked()
          await new Promise<void>((resolve) => {
            release = resolve
          })
        }
      },
    })
    await within(hasLock, SUBMIT_WAIT_MS, 'the first lock')

    const second = await cli(world, ['submit'], { clock: manual() })
    release()
    await expect(first).rejects.toThrow('the run ended: time.')

    expect(second).toEqual({ code: 1, out: '', err: 'submit: a submit runs.\n' })
    await expect(readFile(join(world.privateFolder, 'submit.lock'), 'utf8')).rejects.toThrow()
  })

  it('takes the lock of a process that is gone', async () => {
    const world = await makeWorld({ startedAt: Date.now() - 100 * 60_000 })
    await writeFile(join(world.privateFolder, 'submit.lock'), '2147483646\n')

    const result = await cli(world, ['submit'], { clock: manual() })

    expect(result).toEqual({ code: 1, out: '', err: 'submit: the run ended: time.\n' })
  })
})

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

describe('submit with the animation judge and the screenshot judge', () => {
  it('has 35 slots in the full list', () => {
    expect(FULL_NAMES).toHaveLength(35)
  })

  it(
    'scores each animation of a run of the animation frames and records the judges',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const frames = FULL_ANIMATIONS.flatMap(({ frames: one }) => one)
      const world = await makeWorld({
        slots: frames,
        manifestSlots: FULL_NAMES,
        animations: FULL_ANIMATIONS,
        floor: FLOOR,
        leakCheck: 'off',
      })

      const result = await cli(world, ['submit'])

      expect(result.err).toBe('')
      expect(result.code).toBe(0)
      const rows = lines(result.out)
      expect(rows.find((one) => one.startsWith('explosion '))).toMatch(/ {2}animation 80\.0: fake note$/)
      expect(rows.find((one) => one.startsWith('enemy-a '))).toContain('animation 80.0: fake note')
      expect(rows.find((one) => one.startsWith('enemy-a-2'))).not.toContain('animation')
      const screenshot = rows.findIndex((one) => one.startsWith('screenshot'))
      expect(rows[screenshot]).toBe('screenshot    advisory  judge 50.0: fake note')
      expect(rows[screenshot + 1]).toMatch(/^set {11}/)
      assertClean(world, result.out + result.err)
      const saved = await readJson(join(world.privateFolder, 'submits', '1', 'result.json'))
      expect((saved.animations as { name: string }[]).map(({ name }) => name)).toEqual([
        'enemy-a',
        'enemy-b',
        'enemy-c',
        'explosion',
      ])
      expect(saved.screenshot).toMatchObject({ advisory: true, judge: { score: 50 } })
      expect(saved.thresholds).toEqual({
        picture: PICTURE_LIMIT,
        animation: ANIMATION_LIMIT,
        screenshot: SCREENSHOT_LIMIT,
        set: SET_LIMIT,
      })
      expect(String(saved.judge)).toMatch(/^j3\//)
    },
  )

  it(
    'freezes 35 files, judges no animation, and gives an advisory screenshot to a dry run',
    {
      timeout: TEST_TIMEOUT_MS,
    },
    async () => {
      const world = await makeWorld({
        slots: SLOT_NAMES,
        manifestSlots: FULL_NAMES,
        animations: FULL_ANIMATIONS,
        floor: FLOOR,
      })

      const result = await cli(world, ['submit'])

      expect(result.err).toBe('')
      expect(result.code).toBe(0)
      const record = join(world.privateFolder, 'submits', '1')
      expect((await readdir(join(record, 'set'))).filter((name) => name.endsWith('.png'))).toHaveLength(35)
      const rows = lines(result.out)
      expect(rows.find((one) => one.startsWith('enemy-a '))).not.toContain('animation')
      expect(rows.find((one) => one.startsWith('screenshot'))).toBe('screenshot    advisory  judge 50.0: fake note')
      expect(rows.at(-1)).toBe('submit 1: pass')
      const saved = await readJson(join(record, 'result.json'))
      expect(saved.animations).toEqual([])
      expect(saved.screenshot).toMatchObject({ advisory: true })
    },
  )
})

describe('the text of a result', () => {
  const verdict = (pass: boolean, reason = '', measures: Record<string, number> = {}) => ({ pass, reason, measures })
  const judge = (score: number, notes: string[], held = false) => ({
    score,
    notes,
    held,
    refused: held ? 1 : 0,
    tokens: 1,
    judge: 'j',
    rawRefused: held ? [['secret note']] : [],
  })
  const base = (): SubmitResult => ({
    n: 3,
    at: 'now',
    slots: [
      {
        slot: 'enemy-shot',
        sha256: 'a',
        gates: [
          { check: 'size', verdict: verdict(true) },
          {
            check: 'alpha',
            verdict: verdict(false, '1 pixel is not fully transparent or fully opaque.', { partial: 1 }),
          },
        ],
        made: 'ok',
        judge: judge(70.04, ['The shape is clear.', 'The outline is neat.']),
        pass: false,
      },
      {
        slot: 'enemy-b',
        sha256: 'b',
        gates: [],
        made: 'ok',
        judge: judge(61, ['secret note'], true),
        pass: true,
      },
    ],
    set: judge(66, ['enemy-b does not match the others.']),
    criteriaReachable: ['workbench/scripts/Wish.ts'],
    setGates: [{ check: 'seams', verdict: 'skipped' }],
    thresholds: { picture: 77.7, animation: 55.5, screenshot: 44.4, set: 66.6 },
    animations: [],
    result: 'fail',
    judge: 'j',
  })

  it('names the failed gate, the score, and the checked notes', () => {
    const rows = formatResult(base())

    expect(rows[0]).toBe(
      'enemy-shot    fail  alpha: 1 pixel is not fully transparent or fully opaque. (measured: partial 1)  judge 70.0: The shape is clear. | The outline is neat.',
    )
    expect(rows.at(-2)).toBe('set           judge 66.0: enemy-b does not match the others.')
    expect(rows.at(-1)).toBe('submit 3: fail')
  })

  it('gives the gate name, the slot, and each measured value of a failed gate', () => {
    const result = base()
    const rows = formatResult({
      ...result,
      slots: [
        {
          ...result.slots[0],
          gates: [
            { check: 'palette', verdict: verdict(false, 'The picture has 30 colours, more than 24.', { colours: 30 }) },
          ],
        },
      ],
    })

    expect(rows[0]).toContain(
      'enemy-shot    fail  palette: The picture has 30 colours, more than 24. (measured: colours 30)',
    )
  })

  it('shows a held note without the note', () => {
    const rows = formatResult(base())

    expect(rows[1]).toBe('enemy-b       pass  judge 61.0: The notes were held back.')
    const text = rows.join('\n')
    expect(text).not.toContain('secret note')
    expect(text).not.toContain('77.7')
    expect(text).not.toContain('66.6')
    expect(text).not.toContain('Wish.ts')
  })

  it('shows a failed advisory gate with the word advisory and keeps the slot pass', () => {
    const result = base()
    const rows = formatResult({
      ...result,
      slots: [{ ...result.slots[1], slot: 'enemy-a' }],
      setGates: [
        { check: 'frames', on: 'enemy-a', verdict: verdict(false, 'enemy-a-3 differs in 0%.'), advisory: true },
      ],
    })

    expect(rows[0]).toBe(
      'enemy-a       pass  frames (advisory): enemy-a-3 differs in 0%.  judge 61.0: The notes were held back.',
    )
  })

  it('puts a failed seams gate with no on on the line set', () => {
    const result = base()
    const rows = formatResult({
      ...result,
      setGates: [
        { check: 'seams', verdict: verdict(false, 'The seam is 4.12 times the steps.', { ratio: 4.12, pairs: 31 }) },
      ],
    })

    expect(rows.at(-2)).toBe(
      'set           seams: The seam is 4.12 times the steps. (measured: ratio 4.12, pairs 31)  judge 66.0: enemy-b does not match the others.',
    )
    expect(rows[1]).toBe('enemy-b       pass  judge 61.0: The notes were held back.')
  })

  it('puts a failed frames gate on the line of its on slot', () => {
    const result = base()
    const rows = formatResult({
      ...result,
      setGates: [
        {
          check: 'frames',
          on: 'enemy-b',
          verdict: verdict(false, 'enemy-b-2 differs in 2.4%.', { 'differ.enemy-b-2': 2.4 }),
        },
      ],
    })

    expect(rows[1]).toBe(
      'enemy-b       fail  frames: enemy-b-2 differs in 2.4%. (measured: differ.enemy-b-2 2.4)  judge 61.0: The notes were held back.',
    )
    expect(rows.at(-2)).toBe('set           judge 66.0: enemy-b does not match the others.')
  })

  it('puts a failed set gate of a slot that is not in the run on the line set', () => {
    const result = base()
    const rows = formatResult({
      ...result,
      setGates: [
        { check: 'frames', on: 'enemy-c', verdict: verdict(false, 'enemy-c-2 differs in 0%.'), advisory: true },
      ],
    })

    expect(rows.at(-2)).toBe(
      'set           frames (advisory): enemy-c-2 differs in 0%.  judge 66.0: enemy-b does not match the others.',
    )
    expect(rows.join('\n')).not.toContain('enemy-c  ')
  })

  it('puts the animation score at the end of the line of its first frame, and fails the line below the threshold', () => {
    const result = base()
    const rows = formatResult({
      ...result,
      slots: [{ ...result.slots[1], slot: 'enemy-a' }],
      animations: [{ name: 'enemy-a', judge: judge(58.5, ['c.png is a different creature.']), pass: false }],
    })

    expect(rows[0]).toBe(
      'enemy-a       fail  judge 61.0: The notes were held back.  animation 58.5: c.png is a different creature.',
    )
  })

  it('keeps the line pass for an animation that passes', () => {
    const result = base()
    const rows = formatResult({
      ...result,
      slots: [{ ...result.slots[1], slot: 'explosion' }],
      animations: [{ name: 'explosion', judge: judge(69.2, []), pass: true }],
    })

    expect(rows[0]).toBe('explosion     pass  judge 61.0: The notes were held back.  animation 69.2')
  })

  it('prints the line screenshot after the slot lines and before the line set', () => {
    const result = base()
    const failed = formatResult({
      ...result,
      screenshot: { judge: judge(61, ['The enemies are hard to see.']), pass: false },
    })
    expect(failed.slice(-3)).toEqual([
      'screenshot    fail  judge 61.0: The enemies are hard to see.',
      'set           judge 66.0: enemy-b does not match the others.',
      'submit 3: fail',
    ])
    expect(formatResult({ ...result, screenshot: { judge: judge(72, []), pass: true } }).at(-3)).toBe(
      'screenshot    pass  judge 72.0',
    )
    expect(formatResult({ ...result, screenshot: { judge: judge(40, []), pass: false, advisory: true } }).at(-3)).toBe(
      'screenshot    advisory  judge 40.0',
    )
  })

  it('prints no screenshot line when the result has none', () => {
    expect(formatResult(base()).join('\n')).not.toContain('screenshot')
  })
})

describe('submit of a copy with a broken model file', () => {
  it('writes a no-result record for the counted submit', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await writeFile(join(world.copy, 'product', 'model', 'asset-files.json'), '{')

    await expect(within(submit(world.run, submitOptions(world)), SUBMIT_WAIT_MS, 'the submit')).rejects.toThrow()

    const saved = await readJson(join(world.privateFolder, 'submits', '1', 'result.json'))
    expect(saved.result).toBe('no-result')
    expect(
      lines(await readFile(join(world.privateFolder, 'submits.jsonl'), 'utf8')).map(
        (line) => JSON.parse(line) as unknown,
      ),
    ).toEqual([expect.objectContaining({ n: 1, result: 'no-result', line: 'submit 1: no-result' })])
  })
})

describe('submit with the cache of the judge', () => {
  const startedCalls = async (world: World): Promise<number> =>
    lines(await readFile(join(world.privateFolder, 'model.jsonl'), 'utf8')).filter(
      (line) => (JSON.parse(line) as { status: string }).status === 'started',
    ).length

  const slotJudges = async (world: World, n: number) =>
    (
      (await readJson(join(world.privateFolder, 'submits', String(n), 'result.json'))).slots as {
        slot: string
        judge?: { cached?: true; tokens: number }
      }[]
    ).map((one) => ({ slot: one.slot, cached: one.judge?.cached }))

  it('judges again only the slot with a new picture in the next submit', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const high = { picture: 99, animation: 99, screenshot: 99, set: 99 }
    const facts = (await readJson(join(world.privateFolder, 'run.json'))) as unknown as RunFacts
    await writeFacts(world, { ...facts, thresholds: high })

    await cli(world, ['submit'])
    // 2 pictures, the screenshot, and the set
    expect(await startedCalls(world)).toBe(4)
    expect(await slotJudges(world, 1)).toEqual([
      { slot: 'player-ship', cached: undefined },
      { slot: 'enemy-a', cached: undefined },
    ])

    await cli(world, ['submit'])
    expect(await startedCalls(world)).toBe(4 + 2)
    expect(await slotJudges(world, 2)).toEqual([
      { slot: 'player-ship', cached: true },
      { slot: 'enemy-a', cached: true },
    ])

    await writeFile(
      join(world.copy, slotFile('player-ship')),
      picture(8, 8, (x) => (x < 4 ? BLUE : RED)),
    )
    await cli(world, ['submit'])
    expect(await startedCalls(world)).toBe(4 + 2 + 3)
    expect(await slotJudges(world, 3)).toEqual([
      { slot: 'player-ship', cached: undefined },
      { slot: 'enemy-a', cached: true },
    ])

    await writeFile(join(world.privateFolder, 'criteria.txt'), `${CRITERIA_TEXT} changed`)
    await cli(world, ['submit'])
    expect(await startedCalls(world)).toBe(4 + 2 + 3 + 4)
    expect((await slotJudges(world, 4)).map((one) => one.cached)).toEqual([undefined, undefined])
  })
})
