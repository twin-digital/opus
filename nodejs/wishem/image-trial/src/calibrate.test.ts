// @vitest-environment node
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePng } from '@thrashplay/wishem-art-judge'
import type { AssetSlots } from '@thrashplay/wishem-trial-game'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { calibrate, formatCalibration, type Calibration } from './calibrate.js'
import { runCli } from './cli.js'
import type { RunFacts } from './run.js'

const FLOOR_TILES = { '.': 'floor-base', ':': 'floor-base-2', p: 'floor-patch', q: 'floor-patch-2' }
const FRAMES = (name: string, count: number): string[] => [
  name,
  ...Array.from({ length: count - 1 }, (_, i) => `${name}-${String(i + 2)}`),
]
const MANIFEST: AssetSlots = {
  slots: [
    ...['enemy-a', 'enemy-a-2', 'explosion', 'explosion-2', 'explosion-3'].map((name) => ({
      name,
      width: 8,
      height: 8,
      description: '',
    })),
    ...Object.values(FLOOR_TILES).map((name) => ({ name, width: 4, height: 4, description: '' })),
  ],
  animations: [
    { name: 'enemy-a', frames: FRAMES('enemy-a', 2), loop: true, frameTicks: null },
    { name: 'explosion', frames: FRAMES('explosion', 3), loop: false, frameTicks: 2 },
  ],
  floor: {
    tile: 4,
    columns: 2,
    rows: 2,
    patch: { column: 1, row: 0, size: 1 },
    tiles: FLOOR_TILES,
    layout: ['.:', 'pq'],
  },
}

vi.mock('@thrashplay/wishem-trial-game', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@thrashplay/wishem-trial-game')>()),
  readAssetSlots: () => Promise.resolve(MANIFEST),
}))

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
  thresholds: { picture: null, animation: null, screenshot: null, set: null },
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

type Pictures = Readonly<Record<string, Uint8Array>>
type Labels = Partial<Record<'good' | 'middle' | 'bad', readonly string[] | Pictures>>

interface World {
  base: string
  run: string
  pictures: string
}

const picturesOf = (names: readonly string[] | Pictures): [string, Uint8Array][] =>
  Array.isArray(names) ?
    (names as readonly string[]).map((one): [string, Uint8Array] => [one, picture()])
  : Object.entries(names as Pictures)

const makeWorld = async (labels: Labels, facts: Partial<RunFacts> = {}, keep = false): Promise<World> => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-calibrate-'))
  if (!keep) {
    folders.push(base)
  }
  const run = join(base, 'cal')
  const pictures = join(base, 'pictures')
  await mkdir(join(run, 'private'), { recursive: true, mode: 0o700 })
  await writeFile(join(run, 'private', 'run.json'), JSON.stringify({ ...FACTS, ...facts, project: join(base, 'copy') }))
  await writeFile(join(run, 'private', 'criteria.txt'), CRITERIA_TEXT)
  for (const [label, names] of Object.entries(labels)) {
    await mkdir(join(pictures, label), { recursive: true })
    for (const [name, bytes] of picturesOf(names)) {
      await writeFile(join(pictures, label, `${name}.png`), bytes)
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
    await answer(world, [80, 90, 75, 85, 55, 70, 65, 60, 10])

    const done = await within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')

    expect(done.picture).toBe(75)
    expect(done.set).toBe(72.5)
    expect(done.screenshot).toBe(70)
    expect(done.animation).toBeNull()
    expect(done.labels.good).toEqual({ mean: 85, low: 80, high: 90, set: 85, screenshot: 75 })
    expect(done.labels.middle).toEqual({ mean: 62.5, low: 55, high: 70, set: 60, screenshot: 65 })
    expect(done.labels.bad).toEqual({ mean: 10, low: 10, high: 10 })
    const saved = JSON.parse(await readFile(join(world.run, 'private', 'calibration.json'), 'utf8')) as Record<
      string,
      unknown
    >
    expect(saved).toMatchObject({ picture: 75, set: 72.5 })
    const facts = JSON.parse(await readFile(join(world.run, 'private', 'run.json'), 'utf8')) as RunFacts
    expect(facts.thresholds).toEqual({ picture: null, animation: null, screenshot: null, set: null })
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
    await answer(world, [80, 90, 75, 85, 60, 10])

    const done = await within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')

    expect(done.set).toBeNull()
    expect(done.screenshot).toBeNull()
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

type Colour = readonly [number, number, number, number]
type Cell = readonly [number, number]

const WHITE: Colour = [255, 255, 255, 255]
const BLACK: Colour = [0, 0, 0, 255]
const RED: Colour = [255, 0, 0, 255]
const BLUE: Colour = [0, 0, 255, 255]

const draw = (size: number, cells: readonly (readonly [number, number, Colour])[]): Uint8Array => {
  const data = new Uint8Array(size * size * 4)
  for (const [x, y, colour] of cells) {
    data.set(colour, (y * size + x) * 4)
  }
  return writePng({ width: size, height: size, data })
}

const square = (x0: number, y0: number, n: number): Cell[] =>
  Array.from({ length: n * n }, (_, i): Cell => [x0 + (i % n), y0 + Math.floor(i / n)])

const tile = (colour: Colour): Uint8Array =>
  draw(
    4,
    square(0, 0, 4).map(([x, y]) => [x, y, colour]),
  )

const burst = (n: number): Uint8Array =>
  draw(
    8,
    square(0, 0, n).map(([x, y]) => [x, y, WHITE]),
  )

const painted = (n: number, cells: readonly Cell[]): Uint8Array =>
  draw(8, [
    ...square(0, 0, n).map(([x, y]): [number, number, Colour] => [x, y, WHITE]),
    ...cells.map(([x, y]): [number, number, Colour] => [x, y, RED]),
  ])

/**
 * A body of 4 x 4 pixels at (2, 2) without the cells of `drop`, the cells of `paint` in their colour, and the lone
 * pixels `lone`.
 */
const enemy = (o: {
  drop?: readonly Cell[]
  paint?: readonly (readonly [number, number, Colour])[]
  lone: readonly Cell[]
}) => {
  const same = (a: Cell, b: Cell): boolean => a[0] === b[0] && a[1] === b[1]
  const body = square(2, 2, 4).filter((cell) => !(o.drop ?? []).some((gone) => same(gone, cell)))
  return draw(8, [
    ...body.map(([x, y]): [number, number, Colour] => [x, y, WHITE]),
    ...o.lone.map(([x, y]): [number, number, Colour] => [x, y, WHITE]),
    ...(o.paint ?? []),
  ])
}

const range = (low: number, high: number) => ({ low, high })

describe('the gate settings of calibrate', () => {
  let world: World
  let before: string
  let done: Awaited<ReturnType<typeof calibrate>>

  beforeAll(async () => {
    const floor = (patch: Colour): Pictures => ({
      'floor-base': tile(BLACK),
      'floor-base-2': tile(BLACK),
      'floor-patch': tile(patch),
      'floor-patch-2': tile(BLACK),
    })
    world = await makeWorld(
      {
        good: {
          'enemy-a': enemy({ lone: [[7, 7]] }),
          'enemy-a-2': enemy({
            drop: [
              [2, 2],
              [3, 2],
              [4, 2],
            ],
            lone: [[7, 7]],
          }),
          explosion: burst(3),
          'explosion-2': burst(4),
          'explosion-3': painted(5, [
            [0, 0],
            [1, 0],
            [2, 0],
            [3, 0],
          ]),
          ...floor(BLACK),
        },
        middle: {
          'enemy-a': enemy({ lone: [[7, 7]] }),
          'enemy-a-2': enemy({ drop: [[2, 2]], lone: [[7, 7]] }),
          explosion: burst(3),
          'explosion-2': burst(4),
          ...floor(WHITE),
        },
        bad: {
          'enemy-a': enemy({ lone: [[7, 7]] }),
          'enemy-a-2': enemy({
            paint: [
              [2, 2, RED],
              [3, 2, BLUE],
            ],
            lone: [
              [7, 7],
              [0, 7],
            ],
          }),
        },
      },
      { slots: 'all' },
      true,
    )
    before = await readFile(join(world.run, 'private', 'run.json'), 'utf8')
    done = await within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')
  }, TEST_TIMEOUT_MS)

  afterAll(async () => {
    await rm(world.base, { recursive: true, force: true })
  })

  it('writes the lowest and the highest value of each label to calibration.json', async () => {
    const saved = JSON.parse(await readFile(join(world.run, 'private', 'calibration.json'), 'utf8')) as {
      gates: Record<string, unknown>
    }

    expect(Object.keys(saved.gates)).toEqual([
      'palette.colours',
      'body.share',
      'setPalette.colours',
      'frames.differMin',
      'frames.differMax',
      'growth.grow',
      'series.keep2Min',
      'series.keep2Max',
      'series.keep3Min',
      'series.keep3Max',
      'seams.ratio',
      'contrast.lightness',
    ])
    expect(saved.gates['palette.colours']).toEqual({
      good: range(1, 2),
      middle: range(1, 1),
      bad: range(1, 3),
      proposed: 2,
    })
    expect(saved.gates['body.share']).toEqual({
      good: range(92.86, 94.12),
      middle: range(93.75, 94.12),
      bad: range(88.89, 94.12),
      proposed: 92.8,
    })
    expect(saved.gates['setPalette.colours']).toEqual({ good: range(3, 3), middle: null, bad: null, proposed: 3 })
    expect(saved.gates['frames.differMax']).toEqual({
      good: range(4.69, 20.31),
      middle: range(1.56, 1.56),
      bad: range(4.69, 4.69),
      proposed: 20.4,
    })
    expect(saved.gates['growth.grow']).toEqual({ good: range(56.25, 77.77), middle: null, bad: null, proposed: 56.2 })
    expect(saved.gates['series.keep2Min']).toEqual({ good: null, middle: null, bad: null, proposed: null })
    expect(saved.gates['seams.ratio']).toEqual({ good: range(0, 0), middle: range(255, 255), bad: null, proposed: 0 })
    expect(saved.gates['contrast.lightness']).toEqual({
      good: range(94.05, 100),
      middle: range(0, 0),
      bad: null,
      proposed: 94,
    })
    expect(done.gates).toEqual(saved.gates)
  })

  it('proposes a lower limit rounded down to one decimal', () => {
    const lines = formatCalibration(done)

    expect(lines).toContain(
      'gate frames.differMin: good 4.69 to 20.31, middle 1.56 to 1.56, bad 4.69 to 4.69, proposed 4.6',
    )
    expect(lines).toContain('gate growth.grow: good 56.25 to 77.77, middle no value, bad no value, proposed 56.2')
    expect(lines).toContain(
      'gate body.share: good 92.86 to 94.12, middle 93.75 to 94.12, bad 88.89 to 94.12, proposed 92.8',
    )
  })

  it('proposes an upper limit rounded up to one decimal', () => {
    const lines = formatCalibration(done)

    expect(lines).toContain(
      'gate frames.differMax: good 4.69 to 20.31, middle 1.56 to 1.56, bad 4.69 to 4.69, proposed 20.4',
    )
    expect(lines).toContain('gate seams.ratio: good 0 to 0, middle 255 to 255, bad no value, proposed 0')
  })

  it('prints a line for each setting, in the order of the table, before the last line', () => {
    const lines = formatCalibration(done)

    expect(lines.slice(0, 3).map((line) => line.split(' ')[0])).toEqual(['good', 'middle', 'bad'])
    expect(lines.slice(3, -1).map((line) => /^gate (\S+):/.exec(line)?.[1])).toEqual(Object.keys(done.gates))
    expect(lines.at(-1)).toMatch(/: the owner approves the thresholds$/)
    expect(lines).toContain('gate series.keep3Max: good no value, middle no value, bad no value, proposed none')
  })

  it('writes no setting into the configuration of the run', async () => {
    expect(await readFile(join(world.run, 'private', 'run.json'), 'utf8')).toBe(before)
  })
})

describe('the animations and the screenshot of calibrate', () => {
  const ALL = [
    'enemy-a',
    'enemy-a-2',
    'explosion',
    'explosion-2',
    'explosion-3',
    'floor-base',
    'floor-base-2',
    'floor-patch',
    'floor-patch-2',
  ]
  // The 9 picture scores of a full label, then 2 animation scores, the screenshot score, and the set score.
  const full = (low: number, high: number, animations: [number, number], screenshot: number, set: number) => [
    low,
    high,
    ...Array.from({ length: 7 }, () => (low + high) / 2),
    ...animations,
    screenshot,
    set,
  ]
  const FRAME_FILES = ['animation-enemy-a.png', 'animation-explosion.png']
  const SHEET_FILES = ['sheet.png', 'sheet-2x.png', ...FRAME_FILES, 'screenshot.png']

  it('proposes the thresholds of the animations and the screenshot', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ good: ALL, middle: ALL, bad: ALL }, { slots: 'all' })
    await answer(world, [
      ...full(80, 90, [70, 82], 80, 85),
      ...full(55, 70, [50, 62], 64, 60),
      ...full(10, 35.5, [12, 30.5], 20, 15),
    ])

    const done = await within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')

    expect(done.picture).toBe(75)
    expect(done.animation).toBe(66)
    expect(done.screenshot).toBe(72)
    expect(done.set).toBe(72.5)
    expect(done.labels.good).toMatchObject({ animation: { low: 70, high: 82 }, screenshot: 80, set: 85 })
    expect(done.labels.middle).toMatchObject({ animation: { low: 50, high: 62 }, screenshot: 64, set: 60 })
    expect(done.labels.bad).toMatchObject({ animation: { low: 12, high: 30.5 }, screenshot: 20 })
    const lines = formatCalibration(done).map((line) => line.split(/\s+/).join(' '))
    expect(lines[0]).toMatch(/ set 85\.0 animation 70\.0 to 82\.0 screenshot 80\.0$/)
    expect(lines[1]).toMatch(/ set 60\.0 animation 50\.0 to 62\.0 screenshot 64\.0$/)
    expect(lines[2]).toMatch(/ set 15\.0 animation 12\.0 to 30\.5 screenshot 20\.0$/)
    expect(lines.at(-1)).toBe(
      'picture threshold 75.0, animation threshold 66.0, screenshot threshold 72.0, set threshold 72.5: the owner approves the thresholds',
    )
    const saved = JSON.parse(await readFile(join(world.run, 'private', 'calibration.json'), 'utf8')) as Calibration
    expect(saved).toMatchObject({ animation: 66, screenshot: 72, set: 72.5 })
    const facts = JSON.parse(await readFile(join(world.run, 'private', 'run.json'), 'utf8')) as RunFacts
    expect(facts.thresholds).toEqual({ picture: null, animation: null, screenshot: null, set: null })
  })

  it('writes the contact sheets of each label', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ good: ALL, middle: ALL, bad: ALL }, { slots: 'all' })
    await answer(world, [
      ...full(80, 90, [70, 82], 80, 85),
      ...full(55, 70, [50, 62], 64, 60),
      ...full(10, 35.5, [12, 30.5], 20, 15),
    ])

    await within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')

    for (const label of ['good', 'middle', 'bad']) {
      const folder = join(world.run, 'private', 'calibration', label)
      expect((await readdir(folder)).sort()).toEqual([...SHEET_FILES].sort())
      for (const name of SHEET_FILES) {
        expect((await stat(join(folder, name))).mode & 0o777).toBe(0o600)
      }
    }
  })

  it(
    'gives no screenshot threshold and no set threshold without a full set',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld({ good: ALL, middle: ['enemy-a', 'enemy-a-2'], bad: ALL }, { slots: 'all' })
      await answer(world, [...full(80, 90, [70, 82], 80, 85), 55, 70, 62, ...full(10, 35.5, [12, 30.5], 20, 15)])

      const done = await within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')

      expect(done.labels.middle.screenshot).toBeUndefined()
      expect(done.labels.middle.set).toBeUndefined()
      expect(done.labels.middle.animation).toEqual({ low: 62, high: 62 })
      expect(done.animation).toBe(66)
      const lines = formatCalibration(done)
      expect(lines.at(-1)).toBe(
        'picture threshold 75.0, animation threshold 66.0, no screenshot threshold, no set threshold: the owner approves the thresholds',
      )
    },
  )

  it('gives no animation threshold when a label has no full animation', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ good: ALL, middle: ['enemy-a', 'explosion'], bad: ALL }, { slots: 'all' })
    await answer(world, [...full(80, 90, [70, 82], 80, 85), 55, 70, ...full(10, 35.5, [12, 30.5], 20, 15)])

    const done = await within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')

    expect(done.animation).toBeNull()
    expect(done.labels.middle.animation).toBeUndefined()
    const lines = formatCalibration(done)
    expect(lines[1]).not.toContain('animation')
    expect(lines.at(-1)).toBe(
      'picture threshold 75.0, no animation threshold, no screenshot threshold, no set threshold: the owner approves the thresholds',
    )
  })
})

describe('the growth steps of calibrate', () => {
  const bar = (width: number, height: number): Uint8Array =>
    draw(
      8,
      Array.from({ length: width * height }, (_, i): [number, number, Colour] => [
        i % width,
        Math.floor(i / width),
        WHITE,
      ]),
    )
  const frames = (...sizes: (readonly [number, number])[]): Pictures =>
    Object.fromEntries(
      sizes.map(([width, height], i) => [i === 0 ? 'explosion' : `explosion-${String(i + 1)}`, bar(width, height)]),
    )

  it('rounds a growth step down to two decimals and keeps an exact step', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld(
      {
        good: frames([7, 1], [8, 1], [8, 2]),
        middle: frames([5, 1], [6, 1], [6, 2]),
        bad: frames([1, 1], [2, 1], [2, 2]),
      },
      { slots: 'all' },
    )

    const done = await within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')

    const saved = JSON.parse(await readFile(join(world.run, 'private', 'calibration.json'), 'utf8')) as {
      gates: Record<string, unknown>
    }
    expect(saved.gates['growth.grow']).toEqual({
      good: range(14.28, 100),
      middle: range(20, 100),
      bad: range(100, 100),
      proposed: 14.2,
    })
    expect(formatCalibration(done)).toContain(
      'gate growth.grow: good 14.28 to 100, middle 20 to 100, bad 100 to 100, proposed 14.2',
    )
  })
})

describe('the gate settings of a label with no full set', () => {
  it('gives no value to the gates of the animation with a missing frame', { timeout: TEST_TIMEOUT_MS }, async () => {
    const some = { explosion: burst(3), 'explosion-2': burst(4) }
    const world = await makeWorld({ good: some, middle: some, bad: some }, { slots: 'all' })

    const done = await within(calibrate(world.run, world.pictures), WAIT_MS, 'the calibration')

    const lines = formatCalibration(done)
    for (const setting of ['frames.differMin', 'frames.differMax', 'growth.grow']) {
      expect(lines).toContain(`gate ${setting}: good no value, middle no value, bad no value, proposed none`)
    }
    expect(done.gates['frames.differMin']).toEqual({ good: null, middle: null, bad: null, proposed: null })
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
    await answer(world, [80, 90, 75, 85, 55, 70, 65, 60, 10])
    const { out, io } = capture()

    const code = await within(runCli(['calibrate', world.run, '--pictures', world.pictures], { io }), WAIT_MS, 'cli')

    expect(code).toBe(0)
    const lines = out.join('').trimEnd().split('\n')
    const normal = lines.map((line) => line.split(/\s+/).join(' '))
    expect(normal.slice(0, 3)).toEqual([
      'good mean 85.0 low 80.0 high 90.0 set 85.0 screenshot 75.0',
      'middle mean 62.5 low 55.0 high 70.0 set 60.0 screenshot 65.0',
      'bad mean 10.0 low 10.0 high 10.0',
    ])
    expect(normal.slice(3, -1)).toHaveLength(12)
    expect(normal.slice(3, -1).every((line) => line.startsWith('gate '))).toBe(true)
    expect(normal.at(-1)).toBe(
      'picture threshold 75.0, no animation threshold, screenshot threshold 70.0, set threshold 72.5: the owner approves the thresholds',
    )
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
