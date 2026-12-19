import { createHash } from 'node:crypto'
import { readPng, writePng } from '@thrashplay/wishem-art-judge'
import {
  loadChecks,
  loadJudge,
  type Checks,
  type JudgeCache,
  type JudgeResult,
  type ModelCall,
  type NamedPicture,
  type Rgba,
  type SeamPair,
  type Verdict,
} from '@thrashplay/wishem-image-pipeline/node'
import { readAssetSlots, sceneOf, type AssetSlots, type SlotFloor } from '@thrashplay/wishem-trial-game'
import type { Made } from './made.js'
import { madeInWishem } from './made.js'
import type { RunFacts } from './run.js'
import { drawScreenshot, sceneSlots } from './scene.js'
import { scanScripts } from './scan-scripts.js'
import { scrubNote } from '@thrashplay/wishem-scripts'

export type { Made } from './made.js'

export interface SlotResult {
  slot: string
  sha256: string
  gates: readonly { check: string; verdict: Verdict }[]
  made: Made
  judge?: JudgeResult
  pass: boolean
}

export interface SetGate {
  check: string
  /**
   * The slot whose line shows a fail. No `on`: the line `set`.
   */
  on?: string
  verdict: Verdict | 'skipped'
  advisory?: true
}

export interface AnimationResult {
  name: string
  judge: JudgeResult
  pass: boolean
}

export interface ScreenshotResult {
  judge: JudgeResult
  pass: boolean
  /**
   * True when the scene holds a slot that is not a slot of the run. The score does not count.
   */
  advisory?: true
}

export interface SubmitResult {
  n: number
  at: string
  slots: readonly SlotResult[]
  animations: readonly AnimationResult[]
  screenshot?: ScreenshotResult
  set?: JudgeResult
  criteriaReachable: readonly string[]
  setGates: readonly SetGate[]
  thresholds: { picture: number; animation: number; screenshot: number; set: number }
  result: 'pass' | 'fail' | 'no-result'
  judge: string
  /**
   * The sha256 of the frozen file of each slot that only a set gate reads. The slot is not in the run.
   */
  gateSlots?: readonly { slot: string; sha256: string }[]
}

export const TICK_MS = 50
const NOT_PNG = 'The picture is not a PNG file.'
const NO_PIPELINE: Made = 'not the result of a pipeline'
const SERIES = ['shield-block', 'shield-block-2', 'shield-block-3']
const GROUNDS = ['floor-base', 'floor-base-2', 'floor-patch', 'floor-patch-2']
const LINES = 'artifacts.lines'
const NO_BODY = new Set(['player-shot', 'enemy-shot'])

const floorTiles = (manifest: AssetSlots): string[] => Object.values(manifest.floor.tiles)

/**
 * Each different pair of neighbouring cells of the layout, to the right and below, in the order of the layout.
 */
export const seamPairs = (floor: SlotFloor): SeamPair[] => {
  const pairs: SeamPair[] = []
  const seen = new Set<string>()
  const add = (first: string, second: string, side: SeamPair['side']) => {
    const key = [first, second, side].join('|')
    if (!seen.has(key)) {
      seen.add(key)
      pairs.push({ first, second, side })
    }
  }
  floor.layout.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const cell = floor.tiles[row.charAt(x)]
      if (x + 1 < row.length) {
        add(cell, floor.tiles[row.charAt(x + 1)], 'right')
      }
      if (y + 1 < floor.layout.length) {
        add(cell, floor.tiles[floor.layout[y + 1].charAt(x)], 'below')
      }
    }
  })
  return pairs
}

const SILHOUETTE = 10
const ENEMY_DIFFER = { min: 15, max: 55 }
const EXPLOSION_DIFFER = { min: 15, max: 60, maxLast: 100 }

/**
 * The settings of the frames gate for one animation. The explosion reads `explosionDifferMin`, `explosionDifferMax`, and `explosionDifferMaxLast` (the limit of the last step) and has no `silhouette` rule.
 */
const framesSettings = (
  animation: string,
  { explosionDifferMin, explosionDifferMax, explosionDifferMaxLast, ...own }: Partial<Settings> = {},
): Settings => {
  if (animation !== 'explosion') {
    return {
      ...own,
      differMin: own.differMin ?? ENEMY_DIFFER.min,
      differMax: own.differMax ?? ENEMY_DIFFER.max,
      silhouette: own.silhouette ?? SILHOUETTE,
    }
  }
  const { silhouette: _silhouette, ...rest } = own
  return {
    ...rest,
    differMin: explosionDifferMin ?? EXPLOSION_DIFFER.min,
    differMax: explosionDifferMax ?? EXPLOSION_DIFFER.max,
    differMaxLast: explosionDifferMaxLast ?? EXPLOSION_DIFFER.maxLast,
  }
}

interface SetEntry {
  check: string
  on?: string
  members: string[]
  run: (checks: Checks, set: NamedPicture[], settings: Settings) => Verdict
}

/**
 * The set gates of D8 for a run of the slots `names`, in order. `setPalette` is first and has the run slots as members.
 */
const setEntries = (manifest: AssetSlots, names: readonly string[]): SetEntry[] => {
  const tiles = floorTiles(manifest)
  const entries: SetEntry[] = [
    { check: 'setPalette', members: [...names], run: (checks, set, s) => checks.setPalette(set, s) },
    ...manifest.animations.map(({ name, frames, loop }): SetEntry => ({
      check: 'frames',
      on: frames[0] ?? name,
      members: frames,
      run: (checks, set, s) => checks.frames(set, { ...framesSettings(name, s), loop }),
    })),
    ...manifest.animations
      .filter(({ loop }) => !loop)
      .map(({ name, frames }): SetEntry => ({
        check: 'growth',
        on: frames[0] ?? name,
        members: frames,
        run: (checks, set, s) => checks.growth(set, s),
      })),
    ...manifest.animations
      .filter(({ name }) => name !== 'explosion')
      .map(({ name, frames }): SetEntry => ({
        check: 'sizeSteady',
        on: frames[0] ?? name,
        members: frames,
        run: (checks, set, s) => checks.sizeSteady(set, s),
      })),
    { check: 'series', on: SERIES[0], members: SERIES, run: (checks, set, s) => checks.series(set, s) },
    ...manifest.animations.map(({ name, frames }): SetEntry => ({
      check: LINES,
      on: frames[0] ?? name,
      members: frames,
      run: (checks, set, s) => checks.linesFrames(set, s),
    })),
  ]
  if (tiles.length > 0) {
    entries.push({
      check: 'seams',
      members: tiles,
      run: (checks, set, s) => checks.seams(set, { ...s, tile: manifest.floor.tile, pairs: seamPairs(manifest.floor) }),
    })
  }
  for (const name of names.filter((one) => !tiles.includes(one))) {
    entries.push({
      check: 'contrast',
      on: name,
      members: [name, ...GROUNDS],
      run: (checks, [one, ...grounds], s) => checks.contrast(one.picture, grounds, s),
    })
  }
  return entries
}

/**
 * Each slot of the manifest that the run has not, in the order of the manifest. A submit freezes them: the set gates
 * and the screenshot read them. The judges and the gates of a slot skip them.
 */
export const gateOnlySlots = (runSlots: readonly string[], manifest: AssetSlots): string[] =>
  manifest.slots.map(({ name }) => name).filter((name) => !runSlots.includes(name))

type Settings = Record<string, number | boolean>

const notPng: Verdict = { pass: false, reason: NOT_PNG, measures: {} }

const readPicture = (bytes: Uint8Array | undefined): Rgba | undefined => {
  if (bytes === undefined) {
    return undefined
  }
  try {
    return readPng(bytes)
  } catch {
    return undefined
  }
}

interface SlotInput {
  name: string
  width: number
  height: number
}

/**
 * The checks of D7 that run on one slot, in order, as `[check, run it]`.
 */
const slotChecks = (
  slot: SlotInput,
  checks: Checks,
  gates: RunFacts['gates'],
  manifest: AssetSlots,
): [string, ((p: Rgba) => Verdict) | undefined][] => {
  const settings = (check: string): Settings => gates[check]
  const floor = floorTiles(manifest).includes(slot.name)
  const explosion = manifest.animations.some(({ name, frames }) => name === 'explosion' && frames.includes(slot.name))
  const entries: [string, ((p: Rgba) => Verdict) | undefined][] = [
    ['size', (p) => checks.size(p, { width: slot.width, height: slot.height })],
    ['alpha', (p) => checks.alpha(p, floor ? { opaque: true } : undefined)],
    ['palette', (p) => checks.palette(p, settings('palette'))],
  ]
  if (!floor && !explosion && !NO_BODY.has(slot.name)) {
    entries.push(['body', (p) => checks.body(p, settings('body'))])
  }
  if (!floor && !NO_BODY.has(slot.name)) {
    entries.push([LINES, (p) => checks.lines(p, settings(LINES))])
  }
  return entries
}

const sha256Of = (bytes: Uint8Array | undefined): string =>
  bytes === undefined ? '' : createHash('sha256').update(bytes).digest('hex')

const KNOWN_CHECKS = [
  'size',
  'alpha',
  'palette',
  'body',
  'setPalette',
  'frames',
  'growth',
  'sizeSteady',
  'series',
  'seams',
  'contrast',
  LINES,
]
const REQUIRED_CHECKS = KNOWN_CHECKS.filter((name) => name !== 'size' && name !== 'alpha')

/**
 * The problem of a gate set: an unknown check name or a missing required check name, or `undefined` when it is fine.
 */
export const gateSetProblem = (gates: RunFacts['gates']): string | undefined => {
  const unknown = Object.keys(gates).filter((name) => !KNOWN_CHECKS.includes(name))
  if (unknown.length > 0) {
    return `the gate set of the run has an unknown check: ${unknown.join(', ')}`
  }
  const missing = REQUIRED_CHECKS.filter((name) => !(name in gates))
  return missing.length > 0 ? `the gate set of the run has no check: ${missing.join(', ')}` : undefined
}

const reaches = (score: number | undefined, threshold: number): boolean => score !== undefined && score >= threshold

/**
 * The final check of a submit: the gates, the made-in-Wishem check, the picture judge, the animation judge, the
 * screenshot judge, and the set judge. The `folder` is the copy; `files` holds the frozen PNG file of each slot of the
 * run.
 */
export const finalCheck = async (o: {
  run: RunFacts
  folder: string
  files: ReadonlyMap<string, Uint8Array>
  gateFiles?: ReadonlyMap<string, Uint8Array>
  call: ModelCall
  criteriaMark: string
  criteria?: string
  cache?: JudgeCache
}): Promise<Omit<SubmitResult, 'n' | 'at'>> => {
  const { run, folder, files, gateFiles = new Map<string, Uint8Array>(), call, criteriaMark, criteria, cache } = o
  const {
    picture: pictureLimit,
    animation: animationLimit,
    screenshot: screenshotLimit,
    set: setLimit,
  } = run.thresholds
  if (pictureLimit === null || animationLimit === null || screenshotLimit === null || setLimit === null) {
    throw new Error('the run has no thresholds')
  }
  const gateProblem = gateSetProblem(run.gates)
  if (gateProblem !== undefined) {
    throw new Error(gateProblem)
  }
  const [judge, manifest] = await Promise.all([loadJudge(), readAssetSlots(folder)])
  const wanted = run.slots === 'all' ? undefined : new Set(run.slots)
  const slots = manifest.slots.filter(({ name }) => wanted?.has(name) ?? true)
  const names = slots.map(({ name }) => name)
  const [made, criteriaReachable] = await Promise.all([madeInWishem(folder, names, files), scanScripts(folder)])

  const pictures = new Map(slots.map(({ name }) => [name, readPicture(files.get(name))]))
  const judged = slots.flatMap(({ name }) => {
    const picture = pictures.get(name)
    return picture === undefined ? [] : [{ name, picture }]
  })
  const options = {
    call,
    criteriaMark,
    settings: run.judge,
    encode: writePng,
    limiter: judge.createLimiter(judge.concurrencyOf(run.judge)),
    ...(cache === undefined ? {} : { cache }),
  }
  const scrub = (one: JudgeResult): JudgeResult =>
    criteria === undefined || run.leakCheck === 'off' ?
      one
    : { ...one, notes: one.notes.map((note) => scrubNote(note, criteria)) }
  const pictureJob = judge.judgePictures(judged, options)
  const gatePictures = [...gateFiles].flatMap(([name, bytes]) => {
    const picture = names.includes(name) ? undefined : readPicture(bytes)
    return picture === undefined ? [] : [{ name, picture }]
  })

  const animationJobs = manifest.animations.flatMap(({ name, frames, loop, frameTicks }) => {
    const pieces = frames.map((frame) => judged.find((one) => one.name === frame))
    if (pieces.some((piece) => piece === undefined)) {
      return []
    }
    const job = judge.judgeAnimation(
      { name, frames: pieces as NamedPicture[], loop, frameMs: frameTicks === null ? null : frameTicks * TICK_MS },
      options,
    )
    return [{ name, job }]
  })

  const scene = sceneOf(manifest)
  const drawn = new Map([...gatePictures, ...judged].map(({ name, picture }) => [name, picture]))
  const shotJob = judge.judgeScreenshot(
    { picture: drawScreenshot(scene, drawn), slots: sceneSlots(scene).filter((slot) => drawn.has(slot)) },
    options,
  )
  const setJob = judged.length === 0 ? undefined : judge.judgeSet(judged, options)

  const [pictureRaw, animationRaw, shotRaw, judgedSet] = await Promise.all([
    pictureJob,
    Promise.all(animationJobs.map(({ job }) => job)),
    shotJob,
    setJob,
  ])
  const pictureJudges = pictureRaw.map(scrub)
  const judgeOf = new Map(judged.map(({ name }, index) => [name, pictureJudges[index]]))
  const animations: AnimationResult[] = animationJobs.map(({ name }, index) => {
    const one = scrub(animationRaw[index])
    return { name, judge: one, pass: reaches(one.score, animationLimit) }
  })
  const shot = scrub(shotRaw)
  const screenshot: ScreenshotResult = {
    judge: shot,
    pass: reaches(shot.score, screenshotLimit),
    ...(sceneSlots(scene).some((slot) => !names.includes(slot)) ? { advisory: true as const } : {}),
  }

  const set = judgedSet === undefined ? undefined : scrub(judgedSet)

  const { slots: slotGates, setGates } = await finalCheckGates({
    manifest,
    slots: names,
    gates: run.gates,
    pictures: judged,
    gatePictures,
  })
  const results: SlotResult[] = slots.map((slot) => {
    const gates = slotGates.find((one) => one.slot === slot.name)?.gates ?? []
    const slotJudge = judgeOf.get(slot.name)
    const slotMade = made.get(slot.name) ?? NO_PIPELINE
    return {
      slot: slot.name,
      sha256: sha256Of(files.get(slot.name)),
      gates,
      made: slotMade,
      ...(slotJudge === undefined ? {} : { judge: slotJudge }),
      pass: gates.every(({ verdict }) => verdict.pass) && slotMade === 'ok' && reaches(slotJudge?.score, pictureLimit),
    }
  })

  const problem = [...judgeOf.values(), ...animations.map((one) => one.judge), shot, set].some(
    (one) => one?.problem !== undefined,
  )
  const passed =
    results.every(({ pass }) => pass) &&
    setGates.every(({ verdict, advisory }) => advisory === true || verdict === 'skipped' || verdict.pass) &&
    animations.every(({ pass }) => pass) &&
    (screenshot.advisory === true || screenshot.pass) &&
    reaches(set?.score, setLimit)
  return {
    slots: results,
    animations,
    screenshot,
    ...(set === undefined ? {} : { set }),
    ...(gateFiles.size === 0 ?
      {}
    : { gateSlots: [...gateFiles].map(([slot, bytes]) => ({ slot, sha256: sha256Of(bytes) })) }),
    criteriaReachable,
    setGates,
    thresholds: { picture: pictureLimit, animation: animationLimit, screenshot: screenshotLimit, set: setLimit },
    result:
      problem ? 'no-result'
      : passed ? 'pass'
      : 'fail',
    judge: judge.judgeVersion(run.judge, criteriaMark),
  }
}

/**
 * The gates of a slot and the set gates on named pictures, with no judge and no made check. A slot with no picture in
 * `pictures` fails each gate as a file that is not a PNG file.
 */
export const finalCheckGates = async (o: {
  manifest: AssetSlots
  slots: readonly string[]
  gates: RunFacts['gates']
  pictures: readonly NamedPicture[]
  gatePictures: readonly NamedPicture[]
}): Promise<{ slots: { slot: string; gates: { check: string; verdict: Verdict }[] }[]; setGates: SetGate[] }> => {
  const { manifest, slots, gates, pictures, gatePictures } = o
  const checks = await loadChecks()
  const slotResults = slots.map((name) => {
    const size = manifest.slots.find((one) => one.name === name)
    const picture = pictures.find((one) => one.name === name)?.picture
    const entries = size === undefined ? [] : slotChecks(size, checks, gates, manifest)
    return {
      slot: name,
      gates: entries.map(([check, verdict]) => ({
        check,
        verdict: picture === undefined || verdict === undefined ? notPng : verdict(picture),
      })),
    }
  })
  const pool = [...pictures, ...gatePictures]
  const setGates = setEntries(manifest, slots).map((entry, index): SetGate => {
    const from = index === 0 ? pictures : pool
    const set = entry.members.flatMap((member) => from.filter((one) => one.name === member))
    const gate: SetGate = {
      check: entry.check,
      ...(entry.on === undefined ? {} : { on: entry.on }),
      verdict: set.length === entry.members.length ? entry.run(checks, set, gates[entry.check]) : 'skipped',
    }
    const advisory = gate.verdict !== 'skipped' && entry.members.some((member) => !slots.includes(member))
    return advisory ? { ...gate, advisory: true } : gate
  })
  return { slots: slotResults, setGates }
}
