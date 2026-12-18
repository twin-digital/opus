// @vitest-environment node
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readPng } from '@thrashplay/wishem-art-judge'
import type { ModelCall } from '@thrashplay/wishem-image-pipeline/node'
import {
  FAKE_PNGS,
  startFakeImageService,
  type FakeImageService,
  type FakeImageServiceOptions,
} from '@thrashplay/wishem-fake-image-service'
import type { AssetSlot, SlotAnimation } from '@thrashplay/wishem-trial-game'
import { afterEach, describe, expect, it } from 'vitest'
import {
  actionText,
  BASELINE_OPTIONS,
  requestSize,
  readBaseline,
  readBaselineRecord,
  runBaseline,
  sizeProblem,
} from './baseline.js'
import { runCli } from './cli.js'
import { writePipelineCopy } from './made-fixture.js'
import type { RunFacts } from './run.js'
import { goodPicture } from './baseline.fixture.js'

// Each test takes some hundreds of milliseconds (no real process). Each wait has 30 s, and a test 90 s.
const WAIT_MS = 30_000
const TEST_TIMEOUT_MS = 90_000
const KEY = 'fake-key-baseline-91c2'
const WORLD = 'world-text-5d1f: a small shooter with a ship and enemies.'
const REQUIREMENTS = 'requirements-text-77a0: pixel art, clear outlines.'
const BRIEF = [
  'You are the designer of run `r1`.',
  '',
  '## The job',
  'job-text-0c3e: make each picture.',
  '',
  '## The world',
  WORLD,
  '',
  '## Requirements',
  REQUIREMENTS,
  '',
  '## Submit',
  'submit-text-9b12: run submit often.',
  '',
  '## Limits',
  'limits-text-4e66: 45 minutes.',
  '',
  '## Notes',
  'notes-text-2d8a: be brief.',
  '',
].join('\n')
const GATES = {
  palette: { colours: 24 },
  body: { share: 80 },
  setPalette: { colours: 24 },
  pair: { differ: 8 },
  series: { keep2Min: 65, keep2Max: 85, keep3Min: 30, keep3Max: 50 },
}
const JUDGE = { samples: 1, model: 'judge-model', checkModel: 'check-model' }
// The fake judge scores a picture by the red channel of its first opaque pixel.
const BEST_OPTION = 6

const folders: string[] = []
const services: FakeImageService[] = []

afterEach(async () => {
  await Promise.all(services.splice(0).map((service) => service.close()))
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

const within = <T>(promise: Promise<T>, ms: number, label: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${label}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

const fakeCall: ModelCall = (request) => {
  if (request.model === JUDGE.checkModel) {
    return Promise.resolve({ text: '{"leak": false, "reason": "fine"}', tokens: 1 })
  }
  const picture = readPng(request.images[0])
  let red = 0
  for (let at = 0; at < picture.data.length; at += 4) {
    if (picture.data[at + 3] === 255) {
      red = picture.data[at]
      break
    }
  }
  return Promise.resolve({ text: JSON.stringify({ score: 40 + (red / 255) * 50, notes: ['ok'] }), tokens: 1 })
}

interface World {
  run: string
  privateFolder: string
}

const SLOTS = [
  { name: 'player-ship', width: 32, height: 32 },
  { name: 'enemy-a', width: 32, height: 32 },
  { name: 'strip', width: 2, height: 2000 },
]

const makeWorld = async (
  brief = BRIEF,
  slots = SLOTS,
  runSlots = slots.map(({ name }) => name),
  vision?: string,
): Promise<World> => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-baseline-'))
  folders.push(base)
  const run = join(base, 'run')
  const copy = join(base, 'copy')
  const privateFolder = join(run, 'private')
  await mkdir(privateFolder, { recursive: true, mode: 0o700 })
  await mkdir(copy)
  await writePipelineCopy(
    copy,
    slots.map((slot) => ({ ...slot, png: goodPicture(slot.width, slot.height) })),
  )
  const facts: RunFacts = {
    trial: 'asset-trial-1',
    run: 1,
    pin: 'pin-folder',
    gatewayPort: 40999,
    limits: { runUsd: 10, slotUsd: 5, minutes: 90, modelCalls: 200 },
    slots: runSlots,
    thresholds: { picture: 41.5, set: 43.5 },
    gates: GATES,
    judge: JUDGE,
    designerModel: 'designer-model',
    agentModel: 'agent-model',
    project: copy,
    briefSha256: 'b',
    criteriaSha256: 'c',
    criteriaMark: 'm',
    pinCommit: 'p',
    pinSha256: 's',
    createdAt: new Date().toISOString(),
    ...(vision === undefined ? {} : { visionSha256: 'v' }),
  }
  if (vision !== undefined) {
    await writeFile(join(privateFolder, 'vision.md'), vision)
  }
  await writeFile(join(privateFolder, 'run.json'), JSON.stringify(facts))
  await writeFile(join(privateFolder, 'brief.md'), brief)
  await writeFile(join(privateFolder, 'criteria.txt'), 'fake-criteria')
  return { run, privateFolder }
}

const startService = async (extra: Partial<FakeImageServiceOptions> = {}): Promise<FakeImageService> => {
  const service = await startFakeImageService({ key: KEY, images: 'sequence', ...extra })
  services.push(service)
  return service
}

const lines = (text: string): string[] => text.split('\n').filter((line) => line !== '')

describe('sizeProblem', () => {
  it('follows the limits of the service', () => {
    expect(sizeProblem(64, 64, true)).toBeUndefined()
    expect(sizeProblem(512, 512, false)).toBeUndefined()
    expect(sizeProblem(608, 688, false)).toBeDefined()
    expect(sizeProblem(6, 20, true)).toBeDefined()
    expect(sizeProblem(16, 32, true)).toBeDefined()
    expect(sizeProblem(20, 20, true)).toBeUndefined()
    expect(sizeProblem(400, 400, true)).toBeDefined()
  })
})

describe('the baseline arm', () => {
  it(
    'makes 8 options of each slot from the plain prompt, picks the best, and counts its cost apart',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const service = await startService()

      const { result } = await within(
        runBaseline(world.run, { imageService: service.url, key: KEY, call: fakeCall }),
        WAIT_MS,
        'baseline',
      )

      const requests = service.requests()
      expect(BASELINE_OPTIONS).toBe(8)
      expect(requests).toHaveLength(16)
      expect(requests.every(({ path, auth }) => path === '/v2/create-image-pixen' && auth === 'ok')).toBe(true)
      const first = requests[0]?.body as { description: string; image_size: unknown; no_background: boolean }
      expect(first.description).toContain(WORLD)
      expect(first.description).toContain(REQUIREMENTS)
      expect(first.description).toContain('player-ship')
      expect(first.image_size).toEqual({ width: 32, height: 32 })
      expect(first.no_background).toBe(true)
      expect(result.picks.map(({ slot, option }) => [slot, option])).toEqual([
        ['player-ship', BEST_OPTION],
        ['enemy-a', BEST_OPTION],
      ])
      expect(result.skipped.map(({ slot }) => slot)).toEqual(['strip'])
      const picked = await readFile(join(world.privateFolder, 'baseline', 'set', 'player-ship.png'))
      expect(new Uint8Array(picked)).toEqual(FAKE_PNGS[BEST_OPTION - 1])
      expect((await readdir(join(world.privateFolder, 'baseline', 'options', 'enemy-a'))).length).toBe(8)
      expect(result.slots.map(({ slot }) => slot)).toEqual(['player-ship', 'enemy-a', 'strip'])
      expect(result.set?.score).toBeDefined()
      expect(result.cost.requests).toBe(16)
      expect(result.cost.usd).toBeCloseTo(16 * 0.08, 6)
      expect(await readBaselineRecord(world.run)).toHaveLength(16)
      await expect(readFile(join(world.privateFolder, 'gateway.jsonl'))).rejects.toThrow()
      expect((await readBaseline(world.run))?.cost.usd).toBeCloseTo(1.28, 6)
    },
  )

  it(
    'runs the pair gate on the frozen file of a slot that is not in the run, and marks the gate advisory',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld(
        BRIEF,
        [
          { name: 'enemy-a', width: 32, height: 32 },
          { name: 'enemy-a-2', width: 16, height: 16 },
        ],
        ['enemy-a'],
      )
      const service = await startService()

      const { result } = await within(
        runBaseline(world.run, { imageService: service.url, key: KEY, call: fakeCall }),
        WAIT_MS,
        'baseline',
      )

      const pair = result.setGates.find(({ check }) => check === 'pair')
      expect(pair?.verdict).not.toBe('skipped')
      expect(pair?.advisory).toBe(true)
      expect(service.requests()).toHaveLength(8)
    },
  )

  it(
    'requests a slot below 32 at a valid size and scales each option to the slot',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld(BRIEF, [
        { name: 'dot', width: 8, height: 8 },
        { name: 'shot', width: 12, height: 16 },
      ])
      const service = await startService()

      const { result, report } = await within(
        runBaseline(world.run, { imageService: service.url, key: KEY, call: fakeCall }),
        WAIT_MS,
        'baseline',
      )

      const sizes = service.requests().map(({ body }) => (body as { image_size: unknown }).image_size)
      expect(sizes).toHaveLength(16)
      expect(sizes.slice(0, 8)).toEqual(Array.from({ length: 8 }, () => ({ width: 16, height: 16 })))
      expect(sizes.slice(8)).toEqual(Array.from({ length: 8 }, () => ({ width: 36, height: 48 })))
      expect(result.skipped).toEqual([])
      expect(result.picks.map(({ slot }) => slot)).toEqual(['dot', 'shot'])
      const shot = readPng(new Uint8Array(await readFile(join(world.privateFolder, 'baseline', 'set', 'shot.png'))))
      expect([shot.width, shot.height]).toEqual([12, 16])
      const option = readPng(
        new Uint8Array(await readFile(join(world.privateFolder, 'baseline', 'options', 'dot', '1.png'))),
      )
      expect([option.width, option.height]).toEqual([8, 8])
      expect((await readBaselineRecord(world.run))[0]?.size).toEqual({ width: 16, height: 16 })
      expect(report).toContain('requested at 36x48')
    },
  )

  it(
    'requests a slot above the area limit at a valid size with the same aspect ratio',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld(BRIEF, [{ name: 'background', width: 608, height: 688 }])
      const service = await startService()

      const { result } = await within(
        runBaseline(world.run, { imageService: service.url, key: KEY, call: fakeCall }),
        WAIT_MS,
        'baseline',
      )

      const sizes = service
        .requests()
        .map(({ body }) => (body as { image_size: { width: number; height: number } }).image_size)
      expect(sizes).toHaveLength(8)
      expect(sizes.every(({ width, height }) => width * height <= 512 * 512 && width < 608)).toBe(true)
      expect(Math.abs(Math.log(sizes[0].width / sizes[0].height) - Math.log(608 / 688))).toBeLessThan(0.03)
      expect(result.picks).toHaveLength(1)
      const set = readPng(
        new Uint8Array(await readFile(join(world.privateFolder, 'baseline', 'set', 'background.png'))),
      )
      expect([set.width, set.height]).toEqual([608, 688])
    },
  )

  it('gives a slot with no valid request size no request', () => {
    expect(requestSize(2, 2000, true)).toBeUndefined()
    expect(requestSize(32, 32, true)).toEqual({ width: 32, height: 32 })
  })

  it('refuses a second baseline and does not request an option twice', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const service = await startService()
    const options = { imageService: service.url, key: KEY, call: fakeCall }
    await within(runBaseline(world.run, options), WAIT_MS, 'first')

    await expect(runBaseline(world.run, options)).rejects.toThrow('the baseline of the run exists.')

    await rm(join(world.privateFolder, 'baseline', 'result.json'))
    await within(runBaseline(world.run, options), WAIT_MS, 'resume')
    expect(service.requests()).toHaveLength(16)
  })

  it(
    'sends only the art sections of the brief and the name, size, and role of the slot, and records the lengths',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld(BRIEF, [{ name: 'player-ship', width: 32, height: 32 }])
      const copy = (JSON.parse(await readFile(join(world.privateFolder, 'run.json'), 'utf8')) as RunFacts).project
      await writeFile(
        join(copy, 'asset-slots.json'),
        JSON.stringify({ slots: [{ name: 'player-ship', width: 32, height: 32, description: 'the ship' }] }),
      )
      const service = await startService()

      await within(runBaseline(world.run, { imageService: service.url, key: KEY, call: fakeCall }), WAIT_MS, 'baseline')

      const { description } = service.requests()[0]?.body as { description: string }
      for (const dropped of ['designer of run', 'job-text', 'submit-text', 'limits-text', 'notes-text']) {
        expect(description).not.toContain(dropped)
      }
      expect(description).toContain('Picture: player-ship, 32x32. the ship')
      const facts = JSON.parse(await readFile(join(world.privateFolder, 'run.json'), 'utf8')) as {
        baselinePromptLength?: Record<string, number>
      }
      expect(facts.baselinePromptLength).toEqual({ 'player-ship': description.length })
    },
  )

  it('leaves run.json without the prompt lengths for a run with no key', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const service = await startService()
    const before = process.env.WISHEM_SECRETS_FILE
    process.env.WISHEM_SECRETS_FILE = join(world.privateFolder, 'no-secret-store.json')
    try {
      await expect(runBaseline(world.run, { imageService: service.url, call: fakeCall })).rejects.toThrow(/secret/)
    } finally {
      if (before === undefined) {
        delete process.env.WISHEM_SECRETS_FILE
      } else {
        process.env.WISHEM_SECRETS_FILE = before
      }
    }

    expect(service.requests()).toHaveLength(0)
    const facts = JSON.parse(await readFile(join(world.privateFolder, 'run.json'), 'utf8')) as object
    expect(facts).not.toHaveProperty('baselinePromptLength')
  })

  it('stops before the first request for a brief with no art section', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld('## The job\njob-text: make pictures.\n')
    const service = await startService()

    await expect(runBaseline(world.run, { imageService: service.url, key: KEY, call: fakeCall })).rejects.toThrow(
      /no art section/,
    )
    expect(service.requests()).toHaveLength(0)
  })

  it('stops before the first request for a prompt that is too long', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld(`## The world\n${'x'.repeat(2100)}`)
    const service = await startService()

    await expect(runBaseline(world.run, { imageService: service.url, key: KEY, call: fakeCall })).rejects.toThrow(
      /plain prompt of the slot player-ship has \d+ characters/,
    )
    expect(service.requests()).toHaveLength(0)
  })

  it('uses the full vision as the art text of a run with an open vision', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld(
      '## The job\njob-text: make pictures.\n',
      SLOTS,
      undefined,
      'fake-vision-5e2a: a ship.',
    )
    const service = await startService()

    await within(runBaseline(world.run, { imageService: service.url, key: KEY, call: fakeCall }), WAIT_MS, 'baseline')

    const requests = service.requests()
    expect(requests).toHaveLength(16)
    for (const { body } of requests) {
      expect((body as { description: string }).description.startsWith('fake-vision-5e2a: a ship.')).toBe(true)
    }
  })

  it('stops before the first request for a vision that is too long', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld(BRIEF, SLOTS, undefined, 'v'.repeat(1990))
    const service = await startService()

    await expect(runBaseline(world.run, { imageService: service.url, key: KEY, call: fakeCall })).rejects.toThrow(
      /^the plain prompt of the slot player-ship has \d{4} characters. The limit is 2000.$/,
    )
    expect(service.requests()).toHaveLength(0)
  })

  it('stops at a refused key after one request', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const service = await startService()

    await expect(runBaseline(world.run, { imageService: service.url, key: 'wrong', call: fakeCall })).rejects.toThrow(
      'the image service refused the request: 401.',
    )
    expect(service.requests()).toHaveLength(1)
  })
})

const FRAME_NAMES = ['enemy-a', 'enemy-a-2', 'enemy-a-3', 'enemy-a-4']
const ENEMY: SlotAnimation = { name: 'enemy-a', frames: FRAME_NAMES, loop: true, frameTicks: null }
const ENEMY_TEXT = 'an enemy ship'
const POSTS = '/v2/create-image-pixen'
const ANIMATE = '/v2/animate-with-text-v3'

// A manifest of one plain slot and the animation `enemy-a` of four frames.
const makeAnimWorld = async (
  runSlots?: string[],
  options: { plain?: boolean; animation?: SlotAnimation } = {},
): Promise<World> => {
  const { plain = true, animation = ENEMY } = options
  const slots = [...(plain ? ['player-ship'] : []), ...animation.frames].map((name) => ({
    name,
    width: 32,
    height: 32,
  }))
  const world = await makeWorld(BRIEF, slots, runSlots)
  const copy = (JSON.parse(await readFile(join(world.privateFolder, 'run.json'), 'utf8')) as RunFacts).project
  const described: AssetSlot[] = slots.map((slot) => ({
    ...slot,
    description: slot.name === animation.frames[0] ? ENEMY_TEXT : `the picture ${slot.name}`,
  }))
  await writeFile(
    join(copy, 'asset-slots.json'),
    JSON.stringify({ slots: described, animations: [animation], floor: undefined }),
  )
  return world
}

const posts = (service: FakeImageService) => service.requests().filter(({ method }) => method === 'POST')

const optionNames = async (world: World, slot: string): Promise<string[]> =>
  (await readdir(join(world.privateFolder, 'baseline', 'options', slot))).filter((name) => !name.includes('.first.'))

const options = (service: FakeImageService) => ({ imageService: service.url, key: KEY, call: fakeCall, jobWaitMs: 1 })

describe('actionText', () => {
  const first: AssetSlot = { name: 'explosion', width: 32, height: 32, description: 'a blast of fire' }

  it('ends with the loop text of the animation', () => {
    const explosion: SlotAnimation = { name: 'explosion', frames: [], loop: false, frameTicks: null }
    expect(actionText(explosion, first)).toBe('a blast of fire 4 frames, played one time.')
    expect(actionText({ ...explosion, loop: true }, first)).toBe('a blast of fire A loop of 4 frames.')
  })
})

describe('the baseline arm with an animation', () => {
  it(
    'sends 8 plain and 8 animate requests for the animation and gives each frame slot 8 options',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeAnimWorld()
      const service = await startService()

      const { result, report } = await within(runBaseline(world.run, options(service)), WAIT_MS, 'baseline')

      const sent = posts(service)
      expect(sent.filter(({ path }) => path === POSTS)).toHaveLength(16)
      expect(sent.filter(({ path }) => path === ANIMATE)).toHaveLength(8)
      for (const name of FRAME_NAMES) {
        const files = await optionNames(world, name)
        expect(files).toHaveLength(8)
        const picture = readPng(
          new Uint8Array(await readFile(join(world.privateFolder, 'baseline', 'options', name, files[0]))),
        )
        expect([picture.width, picture.height]).toEqual([32, 32])
      }
      const animate = sent.find(({ path }) => path === ANIMATE)?.body as Record<string, unknown>
      const firstFile = await readFile(join(world.privateFolder, 'baseline', 'options', 'enemy-a', '1.first.png'))
      expect(animate).toEqual({
        first_frame: { type: 'base64', base64: firstFile.toString('base64'), format: 'png' },
        action: `${ENEMY_TEXT} A loop of 4 frames.`,
        frame_count: 4,
        no_background: true,
        enhance_prompt: true,
      })
      const record = await readBaselineRecord(world.run)
      expect(record).toHaveLength(24)
      expect(record.filter(({ endpoint }) => endpoint === 'animate-with-text-v3')).toHaveLength(8)
      expect(record.filter(({ endpoint }) => endpoint === 'create-image-pixen')).toHaveLength(16)
      expect(record.filter(({ slot }) => slot === 'enemy-a')).toHaveLength(16)
      expect(record.every(({ cost }) => cost === 0.08)).toBe(true)
      expect(result.picks.map(({ slot }) => slot)).toEqual(['player-ship', ...FRAME_NAMES])
      expect(result.picks.map(({ via }) => via)).toEqual([
        undefined,
        'animate-with-text-v3',
        'animate-with-text-v3',
        'animate-with-text-v3',
        'animate-with-text-v3',
      ])
      const rows = lines(report)
      expect(rows.find((row) => row.includes('player-ship'))).not.toContain('via')
      expect(rows.find((row) => row.includes('enemy-a-3'))?.endsWith('via animate-with-text-v3')).toBe(true)
    },
  )

  it('sends the action text of a one-time animation', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeAnimWorld(undefined, { plain: false, animation: { ...ENEMY, loop: false } })
    const service = await startService()

    await within(runBaseline(world.run, options(service)), WAIT_MS, 'baseline')

    const animate = posts(service).find(({ path }) => path === ANIMATE)?.body as { action: string }
    expect(animate.action).toBe(`${ENEMY_TEXT} 4 frames, played one time.`)
  })

  it(
    'records an answer with three frames as a failed request and writes no option',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeAnimWorld(undefined, { plain: false })
      const service = await startService({ frames: 3 })

      const { result } = await within(runBaseline(world.run, options(service)), WAIT_MS, 'baseline')

      const failed = (await readBaselineRecord(world.run)).filter(({ endpoint }) => endpoint === 'animate-with-text-v3')
      expect(failed).toHaveLength(8)
      expect(failed.every(({ error }) => error === 'The answer holds 3 frames.')).toBe(true)
      for (const name of FRAME_NAMES) {
        expect(await optionNames(world, name)).toEqual([])
      }
      expect(result.picks).toEqual([])
    },
  )

  it(
    'records a failed job, goes on, and a repeated run sends only the animate requests',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeAnimWorld()
      const failing = await startService({ jobEnd: 'failed' })

      await within(runBaseline(world.run, options(failing)), WAIT_MS, 'baseline')

      const lost = (await readBaselineRecord(world.run)).filter(({ endpoint }) => endpoint === 'animate-with-text-v3')
      expect(lost).toHaveLength(8)
      expect(
        lost.every(({ error, cost, status }) => error === 'The background job failed.' && cost === 0 && status === 202),
      ).toBe(true)
      expect(await readdir(join(world.privateFolder, 'baseline', 'options', 'enemy-a'))).toHaveLength(8)
      await rm(join(world.privateFolder, 'baseline', 'result.json'))
      const working = await startService()

      const { result } = await within(runBaseline(world.run, options(working)), WAIT_MS, 'again')

      expect(posts(working).map(({ path }) => path)).toEqual(Array.from({ length: 8 }, () => ANIMATE))
      expect(result.picks.map(({ slot }) => slot)).toEqual(['player-ship', ...FRAME_NAMES])
    },
  )

  it('gives a job that does not end the status 504 and goes on', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeAnimWorld(undefined, { plain: false })
    await mkdir(join(world.privateFolder, 'baseline', 'options', 'enemy-a'), { recursive: true })
    for (let option = 1; option <= BASELINE_OPTIONS; option += 1) {
      await writeFile(
        join(world.privateFolder, 'baseline', 'options', 'enemy-a', `${String(option)}.first.png`),
        goodPicture(32, 32),
      )
    }
    const service = await startService({ job: 1_000_000 })

    const { result } = await within(
      runBaseline(world.run, { ...options(service), timeoutMs: 900, jobWaitMs: 20 }),
      WAIT_MS,
      'baseline',
    )

    const record = await readBaselineRecord(world.run)
    expect(record).toHaveLength(8)
    expect(
      record.every(
        ({ status, error, endpoint, cost, price }) =>
          status === 504 &&
          error === 'The image service did not answer.' &&
          endpoint === 'animate-with-text-v3' &&
          cost === price,
      ),
    ).toBe(true)
    expect(result.picks).toEqual([])
  })

  it(
    'gives each frame slot the picture of one option, the best by the mean score',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeAnimWorld()
      const service = await startService()

      const { result } = await within(runBaseline(world.run, options(service)), WAIT_MS, 'baseline')

      // The means of the options are highest at option 6; frame 2 alone is highest at option 8.
      const second = result.picks.find(({ slot }) => slot === 'enemy-a-2')
      const scores = (second?.scores ?? []).map((score) => score ?? -1)
      expect(scores.indexOf(Math.max(...scores)) + 1).toBe(8)
      for (const name of FRAME_NAMES) {
        expect(result.picks.find((pick) => pick.slot === name)?.option).toBe(6)
        const picked = await readFile(join(world.privateFolder, 'baseline', 'set', `${name}.png`))
        const option = await readFile(join(world.privateFolder, 'baseline', 'options', name, '6.png'))
        expect(picked.equals(option)).toBe(true)
      }
    },
  )

  it('picks the lower option on equal means', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeAnimWorld()
    const service = await startService()
    const flat: ModelCall = (request) =>
      request.model === JUDGE.checkModel ?
        fakeCall(request)
      : Promise.resolve({ text: JSON.stringify({ score: 60, notes: ['ok'] }), tokens: 1 })

    const { result } = await within(runBaseline(world.run, { ...options(service), call: flat }), WAIT_MS, 'baseline')

    expect(result.picks.map(({ option }) => option)).toEqual([1, 1, 1, 1, 1])
  })

  it(
    'makes the whole animation for a run with one frame and picks only that frame',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeAnimWorld(['player-ship', 'enemy-a'])
      const service = await startService()

      const { result } = await within(runBaseline(world.run, options(service)), WAIT_MS, 'baseline')

      expect(posts(service).filter(({ path }) => path === ANIMATE)).toHaveLength(8)
      for (const name of FRAME_NAMES) {
        expect(await optionNames(world, name)).toHaveLength(8)
      }
      expect(result.picks.map(({ slot }) => slot)).toEqual(['player-ship', 'enemy-a'])
      expect(result.picks[1]?.via).toBe('animate-with-text-v3')
      expect(await readdir(join(world.privateFolder, 'baseline', 'set'))).toEqual(['enemy-a.png', 'player-ship.png'])
      expect(result.slots.map(({ slot }) => slot)).toEqual(['player-ship', 'enemy-a'])
    },
  )

  it('waits for the job of a plain request', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld(BRIEF, [{ name: 'player-ship', width: 32, height: 32 }])
    const service = await startService({ job: 2 })

    const { result } = await within(runBaseline(world.run, options(service)), WAIT_MS, 'baseline')

    expect(result.picks).toHaveLength(1)
    expect(service.requests().filter(({ method }) => method === 'GET').length).toBeGreaterThanOrEqual(24)
    expect((await readBaselineRecord(world.run)).every(({ status }) => status === 202)).toBe(true)
  })
})

describe('compare --baseline', () => {
  const run = async (world: World, args: string[]) => {
    let out = ''
    let err = ''
    const code = await runCli([...args, world.run], {
      io: { out: (text) => (out += text), err: (text) => (err += text) },
    })
    return { code, out, err }
  }

  it(
    'shows the run against the baseline for each slot, the set, and the cost',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const service = await startService()
      await within(runBaseline(world.run, { imageService: service.url, key: KEY, call: fakeCall }), WAIT_MS, 'baseline')
      const baseline = (await readBaseline(world.run))!
      const evaluation = { ...baseline, slots: baseline.slots.slice(0, 2), cost: undefined }
      await writeFile(join(world.privateFolder, 'evaluation.json'), JSON.stringify(evaluation))
      await writeFile(join(world.privateFolder, 'gateway.jsonl'), `${JSON.stringify({ cost: 0.25 })}\n`)

      const done = await within(run(world, ['compare', '--baseline']), WAIT_MS, 'compare')

      expect(done.code).toBe(0)
      const rows = lines(done.out)
      expect(rows[0]).toMatch(/^slot\s+wishem\s+baseline$/)
      expect(rows.some((row) => row.startsWith('player-ship') && /\d+\.\d/.test(row))).toBe(true)
      expect(rows.some((row) => row.startsWith('enemy-a'))).toBe(true)
      expect(rows.some((row) => row.startsWith('set'))).toBe(true)
      const cost = rows.find((row) => row.startsWith('image cost'))
      expect(cost).toContain('$0.25')
      expect(cost).toContain('$1.28')
      expect(cost).toContain('apart from the budget of the run')
    },
  )

  it('does not compare the scores of two judge versions', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const service = await startService()
    await within(runBaseline(world.run, { imageService: service.url, key: KEY, call: fakeCall }), WAIT_MS, 'baseline')
    const baseline = (await readBaseline(world.run))!
    await writeFile(join(world.privateFolder, 'evaluation.json'), JSON.stringify({ ...baseline, judge: 'other' }))

    const done = await run(world, ['compare', '--baseline'])

    expect(done.out).toContain('scores are not compared: the judge version or the criteria differ')
    expect(done.out).not.toMatch(/\d+\.\d\s+gates/)
  })

  it('gives a fault when the run has no baseline', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    await writeFile(join(world.privateFolder, 'evaluation.json'), '{"slots":[],"judge":"j","setGates":[]}')

    const done = await run(world, ['compare', '--baseline'])

    expect(done.code).toBe(1)
    expect(done.err).toContain('has no baseline; run baseline first')
  })

  it('runs the command baseline', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const service = await startService()
    let out = ''
    const code = await within(
      runCli(['baseline', world.run, '--image-service', service.url], {
        io: { out: (text) => (out += text), err: () => undefined },
        baseline: { key: KEY, call: fakeCall },
      }),
      WAIT_MS,
      'cli baseline',
    )
    expect(code).toBe(0)
    expect(lines(out)[0]).toBe('baseline: 8 options for each slot')
    expect(out).toContain('apart from the budget of the run')
  })
})
