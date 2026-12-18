import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readPng, writePng } from '@thrashplay/wishem-art-judge'
import { loadJudge, type ModelCall } from '@thrashplay/wishem-image-pipeline/node'
import { sceneOf } from '@thrashplay/wishem-trial-game'
import { ModelCommandError } from '@thrashplay/wishem-scripts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createJudgeCache } from './judge-cache.js'
import { finalCheck, finalCheckGates, gateOnlySlots, seamPairs } from './final-check.js'
import { madeInWishem, type Made } from './made.js'
import { drawScreenshot } from './scene.js'
import type { RunFacts } from './run.js'

vi.mock('./made.js', () => ({ madeInWishem: vi.fn() }))

const FRAMES = (name: string, count = 4): string[] => [
  name,
  ...Array.from({ length: count - 1 }, (_, i) => `${name}-${String(i + 2)}`),
]
const FLOOR_TILES: Record<string, string> = {
  '.': 'floor-base',
  ':': 'floor-base-2',
  p: 'floor-patch',
  q: 'floor-patch-2',
  n: 'floor-edge-n',
  e: 'floor-edge-e',
  s: 'floor-edge-s',
  w: 'floor-edge-w',
  A: 'floor-corner-nw',
  B: 'floor-corner-ne',
  C: 'floor-corner-se',
  D: 'floor-corner-sw',
}
const TILE = 4

const SLOTS = [
  { name: 'player-ship', width: 8, height: 8 },
  ...['enemy-a', 'enemy-b', 'enemy-c'].flatMap((name) => FRAMES(name).map((n) => ({ name: n, width: 8, height: 8 }))),
  { name: 'player-shot', width: 4, height: 8 },
  { name: 'enemy-shot', width: 4, height: 8 },
  ...FRAMES('explosion').map((name) => ({ name, width: 8, height: 8 })),
  ...FRAMES('shield-block', 3).map((name) => ({ name, width: 8, height: 8 })),
  { name: 'lives-icon', width: 8, height: 8 },
  ...Object.values(FLOOR_TILES).map((name) => ({ name, width: TILE, height: TILE })),
]
const NAMES = SLOTS.map(({ name }) => name)
const FLOOR_NAMES = Object.values(FLOOR_TILES)

const MANIFEST = {
  slots: SLOTS.map((s) => ({ ...s, description: '' })),
  animations: [
    ...['enemy-a', 'enemy-b', 'enemy-c'].map((name) => ({ name, frames: FRAMES(name), loop: true, frameTicks: null })),
    { name: 'explosion', frames: FRAMES('explosion'), loop: false, frameTicks: 2 },
  ],
  floor: {
    tile: TILE,
    columns: 3,
    rows: 2,
    patch: { column: 1, row: 0, size: 1 },
    tiles: FLOOR_TILES,
    layout: ['.:p', '.nA'],
  },
}

type Painter = (x: number, y: number) => readonly number[] | undefined

const RED = [200, 30, 30, 255]
const BLUE = [30, 30, 200, 255]
const LIGHT = [230, 230, 230, 255]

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

/**
 * The red square of the explosion: the frame number 1 to 4 gives 2, 4, 6, and 5 pixels.
 */
const burst =
  (frame: number): Painter =>
  (x, y) => {
    const side = frame === 4 ? 5 : frame * 2
    return x < side && y < side ? RED : undefined
  }

const goodPicture = (name: string, width: number, height: number): Uint8Array => {
  const frame = /-(\d)$/.exec(name)
  const n = frame === null ? 1 : Number(frame[1])
  if (FLOOR_NAMES.includes(name)) {
    return picture(width, height, () => LIGHT)
  }
  if (name.startsWith('explosion')) {
    return picture(width, height, burst(n))
  }
  if (name.startsWith('shield-block')) {
    return picture(
      width,
      height,
      block(
        width,
        height,
        false,
        n === 1 ? 6
        : n === 2 ? 4
        : 2,
      ),
    )
  }
  return picture(width, height, block(width, height, n % 2 === 0))
}

const goodFiles = (): Map<string, Uint8Array> =>
  new Map(SLOTS.map(({ name, width, height }) => [name, goodPicture(name, width, height)]))

const GATES = {
  size: {},
  alpha: {},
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

/**
 * The set gates of a run of all slots, in order, as `[check, on]`.
 */
const SET_GATES: [string, string | undefined][] = [
  ['setPalette', undefined],
  ...['enemy-a', 'enemy-b', 'enemy-c', 'explosion'].map((name): [string, string] => ['frames', name]),
  ['growth', 'explosion'],
  ...['enemy-a', 'enemy-b', 'enemy-c'].map((name): [string, string] => ['sizeSteady', name]),
  ['series', 'shield-block'],
  ...['enemy-a', 'enemy-b', 'enemy-c', 'explosion'].map((name): [string, string] => ['artifacts.lines', name]),
  ['seams', undefined],
  ...NAMES.filter((name) => !FLOOR_NAMES.includes(name)).map((name): [string, string] => ['contrast', name]),
]

const runFacts = (over: Partial<RunFacts> = {}): RunFacts => ({
  trial: 't',
  run: 1,
  pin: 'p',
  gatewayPort: 1,
  limits: { runUsd: 1, slotUsd: 1, minutes: 1, modelCalls: 100 },
  slots: 'all',
  thresholds: { picture: 60, animation: 60, screenshot: 60, set: 50 },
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
  animations: { text: string; images: number }[]
  screenshots: { text: string; images: Uint8Array[] }[]
  order: string[]
}

interface Scores {
  animation?: Readonly<Record<string, number>> | number
  screenshot?: number
  // A text in place of the answer, by the kind of the call.
  broken?: 'animation' | 'screenshot'
}

const answer = (score: number, note = 'The shape is clear.') =>
  Promise.resolve({ text: JSON.stringify({ score, notes: [note] }), tokens: 1 })

/**
 * A model call: the pictures get `scores` in order, the set gets `setScore`, a leak check says no leak.
 */
const fakeCall = (
  scores: readonly number[],
  setScore: number,
  more: Scores = {},
): { call: ModelCall; calls: Calls } => {
  const calls: Calls = { pictures: 0, asks: [], sets: [], checks: 0, animations: [], screenshots: [], order: [] }
  const call: ModelCall = (request) => {
    if (request.images.length === 0) {
      calls.checks += 1
      return Promise.resolve({ text: JSON.stringify({ leak: false, reason: '' }), tokens: 1 })
    }
    if (request.text.startsWith('Animation: ')) {
      const name = /^Animation: ([^.]+)\./.exec(request.text)?.[1] ?? ''
      calls.animations.push({ text: request.text, images: request.images.length })
      calls.order.push(`animation:${name}`)
      if (more.broken === 'animation') {
        return Promise.resolve({ text: 'not json', tokens: 1 })
      }
      const given = more.animation
      return answer(typeof given === 'number' ? given : (given?.[name] ?? 80), 'The frames keep one body.')
    }
    if (request.text.startsWith('Screenshot: ')) {
      calls.screenshots.push({ text: request.text, images: [...request.images] })
      calls.order.push('screenshot')
      return more.broken === 'screenshot' ?
          Promise.resolve({ text: 'not json', tokens: 1 })
        : answer(more.screenshot ?? 80, 'The stage is readable.')
    }
    if (request.text.includes('a.png:')) {
      calls.order.push('set')
      calls.sets.push({
        names: [...request.text.matchAll(/^(?:.|p\d+)\.png: (.*)$/gm)].map((m) => m[1]),
        images: request.images.length,
      })
      return Promise.resolve({ text: JSON.stringify({ score: setScore, notes: ['The set is even.'] }), tokens: 1 })
    }
    const score = scores[calls.pictures] ?? 0
    calls.pictures += 1
    calls.order.push('picture')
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
  await writeFile(join(folder, 'asset-slots.json'), JSON.stringify(MANIFEST))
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
  more?: Scores
  criteria?: string
}) => {
  const { call, calls } = fakeCall(o.scores ?? NAMES.map(() => 80), o.setScore ?? 70, o.more)
  const result = await finalCheck({
    run: o.run ?? runFacts(),
    folder,
    files: o.files ?? goodFiles(),
    ...(o.gateFiles === undefined ? {} : { gateFiles: o.gateFiles }),
    call,
    criteriaMark: 'mark-1',
    ...(o.criteria === undefined ? {} : { criteria: o.criteria }),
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
    expect(result.thresholds).toEqual({ picture: 60, animation: 60, screenshot: 60, set: 50 })
    expect(result.criteriaReachable).toEqual([])
    expect(result.judge).toBe((await loadJudge()).judgeVersion(runFacts().judge, 'mark-1'))
    expect(calls.pictures).toBe(NAMES.length)
    expect(result.setGates.map((g) => [g.check, g.on, g.verdict === 'skipped' ? g.verdict : g.verdict.pass])).toEqual(
      SET_GATES.map(([check, on]) => [check, on, true]),
    )
  })

  it('gives the slot name and the size of each picture to the picture judge', async () => {
    const { calls } = await run({})
    expect(calls.asks).toHaveLength(NAMES.length)
    expect(calls.asks[0]).toContain('Slot: player-ship. Size: 8 x 8 pixels.')
    expect(calls.asks[NAMES.indexOf('enemy-shot')]).toContain('Slot: enemy-shot. Size: 4 x 8 pixels.')
    expect(calls.sets[0].names).toEqual(NAMES)
  })

  it('gives the sha256 of each frozen file', async () => {
    const files = goodFiles()
    const { result } = await run({ files })
    const bytes = files.get('enemy-a') as Uint8Array
    expect(slot(result, 'enemy-a').sha256).toBe(createHash('sha256').update(bytes).digest('hex'))
  })

  it('runs the gates of a slot of D7', async () => {
    const { result } = await run({})
    const checks = (name: string) => slot(result, name).gates.map((g) => g.check)
    expect(checks('player-ship')).toEqual(['size', 'alpha', 'palette', 'body', 'artifacts.lines'])
    expect(checks('enemy-a-3')).toEqual(['size', 'alpha', 'palette', 'body', 'artifacts.lines'])
    expect(checks('lives-icon')).toEqual(['size', 'alpha', 'palette', 'body', 'artifacts.lines'])
  })

  it('leaves the body gate off the shots, the explosion frames, and the floor tiles', async () => {
    const { result } = await run({})
    const off = ['player-shot', 'enemy-shot', ...FRAMES('explosion'), ...FLOOR_NAMES]
    for (const name of off) {
      expect(slot(result, name).gates.map((g) => g.check)).not.toContain('body')
    }
  })

  it('leaves the lines gate off the shots and the floor tiles', async () => {
    const { result } = await run({})
    for (const name of ['player-shot', 'enemy-shot', ...FLOOR_NAMES]) {
      expect(slot(result, name).gates.map((g) => g.check)).not.toContain('artifacts.lines')
    }
    expect(slot(result, FRAMES('explosion')[0]).gates.map((g) => g.check)).toContain('artifacts.lines')
  })

  it('gives alpha with opaque to a floor tile only, and passes a fully opaque tile', async () => {
    const { result } = await run({})
    expect(slot(result, 'floor-base').gates.find((g) => g.check === 'alpha')?.verdict.pass).toBe(true)
    const files = goodFiles()
    files.set(
      'player-ship',
      picture(8, 8, () => LIGHT),
    )
    const again = await run({ files })
    expect(slot(again.result, 'player-ship').gates.find((g) => g.check === 'alpha')?.verdict.pass).toBe(true)
  })

  it('names the alpha gate for a floor tile with a transparent pixel', async () => {
    const files = goodFiles()
    files.set(
      'floor-patch',
      picture(TILE, TILE, (x, y) => (x === 0 && y === 0 ? undefined : LIGHT)),
    )
    const { result } = await run({ files })
    expect(result.result).toBe('fail')
    expect(slot(result, 'floor-patch').gates.find((g) => g.check === 'alpha')?.verdict.reason).toBe(
      '1 pixel is not fully opaque.',
    )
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

  it('passes the settings of frames and of the series to the set gates', async () => {
    const gates = { ...GATES, frames: { differMin: 99, differMax: 100 }, series: { ...GATES.series, keep2Min: 90 } }
    const { result } = await run({ run: runFacts({ gates }) })
    const verdict = (check: string, on: string) => {
      const found = result.setGates.find((g) => g.check === check && g.on === on)?.verdict
      return found === 'skipped' ? undefined : found
    }
    expect(verdict('frames', 'enemy-a')?.pass).toBe(false)
    expect(verdict('series', 'shield-block')?.reason).toContain('shield-block-2 keeps')
    expect(result.result).toBe('fail')
  })

  it('gives the explosion its own range of frame difference', async () => {
    const gates = {
      ...GATES,
      frames: { differMin: 99, differMax: 100, explosionDifferMin: 0, explosionDifferMax: 100 },
    }
    const { result } = await run({ run: runFacts({ gates }) })
    const verdict = (on: string) => result.setGates.find((g) => g.check === 'frames' && g.on === on)?.verdict
    expect(verdict('explosion')).toMatchObject({ pass: true })
    expect(verdict('enemy-a')).toMatchObject({ pass: false })
  })

  it('keeps the silhouette of an enemy animation within the setting and leaves the explosion free', async () => {
    const gates = { ...GATES, frames: { ...GATES.frames, silhouette: 0 } }
    const { result } = await run({ run: runFacts({ gates }) })
    const verdict = (on: string) => result.setGates.find((g) => g.check === 'frames' && g.on === on)?.verdict
    expect(verdict('enemy-a')).toMatchObject({ pass: true })
    expect(verdict('explosion')).toMatchObject({ pass: true })
  })

  it('fails an enemy frame whose box is outside the default silhouette of 10 percent', async () => {
    const files = goodFiles()
    files.set('enemy-a-2', picture(8, 8, block(8, 8, true, 5)))
    const gates = { ...GATES, frames: { differMin: 0, differMax: 100 } }
    const { result } = await run({ run: runFacts({ gates }), files })
    const verdict = (on: string) => result.setGates.find((g) => g.check === 'frames' && g.on === on)?.verdict
    expect(verdict('enemy-a')).toMatchObject({ pass: false })
    expect((verdict('enemy-a') as { reason?: string } | undefined)?.reason).toContain(
      'has a box of 30 pixels, not within 10 percent of the 36 of enemy-a',
    )
    expect(verdict('enemy-b')).toMatchObject({ pass: true })
  })

  it('gives the enemy animations the frame difference range of 15 to 55 percent by default', async () => {
    const flicker = (...k: number[]): Map<string, Uint8Array> => {
      const files = goodFiles()
      k.forEach((n, i) =>
        files.set(
          i === 0 ? 'enemy-a' : `enemy-a-${String(i + 1)}`,
          picture(8, 8, (x, y) => (y * 8 + x < n ? BLUE : RED)),
        ),
      )
      return files
    }
    const verdict = async (...k: number[]) => {
      const gates = { ...GATES, frames: {} }
      const { result } = await run({ run: runFacts({ gates }), files: flicker(...k) })
      return result.setGates.find((g) => g.check === 'frames' && g.on === 'enemy-a')?.verdict
    }
    expect(await verdict(0, 10, 0, 10)).toMatchObject({ pass: true })
    expect(await verdict(0, 35, 0, 35)).toMatchObject({ pass: true })
    expect(await verdict(0, 9, 0, 9)).toMatchObject({
      pass: false,
      reason: 'enemy-a differs from enemy-a-4 in 14.06 percent of the pixels, not 15 to 55 percent.',
    })
    expect(await verdict(0, 36, 0, 36)).toMatchObject({ pass: false })
  })

  it('gives the explosion 15 to 60 percent for the first two steps and 15 to 100 percent for the last', async () => {
    const files = (...k: number[]): Map<string, Uint8Array> => {
      const all = goodFiles()
      k.forEach((n, i) =>
        all.set(
          i === 0 ? 'explosion' : `explosion-${String(i + 1)}`,
          picture(8, 8, (x, y) => (y * 8 + x < n ? BLUE : RED)),
        ),
      )
      return all
    }
    const verdict = async (...k: number[]) => {
      const gates = { ...GATES, frames: {} }
      const { result } = await run({ run: runFacts({ gates }), files: files(...k) })
      return result.setGates.find((g) => g.check === 'frames' && g.on === 'explosion')?.verdict
    }
    expect(await verdict(0, 38, 0, 64)).toMatchObject({ pass: true })
    expect(await verdict(0, 39, 0, 64)).toMatchObject({
      pass: false,
      reason: 'explosion-2 differs from explosion in 60.94 percent of the pixels, not 15 to 60 percent.',
    })
    expect(await verdict(0, 38, 39, 64)).toMatchObject({ pass: false })
    expect(await verdict(0, 38, 0, 9)).toMatchObject({ pass: false })
  })

  it('reads explosionDifferMaxLast of the settings', async () => {
    const gates = { ...GATES, frames: { explosionDifferMaxLast: 50 } }
    const all = goodFiles()
    all.set(
      'explosion-4',
      picture(8, 8, () => BLUE),
    )
    const { result } = await run({ run: runFacts({ gates }), files: all })
    const frames = result.setGates.find((g) => g.check === 'frames' && g.on === 'explosion')?.verdict
    expect(frames).toMatchObject({ pass: false })
  })

  it('runs the gate sizeSteady on each enemy animation and not on the explosion', async () => {
    const files = goodFiles()
    files.set('enemy-a-3', picture(8, 8, block(8, 8, false, 2)))
    const gates = { ...GATES, frames: { differMin: 0, differMax: 100 } }
    const { result } = await run({ run: runFacts({ gates }), files })
    const found = result.setGates.filter((g) => g.check === 'sizeSteady')
    expect(found.map((g) => g.on)).toEqual(['enemy-a', 'enemy-b', 'enemy-c'])
    expect(found[0].verdict).toMatchObject({
      pass: false,
      reason: 'frame 3: 12 opaque pixels vs 36 in the others.',
    })
    expect(found[1].verdict).toMatchObject({ pass: true })
    expect(result.result).toBe('fail')
  })

  it('passes the settings of sizeSteady to the gate', async () => {
    const files = goodFiles()
    files.set('enemy-a-3', picture(8, 8, block(8, 8, false, 4)))
    const gates = { ...GATES, frames: { differMin: 0, differMax: 100 } }
    const verdict = async (sizeSteady: Record<string, number>) =>
      (await run({ run: runFacts({ gates: { ...gates, sizeSteady } }), files })).result.setGates.find(
        (g) => g.check === 'sizeSteady' && g.on === 'enemy-a',
      )?.verdict
    expect(await verdict({ ratio: 1.3, height: 100 })).toMatchObject({ pass: false })
    expect(await verdict({ ratio: 2, height: 100 })).toMatchObject({ pass: true })
    expect(await verdict({ ratio: 2, height: 10 })).toMatchObject({ pass: false })
  })

  it('refuses a gate set of trial 1 with pair before any model call', async () => {
    const { call, calls } = fakeCall([], 0)
    await expect(
      finalCheck({
        run: runFacts({ gates: { ...GATES, pair: { differ: 8 } } }),
        folder,
        files: goodFiles(),
        call,
        criteriaMark: 'm',
      }),
    ).rejects.toThrow('the gate set of the run has an unknown check: pair')
    expect(calls).toMatchObject({ pictures: 0, sets: [], checks: 0 })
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
    ).rejects.toThrow(
      'the gate set of the run has no check: palette, body, setPalette, frames, growth, sizeSteady, series, seams, contrast, artifacts.lines',
    )
    expect(calls).toMatchObject({ pictures: 0, sets: [], checks: 0 })
  })

  it('runs size and alpha on each slot when the gate set has no entry for them', async () => {
    const { size: _size, alpha: _alpha, ...gates } = GATES
    const files = goodFiles()
    files.set('enemy-a', picture(6, 6, block(6, 6)))
    const { result } = await run({ run: runFacts({ gates }), files })
    expect(slot(result, 'enemy-a').gates.map((g) => g.check)).toEqual([
      'size',
      'alpha',
      'palette',
      'body',
      'artifacts.lines',
    ])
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
    const scores = NAMES.map((_n, i) => 60 + i)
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

  it('runs a dry run of 2 slots with the set gates of other slots skipped', async () => {
    const { result, calls } = await run({
      run: runFacts({ slots: ['enemy-a', 'shield-block'] }),
      scores: [80, 80],
    })
    expect(result.slots.map((s) => s.slot)).toEqual(['enemy-a', 'shield-block'])
    expect(result.setGates.map((g) => [g.check, g.on, g.verdict === 'skipped' ? g.verdict : g.verdict.pass])).toEqual([
      ['setPalette', undefined, true],
      ...['enemy-a', 'enemy-b', 'enemy-c', 'explosion'].map((name) => ['frames', name, 'skipped']),
      ['growth', 'explosion', 'skipped'],
      ...['enemy-a', 'enemy-b', 'enemy-c'].map((name) => ['sizeSteady', name, 'skipped']),
      ['series', 'shield-block', 'skipped'],
      ...['enemy-a', 'enemy-b', 'enemy-c', 'explosion'].map((name) => ['artifacts.lines', name, 'skipped']),
      ['seams', undefined, 'skipped'],
      ['contrast', 'enemy-a', 'skipped'],
      ['contrast', 'shield-block', 'skipped'],
    ])
    expect(calls.sets).toEqual([{ names: ['enemy-a', 'shield-block'], images: 2 }])
    expect(result.result).toBe('pass')
    expect(vi.mocked(madeInWishem)).toHaveBeenCalledWith(folder, ['enemy-a', 'shield-block'], expect.any(Map))
  })

  it('runs the set gates of a dry run on the gate files, and judges no gate file', async () => {
    const all = goodFiles()
    const runSlots = ['enemy-a', 'shield-block']
    const gateFiles = new Map(gateOnlySlots(runSlots, MANIFEST).map((n) => [n, all.get(n) as Uint8Array]))
    const { result, calls } = await run({
      run: runFacts({ slots: runSlots }),
      files: new Map(runSlots.map((n) => [n, all.get(n) as Uint8Array])),
      gateFiles,
      scores: [80, 80],
    })
    const gate = (check: string, on?: string) => result.setGates.find((g) => g.check === check && g.on === on)
    expect(gate('frames', 'enemy-a')).toMatchObject({ verdict: { pass: true }, advisory: true })
    expect(gate('series', 'shield-block')).toMatchObject({ verdict: { pass: true }, advisory: true })
    expect(gate('seams')).toMatchObject({ verdict: { pass: true }, advisory: true })
    expect(gate('contrast', 'enemy-a')).toMatchObject({ verdict: { pass: true }, advisory: true })
    expect(gate('contrast', 'shield-block')).toMatchObject({ verdict: { pass: true }, advisory: true })
    expect(gate('frames', 'enemy-b')).toMatchObject({ verdict: { pass: true }, advisory: true })
    expect(calls.pictures).toBe(2)
    expect(calls.sets).toEqual([{ names: runSlots, images: 2 }])
    expect(result.result).toBe('pass')
  })

  it('does not count a failed advisory gate', async () => {
    const all = goodFiles()
    const runSlots = ['enemy-a']
    const gateFiles = new Map(gateOnlySlots(runSlots, MANIFEST).map((n) => [n, all.get(n) as Uint8Array]))
    gateFiles.set('enemy-a-3', all.get('enemy-a-2') as Uint8Array)
    const { result } = await run({
      run: runFacts({ slots: runSlots }),
      files: new Map([['enemy-a', all.get('enemy-a') as Uint8Array]]),
      gateFiles,
      scores: [80],
    })
    expect(result.setGates.find((g) => g.check === 'frames' && g.on === 'enemy-a')).toMatchObject({
      verdict: { pass: false },
      advisory: true,
    })
    expect(result.result).toBe('pass')
  })

  it('counts a failed frames gate when each frame is in the run', async () => {
    const files = goodFiles()
    files.set('enemy-a-3', files.get('enemy-a-2') as Uint8Array)
    const { result } = await run({ files })
    const frames = result.setGates.find((g) => g.check === 'frames' && g.on === 'enemy-a')
    expect(frames?.verdict).toMatchObject({ pass: false, measures: { 'differ.enemy-a-3': 0 } })
    expect(frames?.advisory).toBeUndefined()
    expect(result.result).toBe('fail')
  })

  it('skips a gate when a gate file is not a PNG file', async () => {
    const all = goodFiles()
    const { result } = await run({
      run: runFacts({ slots: ['enemy-a'] }),
      files: new Map([['enemy-a', all.get('enemy-a') as Uint8Array]]),
      gateFiles: new Map([['enemy-a-2', new Uint8Array([1, 2, 3])]]),
      scores: [80],
    })
    expect(result.setGates.find((g) => g.check === 'frames' && g.on === 'enemy-a')?.verdict).toBe('skipped')
  })

  it('fails the seams gate for a black right column in floor-base, and names the pair', async () => {
    const files = goodFiles()
    files.set(
      'floor-base',
      picture(TILE, TILE, (x) => (x === TILE - 1 ? [0, 0, 0, 255] : LIGHT)),
    )
    const { result } = await run({ files })
    const seams = result.setGates.find((g) => g.check === 'seams')
    expect(seams?.on).toBeUndefined()
    expect(seams?.verdict).toMatchObject({
      pass: false,
      reason: expect.stringContaining('The seam of floor-base and floor-base-2 (right) is') as string,
    })
    expect(result.result).toBe('fail')
  })

  it('fails the contrast gate of a slot that has the lightness of a floor tile', async () => {
    const files = goodFiles()
    files.set(
      'enemy-b',
      picture(8, 8, () => [225, 225, 225, 255]),
    )
    const { result } = await run({ files })
    const gate = result.setGates.find((g) => g.check === 'contrast' && g.on === 'enemy-b')
    expect(gate?.verdict).toMatchObject({ pass: false })
    expect(result.result).toBe('fail')
  })

  it('names the scripts that can reach the criteria and keeps the result', async () => {
    await writeFile(join(folder, 'workbench', 'scripts', 'Peek.ts'), "const f = 'criteria.txt'\n")
    const { result } = await run({})
    expect(result.criteriaReachable).toEqual(['workbench/scripts/Peek.ts'])
    expect(result.result).toBe('pass')
  })

  it.each([
    ['picture', { picture: null, animation: 60, screenshot: 60, set: 50 }],
    ['animation', { picture: 60, animation: null, screenshot: 60, set: 50 }],
    ['screenshot', { picture: 60, animation: 60, screenshot: null, set: 50 }],
    ['set', { picture: 60, animation: 60, screenshot: 60, set: null }],
  ])('refuses a run with no %s threshold', async (_name, thresholds) => {
    await expect(run({ run: runFacts({ thresholds }) })).rejects.toThrow('the run has no thresholds')
  })
})

describe('finalCheck animations and screenshot', () => {
  const PICTURE_CALLS = NAMES.length

  it('runs the judges in the order of D6: the pictures, the animations, the screenshot, the set', async () => {
    const { calls } = await run({})
    expect(calls.order).toEqual([
      ...NAMES.map(() => 'picture'),
      'animation:enemy-a',
      'animation:enemy-b',
      'animation:enemy-c',
      'animation:explosion',
      'screenshot',
      'set',
    ])
  })

  it('judges each animation of a run of all slots with its four frames, its play, and its frame time', async () => {
    const { result, calls } = await run({})
    expect(result.animations.map(({ name, pass }) => [name, pass])).toEqual([
      ['enemy-a', true],
      ['enemy-b', true],
      ['enemy-c', true],
      ['explosion', true],
    ])
    expect(result.animations[0].judge.score).toBe(80)
    expect(calls.animations.map(({ images }) => images)).toEqual([4, 4, 4, 4])
    expect(calls.animations[0].text).toContain(
      'Animation: enemy-a. It plays in a loop. Each frame shows for one step of the game.',
    )
    expect(calls.animations[3].text).toContain('Animation: explosion. It plays one time. Each frame shows for 100 ms.')
    expect(calls.animations[3].text).toContain('d.png: explosion-4')
    expect(calls.pictures).toBe(PICTURE_CALLS)
  })

  it('judges no animation whose frame is not in the run', async () => {
    const { result, calls } = await run({ run: runFacts({ slots: ['player-ship', 'enemy-a'] }), scores: [80, 80] })
    expect(result.animations).toEqual([])
    expect(calls.animations).toEqual([])
  })

  it('judges no animation with a frame that is not a PNG file', async () => {
    const files = goodFiles()
    files.set('explosion-3', new Uint8Array([1, 2, 3]))
    const { result } = await run({ files })
    expect(result.animations.map(({ name }) => name)).toEqual(['enemy-a', 'enemy-b', 'enemy-c'])
  })

  it('gives the screenshot judge the picture of the scene from the files of the run and the gate files', async () => {
    const all = goodFiles()
    const runSlots = ['player-ship', 'enemy-a']
    const gateFiles = new Map(NAMES.filter((n) => !runSlots.includes(n)).map((n) => [n, all.get(n) as Uint8Array]))
    const { result, calls } = await run({
      run: runFacts({ slots: runSlots }),
      files: new Map(runSlots.map((n) => [n, all.get(n) as Uint8Array])),
      gateFiles,
      scores: [80, 80],
    })
    expect(calls.screenshots).toHaveLength(1)
    const sent = readPng(calls.screenshots[0].images[0])
    const expected = drawScreenshot(
      sceneOf(MANIFEST),
      new Map(NAMES.map((n) => [n, readPng(all.get(n) as Uint8Array)])),
    )
    expect([sent.width, sent.height]).toEqual([608, 688])
    expect(Buffer.from(sent.data).equals(Buffer.from(expected.data))).toBe(true)
    expect(calls.screenshots[0].text).toContain('Screenshot: 608 x 688 pixels. Slots in it: floor-base,')
    expect(calls.screenshots[0].text).toContain('lives-icon')
    expect(result.screenshot).toMatchObject({ pass: true, advisory: true })
  })

  it('draws no piece of a slot with a file that is not a PNG file, and judges the screenshot', async () => {
    const all = goodFiles()
    all.set('lives-icon', new Uint8Array([1, 2, 3]))
    const { result, calls } = await run({ files: all })
    expect(calls.screenshots[0].text).not.toContain('lives-icon')
    expect(result.screenshot?.judge.score).toBe(80)
  })

  it('does not give an advisory screenshot to a run of all slots', async () => {
    const { result } = await run({ more: { screenshot: 58 } })
    expect(result.screenshot).toMatchObject({ pass: false })
    expect(result.screenshot?.advisory).toBeUndefined()
    expect(result.result).toBe('fail')
  })

  it('does not count an advisory screenshot of a dry run in the result', async () => {
    const { result } = await run({
      run: runFacts({ slots: ['player-ship', 'enemy-a'] }),
      scores: [80, 80],
      more: { screenshot: 40 },
    })
    expect(result.screenshot).toMatchObject({ advisory: true })
    expect(result.screenshot?.judge.score).toBe(40)
    expect(result.result).toBe('pass')
  })

  it('fails the result for an animation below its threshold, and gives the score of each call (step 4)', async () => {
    const { result } = await run({ more: { animation: { 'enemy-c': 50 } }, scores: NAMES.map(() => 90) })
    expect(result.animations.map(({ name, judge, pass }) => [name, judge.score, pass])).toEqual([
      ['enemy-a', 80, true],
      ['enemy-b', 80, true],
      ['enemy-c', 50, false],
      ['explosion', 80, true],
    ])
    expect(result.slots.every((one) => one.pass)).toBe(true)
    expect(result.result).toBe('fail')
  })

  it('passes an animation at exactly its threshold', async () => {
    const { result } = await run({ more: { animation: 60 } })
    expect(result.animations.every(({ pass }) => pass)).toBe(true)
    expect(result.result).toBe('pass')
  })

  it('records the four thresholds and the version j3', async () => {
    const { result } = await run({})
    expect(result.thresholds).toEqual({ picture: 60, animation: 60, screenshot: 60, set: 50 })
    expect(result.judge.startsWith('j3/')).toBe(true)
  })

  it.each(['animation', 'screenshot'] as const)('gives no-result for a problem of the %s judge', async (broken) => {
    const { result } = await run({ more: { broken } })
    expect(result.result).toBe('no-result')
    const judge = broken === 'animation' ? result.animations[0].judge : result.screenshot?.judge
    expect(judge?.problem).toBeDefined()
  })

  it('scrubs the notes of the animation judge and the screenshot judge', async () => {
    const criteria = 'the frames keep one body and the stage is readable'
    const { result } = await run({ criteria })
    expect(result.animations[0].judge.notes).toEqual(['[removed].'])
    expect(result.screenshot?.judge.notes).toEqual(['The stage is readable.'])
  })
})

describe('seamPairs', () => {
  const floor = { ...MANIFEST.floor, tile: TILE }

  it('lists the pairs to the right and below for each cell of a 3 x 2 layout, in order', () => {
    expect(seamPairs({ ...floor, layout: ['.:p', 'qnA'] })).toEqual([
      { first: 'floor-base', second: 'floor-base-2', side: 'right' },
      { first: 'floor-base', second: 'floor-patch-2', side: 'below' },
      { first: 'floor-base-2', second: 'floor-patch', side: 'right' },
      { first: 'floor-base-2', second: 'floor-edge-n', side: 'below' },
      { first: 'floor-patch', second: 'floor-corner-nw', side: 'below' },
      { first: 'floor-patch-2', second: 'floor-edge-n', side: 'right' },
      { first: 'floor-edge-n', second: 'floor-corner-nw', side: 'right' },
    ])
  })

  it('lists each different pair one time, and a slot with itself is a pair', () => {
    expect(seamPairs({ ...floor, layout: ['..:', '..:'] })).toEqual([
      { first: 'floor-base', second: 'floor-base', side: 'right' },
      { first: 'floor-base', second: 'floor-base', side: 'below' },
      { first: 'floor-base', second: 'floor-base-2', side: 'right' },
      { first: 'floor-base-2', second: 'floor-base-2', side: 'below' },
    ])
  })
})

describe('gateOnlySlots', () => {
  it('gives each slot of the manifest that the run has not, in the order of the manifest', () => {
    const own = ['player-ship', 'enemy-a']
    expect(gateOnlySlots(own, MANIFEST)).toEqual(NAMES.filter((name) => !own.includes(name)))
    expect(gateOnlySlots(own, MANIFEST)).toContain('lives-icon')
    expect(gateOnlySlots(own, MANIFEST)).toContain('player-shot')
  })

  it('gives nothing for a run of all slots, and no slot of the run for a run of one floor tile', () => {
    expect(gateOnlySlots(NAMES, MANIFEST)).toEqual([])
    const floorOnly = gateOnlySlots(['floor-base'], MANIFEST)
    expect(floorOnly).not.toContain('floor-base')
    expect(floorOnly).toHaveLength(NAMES.length - 1)
  })
})

describe('finalCheckGates', () => {
  it('gives the gates of each slot and the set gates with no judge', async () => {
    const files = goodFiles()
    const pictures = NAMES.map((name) => ({ name, picture: readPng(files.get(name) as Uint8Array) }))
    const done = await finalCheckGates({
      manifest: MANIFEST,
      slots: ['enemy-a'],
      gates: GATES,
      pictures: pictures.filter(({ name }) => name === 'enemy-a'),
      gatePictures: pictures.filter(({ name }) => name !== 'enemy-a'),
    })
    expect(done.slots).toHaveLength(1)
    expect(done.slots[0].gates.map((g) => g.check)).toEqual(['size', 'alpha', 'palette', 'body', 'artifacts.lines'])
    expect(done.setGates.map((g) => [g.check, g.on])).toEqual([
      ['setPalette', undefined],
      ...['enemy-a', 'enemy-b', 'enemy-c', 'explosion'].map((name) => ['frames', name]),
      ['growth', 'explosion'],
      ...['enemy-a', 'enemy-b', 'enemy-c'].map((name) => ['sizeSteady', name]),
      ['series', 'shield-block'],
      ...['enemy-a', 'enemy-b', 'enemy-c', 'explosion'].map((name) => ['artifacts.lines', name]),
      ['seams', undefined],
      ['contrast', 'enemy-a'],
    ])
    expect(done.setGates.find((g) => g.check === 'frames' && g.on === 'enemy-b')?.advisory).toBe(true)
    expect(done.setGates.find((g) => g.check === 'setPalette')?.advisory).toBeUndefined()
  })
})

/**
 * A model call that holds each ask open for a few turns and tracks the highest count of open asks.
 */
const holding = (inner: ModelCall): { call: ModelCall; state: { open: number; max: number; asks: number } } => {
  const state = { open: 0, max: 0, asks: 0 }
  const call: ModelCall = async (request) => {
    state.open += 1
    state.asks += 1
    state.max = Math.max(state.max, state.open)
    for (let i = 0; i < 5; i += 1) {
      await Promise.resolve()
    }
    try {
      return await inner(request)
    } finally {
      state.open -= 1
    }
  }
  return { call, state }
}

describe('finalCheck concurrency', () => {
  const check = async (concurrency: number | undefined) => {
    const scores = NAMES.map((_n, i) => 60 + (i % 30))
    const { call } = fakeCall(scores, 70)
    const held = holding(call)
    const judge = { samples: 2, model: 'm', checkModel: 'c', ...(concurrency === undefined ? {} : { concurrency }) }
    const result = await finalCheck({
      run: runFacts({ judge }),
      folder,
      files: goodFiles(),
      call: held.call,
      criteriaMark: 'mark-1',
    })
    return { result, state: held.state }
  }

  it('runs the pictures, the animations, the screenshot, and the set at the same time, within the limit', async () => {
    const { state } = await check(4)
    expect(state.max).toBe(4)
  })

  it('gives the same result for the concurrency 1 and 8, with the same number of asks', async () => {
    const one = await check(1)
    const eight = await check(8)
    expect(one.state.max).toBe(1)
    expect(eight.state.max).toBe(8)
    expect(eight.state.asks).toBe(one.state.asks)
    expect(eight.result).toEqual(one.result)
  })
})

describe('finalCheck cache', () => {
  it('judges only the slots with a new picture in a second check, and marks the cached results', async () => {
    const cache = createJudgeCache(join(folder, 'judge-cache'))
    const first = holding(
      fakeCall(
        NAMES.map(() => 80),
        70,
      ).call,
    )
    const files = goodFiles()
    const options = { run: runFacts(), folder, call: first.call, criteriaMark: 'mark-1', cache }
    const one = await finalCheck({ ...options, files })
    expect(one.slots.every((s) => s.judge?.cached === undefined)).toBe(true)

    const second = holding(fakeCall([80], 70).call)
    const changed = new Map(files)
    changed.set(
      'player-ship',
      picture(8, 8, () => BLUE),
    )
    const two = await finalCheck({ ...options, call: second.call, files: changed })
    const fresh = two.slots.filter((s) => s.judge?.cached !== true).map((s) => s.slot)
    expect(fresh).toEqual(['player-ship'])
    expect(two.slots.filter((s) => s.judge?.cached === true).every((s) => s.judge?.tokens === 0)).toBe(true)
    expect(two.slots.find((s) => s.slot === 'enemy-a')?.judge?.score).toBe(80)
    // 1 picture + 4 animations + the screenshot + the set, each with 1 sample
    expect(second.state.asks).toBe(1 + 4 + 1 + 1)
  })
})
