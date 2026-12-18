// @vitest-environment node
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readPng } from '@thrashplay/wishem-art-judge'
import type { ModelCall } from '@thrashplay/wishem-image-pipeline/node'
import { FAKE_PNGS, startFakeImageService, type FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { afterEach, describe, expect, it } from 'vitest'
import {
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

const startService = async (): Promise<FakeImageService> => {
  const service = await startFakeImageService({ key: KEY, images: 'sequence' })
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
