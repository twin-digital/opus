import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePng } from '@thrashplay/wishem-art-judge'
import { loadJudge, type ModelCall } from '@thrashplay/wishem-image-pipeline/node'
import { ModelCommandError } from '@thrashplay/wishem-scripts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { finalCheck } from './final-check.js'
import { madeInWishem, type Made } from './made.js'
import type { RunFacts } from './run.js'

vi.mock('./made.js', () => ({ madeInWishem: vi.fn() }))

const SLOTS = [
  { name: 'player-ship', width: 8, height: 8 },
  { name: 'enemy-a', width: 8, height: 8 },
  { name: 'enemy-a-2', width: 8, height: 8 },
  { name: 'enemy-shot', width: 4, height: 8 },
  { name: 'shield-block', width: 8, height: 8 },
  { name: 'shield-block-2', width: 8, height: 8 },
  { name: 'shield-block-3', width: 8, height: 8 },
  { name: 'background', width: 12, height: 12 },
]
const NAMES = SLOTS.map(({ name }) => name)

type Painter = (x: number, y: number) => readonly number[] | undefined

const RED = [200, 30, 30, 255]
const BLUE = [30, 30, 200, 255]
const GREEN = [30, 200, 30, 255]

const picture = (width: number, height: number, paint: Painter): Uint8Array => {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data.set(paint(x, y) ?? [0, 0, 0, 0], (y * width + x) * 4)
    }
  }
  return writePng({ width, height, data })
}

/**
 * An opaque block that keeps a margin of 1 pixel, with the left half red and the right half blue (or the reverse).
 */
const block =
  (w: number, h: number, flip = false, rows = h - 2): Painter =>
  (x, y) => {
    if (x < 1 || x >= w - 1 || y < 1 || y > rows) {
      return undefined
    }
    return x < w / 2 !== flip ? RED : BLUE
  }

const goodFiles = (): Map<string, Uint8Array> =>
  new Map(
    SLOTS.map(({ name, width, height }) => {
      const paint: Painter =
        name === 'background' ? () => GREEN
        : name === 'enemy-a-2' ? block(width, height, true)
        : name === 'shield-block-2' ? block(width, height, false, 4)
        : name === 'shield-block-3' ? block(width, height, false, 2)
        : block(width, height)
      return [name, picture(width, height, paint)]
    }),
  )

const GATES = {
  size: {},
  alpha: {},
  palette: { colours: 24 },
  body: { share: 80 },
  setPalette: { colours: 24 },
  pair: { differ: 8 },
  series: { keep2Min: 65, keep2Max: 85, keep3Min: 30, keep3Max: 50 },
}

const runFacts = (over: Partial<RunFacts> = {}): RunFacts => ({
  trial: 't',
  run: 1,
  pin: 'p',
  gatewayPort: 1,
  limits: { runUsd: 1, slotUsd: 1, minutes: 1, modelCalls: 100 },
  slots: 'all',
  thresholds: { picture: 60, set: 50 },
  gates: GATES,
  judge: { samples: 1, model: 'm', checkModel: 'c' },
  designerModel: 'd',
  agentModel: 'a',
  project: '/x',
  briefSha256: 'b',
  criteriaSha256: 'c',
  criteriaMark: 'mark-1',
  pinCommit: 'c',
  pinSha256: 's',
  createdAt: 'now',
  ...over,
})

interface Calls {
  pictures: number
  asks: string[]
  sets: { names: string[]; images: number }[]
  checks: number
}

/**
 * A model call: the pictures get `scores` in order, the set gets `setScore`, a leak check says no leak.
 */
const fakeCall = (scores: readonly number[], setScore: number): { call: ModelCall; calls: Calls } => {
  const calls: Calls = { pictures: 0, asks: [], sets: [], checks: 0 }
  const call: ModelCall = (request) => {
    if (request.images.length === 0) {
      calls.checks += 1
      return Promise.resolve({ text: JSON.stringify({ leak: false, reason: '' }), tokens: 1 })
    }
    if (request.text.includes('a.png:')) {
      calls.sets.push({
        names: [...request.text.matchAll(/^[a-z]\.png: (.*)$/gm)].map((m) => m[1]),
        images: request.images.length,
      })
      return Promise.resolve({ text: JSON.stringify({ score: setScore, notes: ['The set is even.'] }), tokens: 1 })
    }
    const score = scores[calls.pictures] ?? 0
    calls.pictures += 1
    calls.asks.push(request.text)
    expect(request.images).toHaveLength(1)
    return Promise.resolve({ text: JSON.stringify({ score, notes: ['The shape is clear.'] }), tokens: 1 })
  }
  return { call, calls }
}

let folder: string

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'final-check-'))
  await mkdir(join(folder, 'workbench', 'scripts'), { recursive: true })
  await writeFile(
    join(folder, 'asset-slots.json'),
    JSON.stringify({ slots: SLOTS.map((s) => ({ ...s, description: '' })) }),
  )
  vi.mocked(madeInWishem).mockClear()
  vi.mocked(madeInWishem).mockImplementation((_copy, slots) =>
    Promise.resolve(new Map<string, Made>(slots.map((slot) => [slot, 'ok']))),
  )
})

afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

const run = async (o: {
  run?: RunFacts
  files?: Map<string, Uint8Array>
  gateFiles?: Map<string, Uint8Array>
  scores?: number[]
  setScore?: number
}) => {
  const { call, calls } = fakeCall(o.scores ?? NAMES.map(() => 80), o.setScore ?? 70)
  const result = await finalCheck({
    run: o.run ?? runFacts(),
    folder,
    files: o.files ?? goodFiles(),
    ...(o.gateFiles === undefined ? {} : { gateFiles: o.gateFiles }),
    call,
    criteriaMark: 'mark-1',
  })
  return { result, calls }
}

const slot = (result: Awaited<ReturnType<typeof run>>['result'], name: string) => {
  const found = result.slots.find((s) => s.slot === name)
  if (found === undefined) {
    throw new Error(`no slot ${name}`)
  }
  return found
}

const LEAK_CRITERIA = 'fake private alpha beta gamma delta epsilon'

const notesOf = async (note: string, leakCheck?: 'on' | 'off'): Promise<readonly string[] | undefined> => {
  const { call } = fakeCall([80], 70)
  const files = new Map([['enemy-a', goodFiles().get('enemy-a') as Uint8Array]])
  const result = await finalCheck({
    run: runFacts({ slots: ['enemy-a'], ...(leakCheck === undefined ? {} : { leakCheck }) }),
    folder,
    files,
    call: (request) =>
      request.images.length === 1 && !request.text.includes('a.png:') ?
        Promise.resolve({ text: JSON.stringify({ score: 80, notes: [note] }), tokens: 1 })
      : call(request),
    criteriaMark: 'mark-1',
    criteria: LEAK_CRITERIA,
  })
  return result.slots[0].judge?.notes
}

describe('finalCheck notes', () => {
  it('replaces a run of 5 words of the criteria in a note that the check let pass', async () => {
    expect(await notesOf('Edge is soft. Fake private alpha beta gamma delta here.')).toEqual([
      'Edge is soft. [removed] here.',
    ])
  })

  it('passes a note word for word when the leak check is off, and scrubs it when the check is on', async () => {
    const note = 'Edge is soft. Fake private alpha beta gamma delta here.'
    expect(await notesOf(note, 'off')).toEqual([note])
    expect(await notesOf(note, 'on')).toEqual(['Edge is soft. [removed] here.'])
  })

  it('keeps a note with a 4-word overlap and a clean note', async () => {
    expect(await notesOf('Fake private alpha beta only.')).toEqual(['Fake private alpha beta only.'])
    expect(await notesOf('The shape is clear.')).toEqual(['The shape is clear.'])
  })
})

describe('finalCheck', () => {
  it('passes when each gate, the made check, and the judges pass', async () => {
    const { result, calls } = await run({})
    expect(result.result).toBe('pass')
    expect(result.slots.map((s) => s.slot)).toEqual(NAMES)
    expect(result.slots.every((s) => s.pass && s.made === 'ok' && s.judge?.score === 80)).toBe(true)
    expect(result.set?.score).toBe(70)
    expect(result.thresholds).toEqual({ picture: 60, set: 50 })
    expect(result.criteriaReachable).toEqual([])
    expect(result.judge).toBe((await loadJudge()).judgeVersion(runFacts().judge, 'mark-1'))
    expect(calls.pictures).toBe(NAMES.length)
    expect(result.setGates.map((g) => [g.check, g.verdict === 'skipped' ? g.verdict : g.verdict.pass])).toEqual([
      ['setPalette', true],
      ['pair', true],
      ['series', true],
    ])
  })

  it('gives the slot name and the size of each picture to the picture judge', async () => {
    const { calls } = await run({})
    expect(calls.asks).toHaveLength(NAMES.length)
    expect(calls.asks[0]).toContain('Slot: player-ship. Size: 8 x 8 pixels.')
    expect(calls.asks[3]).toContain('Slot: enemy-shot. Size: 4 x 8 pixels.')
    expect(calls.sets[0].names).toEqual(NAMES)
  })

  it('gives the sha256 of each frozen file', async () => {
    const files = goodFiles()
    const { result } = await run({ files })
    const bytes = files.get('enemy-a') as Uint8Array
    expect(slot(result, 'enemy-a').sha256).toBe(createHash('sha256').update(bytes).digest('hex'))
  })

  it('runs the gates of D1 on the slots that the gate set names', async () => {
    const { result } = await run({})
    const checks = (name: string) => slot(result, name).gates.map((g) => g.check)
    expect(checks('player-ship')).toEqual(['size', 'alpha', 'palette', 'body'])
    expect(checks('enemy-shot')).toEqual(['size', 'alpha', 'palette'])
    expect(checks('background')).toEqual(['size', 'alpha', 'palette'])
  })

  it('leaves the body gate off the shots, the explosion, and the background', async () => {
    const slots = [
      { name: 'player-shot', width: 4, height: 8 },
      { name: 'enemy-shot', width: 4, height: 8 },
      { name: 'explosion', width: 8, height: 8 },
    ]
    await writeFile(join(folder, 'asset-slots.json'), JSON.stringify({ slots }))
    const files = new Map(slots.map((s) => [s.name, picture(s.width, s.height, block(s.width, s.height))]))
    const { result } = await run({ files, scores: [80, 80, 80] })
    for (const s of result.slots) {
      expect(s.gates.map((g) => g.check)).toEqual(['size', 'alpha', 'palette'])
    }
  })

  it('names the alpha gate and its reason for a half-transparent pixel', async () => {
    const files = goodFiles()
    files.set(
      'enemy-shot',
      picture(4, 8, (x, y) => (x === 1 && y === 1 ? [200, 30, 30, 128] : block(4, 8)(x, y))),
    )
    const { result } = await run({ files })
    expect(result.result).toBe('fail')
    const failed = slot(result, 'enemy-shot')
    expect(failed.pass).toBe(false)
    const gate = failed.gates.find((g) => g.check === 'alpha')
    expect(gate?.verdict.pass).toBe(false)
    expect(gate?.verdict.reason).toBe('1 pixel is not fully transparent or fully opaque.')
    expect(result.slots.filter((s) => !s.pass).map((s) => s.slot)).toEqual(['enemy-shot'])
  })

  it('needs an opaque background', async () => {
    const files = goodFiles()
    files.set(
      'background',
      picture(12, 12, (x) => (x === 0 ? undefined : GREEN)),
    )
    const { result } = await run({ files })
    expect(slot(result, 'background').gates.find((g) => g.check === 'alpha')?.verdict.reason).toBe(
      '12 pixels are not fully opaque.',
    )
    expect(result.result).toBe('fail')
  })

  it('checks the size against the manifest', async () => {
    const files = goodFiles()
    files.set('enemy-a', picture(9, 8, block(9, 8)))
    const { result } = await run({ files })
    expect(slot(result, 'enemy-a').gates.find((g) => g.check === 'size')?.verdict.reason).toBe(
      'The picture is 9 x 8 pixels, not 8 x 8.',
    )
  })

  it('passes the settings of the run to each gate', async () => {
    const gates = {
      ...GATES,
      palette: { colours: 1 },
      setPalette: { colours: 1 },
    }
    const { result } = await run({ run: runFacts({ gates }) })
    expect(slot(result, 'enemy-a').gates.find((g) => g.check === 'palette')?.verdict.reason).toBe(
      'The picture has 2 colours, more than 1.',
    )
    const set = result.setGates.find((g) => g.check === 'setPalette')
    expect(set?.verdict).toMatchObject({ pass: false, reason: expect.stringContaining('more than 1') as string })
  })

  it('passes the settings of the pair and of the series to the set checks', async () => {
    const gates = { ...GATES, pair: { differ: 99 }, series: { ...GATES.series, keep2Min: 90 } }
    const { result } = await run({ run: runFacts({ gates }) })
    const verdict = (check: string) => {
      const found = result.setGates.find((g) => g.check === check)?.verdict
      return found === 'skipped' ? undefined : found
    }
    expect(verdict('pair')?.pass).toBe(false)
    expect(verdict('series')?.reason).toContain('shield-block-2 keeps')
    expect(result.result).toBe('fail')
  })

  it('refuses a gate set with an unknown check before any model call', async () => {
    const facts = runFacts({ gates: { ...GATES, margn: {} } })
    const { call, calls } = fakeCall([], 0)
    await expect(finalCheck({ run: facts, folder, files: goodFiles(), call, criteriaMark: 'm' })).rejects.toThrow(
      'the gate set of the run has an unknown check: margn',
    )
    expect(calls).toMatchObject({ pictures: 0, sets: [], checks: 0 })
    expect(vi.mocked(madeInWishem)).not.toHaveBeenCalled()
  })

  it('refuses a gate set with the margin gate before any model call', async () => {
    const { call, calls } = fakeCall([], 0)
    await expect(
      finalCheck({
        run: runFacts({ gates: { ...GATES, margin: { margin: 1, min: 15, max: 90 } } }),
        folder,
        files: goodFiles(),
        call,
        criteriaMark: 'm',
      }),
    ).rejects.toThrow('the gate set of the run has an unknown check: margin')
    expect(calls).toMatchObject({ pictures: 0, sets: [], checks: 0 })
  })

  it('refuses an empty gate set before any model call', async () => {
    const { call, calls } = fakeCall([], 0)
    await expect(
      finalCheck({ run: runFacts({ gates: {} }), folder, files: goodFiles(), call, criteriaMark: 'm' }),
    ).rejects.toThrow('the gate set of the run has no check: palette, body, setPalette, pair, series')
    expect(calls).toMatchObject({ pictures: 0, sets: [], checks: 0 })
  })

  it('runs size and alpha on each slot when the gate set has no entry for them', async () => {
    const { size: _size, alpha: _alpha, ...gates } = GATES
    const files = goodFiles()
    files.set('enemy-a', picture(6, 6, block(6, 6)))
    const { result } = await run({ run: runFacts({ gates }), files })
    expect(slot(result, 'enemy-a').gates.map((g) => g.check)).toEqual(['size', 'alpha', 'palette', 'body'])
    expect(slot(result, 'enemy-a').gates.find((g) => g.check === 'size')?.verdict.pass).toBe(false)
  })

  it('fails a slot that the made check fails, and gives the outcome', async () => {
    vi.mocked(madeInWishem).mockResolvedValue(
      new Map<string, Made>(NAMES.map((n) => [n, n === 'enemy-a' ? 'from a file' : 'ok'])),
    )
    const { result } = await run({})
    expect(slot(result, 'enemy-a')).toMatchObject({ made: 'from a file', pass: false })
    expect(slot(result, 'enemy-a').judge?.score).toBe(80)
    expect(result.result).toBe('fail')
    expect(vi.mocked(madeInWishem)).toHaveBeenCalledWith(folder, NAMES, expect.any(Map))
  })

  it('treats a slot that the made check does not name as not made by a pipeline', async () => {
    vi.mocked(madeInWishem).mockResolvedValue(new Map())
    const { result } = await run({})
    expect(slot(result, 'enemy-a').made).toBe('not the result of a pipeline')
  })

  it('passes a picture score at the threshold and fails one below it', async () => {
    const scores = NAMES.map((n) =>
      n === 'enemy-a' ? 59.9
      : n === 'player-ship' ? 60
      : 80,
    )
    const { result } = await run({ scores })
    expect(slot(result, 'player-ship').pass).toBe(true)
    expect(slot(result, 'enemy-a').pass).toBe(false)
    expect(result.result).toBe('fail')
  })

  it('judges one slot in each call, in the order of the manifest', async () => {
    const scores = NAMES.map((_n, i) => 70 + i)
    const { result, calls } = await run({ scores })
    expect(calls.pictures).toBe(NAMES.length)
    expect(result.slots.map((s) => s.judge?.score)).toEqual(scores)
  })

  it('judges the set on all slots, named by slot, and fails a score below the threshold', async () => {
    const { result, calls } = await run({ setScore: 49.9 })
    expect(calls.sets).toEqual([{ names: NAMES, images: NAMES.length }])
    expect(result.result).toBe('fail')
    expect(result.slots.every((s) => s.pass)).toBe(true)
  })

  it('passes a set score at the threshold', async () => {
    const { result } = await run({ setScore: 50 })
    expect(result.result).toBe('pass')
  })

  it('gives no-result when the model command fails', async () => {
    const call: ModelCall = () => Promise.reject(new ModelCommandError('The safety stop of the model calls is 3.'))
    const result = await finalCheck({ run: runFacts(), folder, files: goodFiles(), call, criteriaMark: 'mark-1' })
    expect(result.result).toBe('no-result')
    expect(result.slots[0].judge?.problem).toContain('The safety stop of the model calls is 3.')
  })

  it('fails the gates of a slot with a broken PNG and goes on with the others', async () => {
    const files = goodFiles()
    files.set('enemy-a', new Uint8Array([1, 2, 3]))
    const { result } = await run({ files })
    const broken = slot(result, 'enemy-a')
    expect(broken.pass).toBe(false)
    expect(broken.judge).toBeUndefined()
    expect(broken.gates.length).toBeGreaterThan(0)
    expect(broken.gates.every((g) => !g.verdict.pass && g.verdict.reason === 'The picture is not a PNG file.')).toBe(
      true,
    )
    expect(slot(result, 'player-ship').pass).toBe(true)
    expect(result.result).toBe('fail')
  })

  it('fails a slot with no file as a broken PNG', async () => {
    const files = goodFiles()
    files.delete('player-ship')
    const { result } = await run({ files })
    expect(slot(result, 'player-ship').gates[0].verdict.reason).toBe('The picture is not a PNG file.')
    expect(slot(result, 'player-ship').sha256).toBe('')
  })

  it('runs a dry run of 2 slots with the set checks skipped', async () => {
    const { result, calls } = await run({
      run: runFacts({ slots: ['enemy-a', 'shield-block'] }),
      scores: [80, 80],
    })
    expect(result.slots.map((s) => s.slot)).toEqual(['enemy-a', 'shield-block'])
    expect(result.setGates.map((g) => [g.check, g.verdict === 'skipped' ? g.verdict : g.verdict.pass])).toEqual([
      ['setPalette', true],
      ['pair', 'skipped'],
      ['series', 'skipped'],
    ])
    expect(calls.sets).toEqual([{ names: ['enemy-a', 'shield-block'], images: 2 }])
    expect(result.result).toBe('pass')
    expect(vi.mocked(madeInWishem)).toHaveBeenCalledWith(folder, ['enemy-a', 'shield-block'], expect.any(Map))
  })

  it('runs the pair and the series checks of a dry run on the gate files, and judges no gate file', async () => {
    const all = goodFiles()
    const gateFiles = new Map(
      ['enemy-a-2', 'shield-block-2', 'shield-block-3'].map((n) => [n, all.get(n) as Uint8Array]),
    )
    const { result, calls } = await run({
      run: runFacts({ slots: ['enemy-a', 'shield-block'] }),
      files: new Map(['enemy-a', 'shield-block'].map((n) => [n, all.get(n) as Uint8Array])),
      gateFiles,
      scores: [80, 80],
    })
    expect(result.slots.map((s) => s.slot)).toEqual(['enemy-a', 'shield-block'])
    expect(result.setGates.map((g) => [g.check, g.verdict === 'skipped' ? g.verdict : g.verdict.pass])).toEqual([
      ['setPalette', true],
      ['pair', true],
      ['series', true],
    ])
    expect(calls.pictures).toBe(2)
    expect(calls.sets).toEqual([{ names: ['enemy-a', 'shield-block'], images: 2 }])
    expect(result.result).toBe('pass')
  })

  it('fails a dry run when the pair check fails on a gate file', async () => {
    const all = goodFiles()
    const { result } = await run({
      run: runFacts({ slots: ['enemy-a'] }),
      files: new Map([['enemy-a', all.get('enemy-a') as Uint8Array]]),
      gateFiles: new Map([['enemy-a-2', all.get('enemy-a') as Uint8Array]]),
      scores: [80],
    })
    expect(result.setGates.find((g) => g.check === 'pair')).toMatchObject({ verdict: { pass: false }, advisory: true })
    expect(result.result).toBe('pass')
  })

  it('counts a failed pair check when both slots are in the run', async () => {
    const files = goodFiles()
    files.set('enemy-a-2', files.get('enemy-a') as Uint8Array)
    const { result } = await run({ run: runFacts({ slots: ['enemy-a', 'enemy-a-2'] }), files, scores: [80, 80] })
    const pair = result.setGates.find((g) => g.check === 'pair')
    expect(pair?.verdict).toMatchObject({ pass: false })
    expect(pair?.advisory).toBeUndefined()
    expect(result.result).toBe('fail')
  })

  it('skips the pair check when a gate file is not a PNG file', async () => {
    const all = goodFiles()
    const { result } = await run({
      run: runFacts({ slots: ['enemy-a'] }),
      files: new Map([['enemy-a', all.get('enemy-a') as Uint8Array]]),
      gateFiles: new Map([['enemy-a-2', new Uint8Array([1, 2, 3])]]),
      scores: [80],
    })
    expect(result.setGates.find((g) => g.check === 'pair')?.verdict).toBe('skipped')
  })

  it('fails when a set check fails', async () => {
    const files = goodFiles()
    files.set('enemy-a-2', files.get('enemy-a') as Uint8Array)
    const { result } = await run({ files })
    expect(result.setGates.find((g) => g.check === 'pair')?.verdict).toMatchObject({ pass: false })
    expect(result.result).toBe('fail')
  })

  it('names the scripts that can reach the criteria and keeps the result', async () => {
    await writeFile(join(folder, 'workbench', 'scripts', 'Peek.ts'), "const f = 'criteria.txt'\n")
    const { result } = await run({})
    expect(result.criteriaReachable).toEqual(['workbench/scripts/Peek.ts'])
    expect(result.result).toBe('pass')
  })

  it('refuses a run with no thresholds', async () => {
    const facts = runFacts({ thresholds: { picture: null, set: 50 } })
    await expect(run({ run: facts })).rejects.toThrow('the run has no thresholds')
  })
})
