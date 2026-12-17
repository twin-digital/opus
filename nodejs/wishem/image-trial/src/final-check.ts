import { createHash } from 'node:crypto'
import { readPng, writePng } from '@thrashplay/wishem-art-judge'
import {
  loadChecks,
  loadJudge,
  type Checks,
  type JudgeResult,
  type ModelCall,
  type NamedPicture,
  type Rgba,
  type Verdict,
} from '@thrashplay/wishem-image-pipeline/node'
import { readAssetSlots } from '@thrashplay/wishem-trial-game'
import type { Made } from './made.js'
import { madeInWishem } from './made.js'
import type { RunFacts } from './run.js'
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

export interface SubmitResult {
  n: number
  at: string
  slots: readonly SlotResult[]
  set?: JudgeResult
  criteriaReachable: readonly string[]
  setGates: readonly { check: string; verdict: Verdict | 'skipped'; advisory?: true }[]
  thresholds: { picture: number; set: number }
  result: 'pass' | 'fail' | 'no-result'
  judge: string
  /**
   * The sha256 of the frozen file of each slot that only the pair and series checks use. The slot is not in the run.
   */
  gateSlots?: readonly { slot: string; sha256: string }[]
}

const NOT_PNG = 'The picture is not a PNG file.'
const NO_PIPELINE: Made = 'not the result of a pipeline'
const NO_BODY = new Set(['player-shot', 'enemy-shot', 'explosion', 'background'])
const PAIR = ['enemy-a', 'enemy-a-2']
const SERIES = ['shield-block', 'shield-block-2', 'shield-block-3']

/**
 * The slots of the pair and series checks that are in the manifest and not in the run. A submit freezes them, and the
 * checks read them, so the checks run for a run of a few slots. The judges and the gates of a slot skip them.
 */
export const gateOnlySlots = (runSlots: readonly string[], manifest: readonly string[]): string[] =>
  [...PAIR, ...SERIES].filter((name) => manifest.includes(name) && !runSlots.includes(name))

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
 * The checks of D1 that run on one slot, in order, as `[check, run it]`.
 */
const slotChecks = (
  slot: SlotInput,
  checks: Checks,
  gates: RunFacts['gates'],
): [string, ((p: Rgba) => Verdict) | undefined][] => {
  const settings = (check: string): Settings => gates[check]
  const entries: [string, ((p: Rgba) => Verdict) | undefined][] = [
    ['size', (p) => checks.size(p, { width: slot.width, height: slot.height })],
    ['alpha', (p) => checks.alpha(p, slot.name === 'background' ? { opaque: true } : undefined)],
    ['palette', (p) => checks.palette(p, settings('palette'))],
  ]
  if (!NO_BODY.has(slot.name)) {
    entries.push(['body', (p) => checks.body(p, settings('body'))])
  }
  return entries
}

const sha256Of = (bytes: Uint8Array | undefined): string =>
  bytes === undefined ? '' : createHash('sha256').update(bytes).digest('hex')

const KNOWN_CHECKS = ['size', 'alpha', 'palette', 'body', 'setPalette', 'pair', 'series']
const REQUIRED_CHECKS = ['palette', 'body', 'setPalette', 'pair', 'series']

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
 * The final check of a submit: the gates, the made-in-Wishem check, the picture judge, and the set judge. The `folder`
 * is the copy; `files` holds the frozen PNG file of each slot of the run.
 */
export const finalCheck = async (o: {
  run: RunFacts
  folder: string
  files: ReadonlyMap<string, Uint8Array>
  gateFiles?: ReadonlyMap<string, Uint8Array>
  call: ModelCall
  criteriaMark: string
  criteria?: string
}): Promise<Omit<SubmitResult, 'n' | 'at'>> => {
  const { run, folder, files, gateFiles = new Map<string, Uint8Array>(), call, criteriaMark, criteria } = o
  const { picture: pictureLimit, set: setLimit } = run.thresholds
  if (pictureLimit === null || setLimit === null) {
    throw new Error('the run has no thresholds')
  }
  const gateProblem = gateSetProblem(run.gates)
  if (gateProblem !== undefined) {
    throw new Error(gateProblem)
  }
  const [checks, judge, manifest] = await Promise.all([loadChecks(), loadJudge(), readAssetSlots(folder)])
  const wanted = run.slots === 'all' ? undefined : new Set(run.slots)
  const slots = manifest.slots.filter(({ name }) => wanted?.has(name) ?? true)
  const names = slots.map(({ name }) => name)
  const [made, criteriaReachable] = await Promise.all([madeInWishem(folder, names, files), scanScripts(folder)])

  const pictures = new Map(slots.map(({ name }) => [name, readPicture(files.get(name))]))
  const judged = slots.flatMap(({ name }) => {
    const picture = pictures.get(name)
    return picture === undefined ? [] : [{ name, picture }]
  })
  const options = { call, criteriaMark, settings: run.judge, encode: writePng }
  const scrub = (one: JudgeResult): JudgeResult =>
    criteria === undefined || run.leakCheck === 'off' ?
      one
    : { ...one, notes: one.notes.map((note) => scrubNote(note, criteria)) }
  const pictureJudges = (await judge.judgePictures(judged, options)).map(scrub)
  const judgeOf = new Map(judged.map(({ name }, index) => [name, pictureJudges[index]]))
  const judgedSet = judged.length === 0 ? undefined : await judge.judgeSet(judged, options)
  const set = judgedSet === undefined ? undefined : scrub(judgedSet)

  const results: SlotResult[] = slots.map((slot) => {
    const picture = pictures.get(slot.name)
    const gates = slotChecks(slot, checks, run.gates).map(([check, verdict]) => ({
      check,
      verdict: picture === undefined || verdict === undefined ? notPng : verdict(picture),
    }))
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

  const gatePictures = [...gateFiles].flatMap(([name, bytes]) => {
    const picture = names.includes(name) ? undefined : readPicture(bytes)
    return picture === undefined ? [] : [{ name, picture }]
  })
  const setGates = setChecks(checks, run.gates, names, judged, [...judged, ...gatePictures])
  const problem = [...judgeOf.values(), set].some((one) => one?.problem !== undefined)
  const passed =
    results.every(({ pass }) => pass) &&
    setGates.every(({ verdict, advisory }) => advisory === true || verdict === 'skipped' || verdict.pass) &&
    reaches(set?.score, setLimit)
  return {
    slots: results,
    ...(set === undefined ? {} : { set }),
    ...(gateFiles.size === 0 ?
      {}
    : { gateSlots: [...gateFiles].map(([slot, bytes]) => ({ slot, sha256: sha256Of(bytes) })) }),
    criteriaReachable,
    setGates,
    thresholds: { picture: pictureLimit, set: setLimit },
    result:
      problem ? 'no-result'
      : passed ? 'pass'
      : 'fail',
    judge: judge.judgeVersion(run.judge, criteriaMark),
  }
}

const setChecks = (
  checks: Checks,
  gates: RunFacts['gates'],
  names: readonly string[],
  judged: readonly NamedPicture[],
  pool: readonly NamedPicture[],
): { check: string; verdict: Verdict | 'skipped'; advisory?: true }[] => {
  const settings = (check: string): Settings => gates[check]
  const named = (from: readonly NamedPicture[], wanted: readonly string[]): NamedPicture[] | undefined => {
    const set = wanted.flatMap((name) => from.filter((one) => one.name === name))
    return set.length === wanted.length ? set : undefined
  }
  const onSet = (
    check: string,
    wanted: readonly string[],
    from: readonly NamedPicture[],
    run: (set: NamedPicture[]) => Verdict,
  ) => {
    const set = named(from, wanted)
    return { check, verdict: set === undefined ? ('skipped' as const) : run(set) }
  }
  return [
    onSet('setPalette', names, judged, (set) => checks.setPalette(set, settings('setPalette'))),
    onSet('pair', PAIR, pool, (set) => checks.pair(set, settings('pair'))),
    onSet('series', SERIES, pool, (set) => checks.series(set, settings('series'))),
  ].map((gate, index) => {
    const members = [[], PAIR, SERIES][index]
    const advisory = gate.verdict !== 'skipped' && members.some((name) => !names.includes(name))
    return advisory ? { ...gate, advisory: true as const } : gate
  })
}
