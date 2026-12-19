import { createHash, randomUUID } from 'node:crypto'
import { appendFile, copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { waitQuiet } from '@thrashplay/wishem-change-check'
import { createModelHost, ModelRefusedError, readCriteriaFile } from '@thrashplay/wishem-construct-manager/node'
import { judgeFixedTexts, loadJudge, type JudgeResult, type Verdict } from '@thrashplay/wishem-image-pipeline/node'
import { readAssetSlots, slotFile } from '@thrashplay/wishem-trial-game'
import { RunError } from './config.js'
import { finalCheck, gateOnlySlots, gateSetProblem, type SlotResult, type SubmitResult } from './final-check.js'
import { readGatewayRecord } from './gateway.js'
import { createJudgeCache } from './judge-cache.js'
import { lowestPrice, usdText } from './price.js'
import { readRun, type RunFacts } from './run.js'

export type { SubmitResult } from './final-check.js'

const PRIVATE = 'private'
const LOCK_WAIT_MS = 60_000
const LOCK_POLL_MS = 250
const NAME_WIDTH = 14
const SAFETY_STOP = /^The safety stop of the model calls is \d+\.$/

const NOT_STARTED = 'The run has not started.'
const TIME_ENDED = 'The time of the run ended.'
const NO_ANSWER = 'The model command did not answer in 120 seconds.'

/**
 * The text of a judge problem for the designer: the counts and one fixed text. The full text stays in the record.
 */
export const designerProblem = (problem: string): string => {
  const match = /^(\d+) of (\d+) samples are valid\.(?: (.*))?$/s.exec(problem)
  if (match === null) {
    return 'The judge gave no valid result.'
  }
  const rest = match.at(3) ?? ''
  const head = `${match[1]} of ${match[2]} samples are valid.`
  if (rest === '') {
    return head
  }
  return rest.startsWith(NO_ANSWER) ? `${head} ${NO_ANSWER}` : `${head} The model command failed.`
}

/**
 * The text of a refusal of the model command for the designer.
 */
export const designerRefusal = (message: string): string =>
  message === NOT_STARTED || message === TIME_ENDED || SAFETY_STOP.test(message) ?
    message
  : 'The model command refused the ask.'

export const modelBin = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'wishem-image-trial-model.js')

export type Clock = Parameters<typeof waitQuiet>[3]

/**
 * A submit that ends with exit code 2: the copy is not quiet. No submit is counted.
 */
export class NotQuiet extends RunError {}

/**
 * The options of `submit`. `quietLimitMs`, `pollMs`, `clock`, and `hold` are for tests: `hold` runs at a point of the
 * submit and the submit goes on when its promise ends.
 */
export interface SubmitOptions {
  driver?: string
  quietMs?: number
  quietLimitMs?: number
  pollMs?: number
  clock?: Clock
  hold?: (point: 'locked' | 'frozen') => Promise<void>
}

export interface Ended {
  why: 'pass' | 'time' | 'money' | 'model-calls' | 'read-denied' | 'designer-exit'
  at: string
  submit?: number
  file?: string
}

interface RunState {
  startedAt?: string
  ended?: Ended
  submits?: number
}

export const realClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms)
    }),
}

const missing = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error.code === 'ENOENT' || error.code === 'ENOTDIR')

const readText = (file: string): Promise<string | null> =>
  readFile(file, 'utf8').catch((error: unknown) => {
    if (missing(error)) {
      return null
    }
    throw error
  })

const stateFile = (run: string): string => join(run, PRIVATE, 'state.json')

export const readState = async (run: string): Promise<RunState> =>
  JSON.parse((await readText(stateFile(run))) ?? '{}') as RunState

const writeState = async (run: string, state: RunState): Promise<void> => {
  const file = stateFile(run)
  const temporary = `${file}.${randomUUID()}.tmp`
  await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 })
  await rename(temporary, file)
}

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return !(typeof error === 'object' && error !== null && 'code' in error && error.code === 'ESRCH')
  }
}

/**
 * Takes the lock of the run and gives the function that frees it. A lock of a process that is gone is removed.
 */
const takeLock = async (run: string, clock: Clock): Promise<() => Promise<void>> => {
  const file = join(run, PRIVATE, 'submit.lock')
  const began = clock.now()
  for (;;) {
    try {
      await writeFile(file, `${String(process.pid)}\n`, { flag: 'wx', mode: 0o600 })
      return () => rm(file, { force: true })
    } catch (error) {
      if (!(typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST')) {
        throw error
      }
    }
    const owner = Number((await readText(file))?.trim())
    if (Number.isInteger(owner) && owner > 0 && !isAlive(owner)) {
      await rm(file, { force: true })
      continue
    }
    if (clock.now() - began >= LOCK_WAIT_MS) {
      throw new RunError('a submit runs.')
    }
    await clock.sleep(LOCK_POLL_MS)
  }
}

/**
 * Writes the end of a run under the lock of the run. A run that has an end keeps it. Gives the end that the run has.
 */
export const endRun = async (run: string, ended: Ended, options: { clock?: Clock } = {}): Promise<Ended> => {
  const clock = options.clock ?? realClock
  const free = await takeLock(run, clock)
  try {
    const state = await readState(run)
    if (state.ended !== undefined) {
      return state.ended
    }
    await writeState(run, { ...state, ended })
    return ended
  } finally {
    await free()
  }
}

const imageCost = async (run: string): Promise<number> =>
  (await readGatewayRecord(run)).reduce((sum, { cost }) => sum + (typeof cost === 'number' ? cost : 0), 0)

/**
 * The end of a run: the written end, or the time end or the money end, which this call writes to the state.
 */
const endOf = async (run: string, facts: RunFacts, clock: Clock): Promise<{ state: RunState; ended?: Ended }> => {
  const state = await readState(run)
  if (state.ended !== undefined) {
    return { state, ended: state.ended }
  }
  const at = new Date(clock.now()).toISOString()
  let why: Ended['why'] | undefined
  if (state.startedAt !== undefined && clock.now() - Date.parse(state.startedAt) > facts.limits.minutes * 60_000) {
    why = 'time'
  } else if ((await imageCost(run)) + (await lowestPrice()) - facts.limits.runUsd > 1e-9) {
    why = 'money'
  }
  if (why === undefined) {
    return { state }
  }
  const ended: Ended = { why, at }
  await writeState(run, { ...state, ended })
  return { state: { ...state, ended }, ended }
}

const lastSummary = async (run: string): Promise<string | undefined> => {
  const rows = ((await readText(join(run, PRIVATE, 'submits.jsonl'))) ?? '').split('\n').filter((row) => row !== '')
  const last = rows.at(-1)
  return last === undefined ? undefined : (JSON.parse(last) as { line: string }).line
}

/**
 * The state of a run for the designer: the end, the minutes and the image money that are left, the count of submits, and
 * the summary line of the last submit. The first call that sees an end writes it.
 */
export const runStatus = async (
  run: string,
  options: { clock?: Clock } = {},
): Promise<{ ended?: Ended; minutesLeft: number; usdLeft: number; submits: number; last?: string }> => {
  const clock = options.clock ?? realClock
  const facts = await readRun(run)
  const { state, ended } = await endOf(run, facts, clock)
  const elapsed = state.startedAt === undefined ? 0 : clock.now() - Date.parse(state.startedAt)
  const last = await lastSummary(run)
  return {
    ...(ended === undefined ? {} : { ended }),
    minutesLeft: Math.max(0, Math.ceil(facts.limits.minutes - elapsed / 60_000)),
    usdLeft: Math.max(0, facts.limits.runUsd - (await imageCost(run))),
    submits: state.submits ?? 0,
    ...(last === undefined ? {} : { last }),
  }
}

/**
 * The lines of `status` for the designer.
 */
export const formatStatus = (status: Awaited<ReturnType<typeof runStatus>>): string[] => [
  status.ended === undefined ? 'open'
  : status.ended.why === 'pass' ? `ended: pass at submit ${String(status.ended.submit)}`
  : `ended: ${status.ended.why}`,
  `minutes left: ${String(status.minutesLeft)}`,
  `image money left: ${usdText(status.usdLeft)}`,
  `submits: ${String(status.submits)}`,
  ...(status.last === undefined ? [] : [`last: ${status.last}`]),
]

const judgeText = (judge: JudgeResult | undefined, name = 'judge'): string | undefined => {
  if (judge === undefined) {
    return undefined
  }
  if (judge.score === undefined) {
    return `${name}: no score`
  }
  const head = `${name} ${judge.score.toFixed(1)}`
  if (judge.held) {
    return `${head}: The notes were held back.`
  }
  return judge.notes.length === 0 ? head : `${head}: ${judge.notes.join(' | ')}`
}

/**
 * The line of a failed gate: the gate name, the reason, and each measured value.
 */
const gateText = (check: string, { reason, measures }: Verdict): string => {
  const measured = Object.entries(measures).map(([name, value]) => `${name} ${String(value)}`)
  return `${check}: ${reason}${measured.length === 0 ? '' : ` (measured: ${measured.join(', ')})`}`
}

const rowOf = (name: string, verdict: string | undefined, parts: readonly (string | undefined)[]): string => {
  const texts = parts.filter((part) => part !== undefined)
  const head = `${name.padEnd(NAME_WIDTH)}${verdict ?? ''}`
  return verdict === undefined ? `${head}${texts.join('  ')}` : [head, ...texts].join('  ')
}

/**
 * The lines of a result for the designer: one line for each slot, the line of the screenshot, the line of the set, and the summary line. Each
 * failed gate has its name, its reason, and its measured values. The lines hold no judge threshold, no criteria, no
 * refused note, and no path.
 */
export const formatResult = (result: SubmitResult): string[] => {
  const failedSet = result.setGates.flatMap(({ check, on, verdict, advisory }) =>
    verdict === 'skipped' || verdict.pass ?
      []
    : [
        {
          on,
          advisory: advisory === true,
          text: gateText(advisory === true ? `${check} (advisory)` : check, verdict),
        },
      ],
  )
  const names = new Set(result.slots.map(({ slot }) => slot))
  const attached = (slot: string): { advisory: boolean; text: string }[] => failedSet.filter(({ on }) => on === slot)
  const slotRow = (slot: SlotResult): string => {
    const own = attached(slot.slot)
    const animation = result.animations.find(({ name }) => name === slot.slot)
    const failedGates = slot.gates.flatMap(({ check, verdict }) => (verdict.pass ? [] : [gateText(check, verdict)]))
    const passed = slot.pass && own.every(({ advisory }) => advisory) && animation?.pass !== false
    return rowOf(slot.slot, passed ? 'pass' : 'fail', [
      ...failedGates,
      ...(slot.made === 'ok' ? [] : [`made in Wishem: ${slot.made}`]),
      ...own.map(({ text }) => text),
      judgeText(slot.judge),
      judgeText(animation?.judge, 'animation'),
    ])
  }
  const { screenshot } = result
  const screenshotRow =
    screenshot === undefined ?
      []
    : [
        rowOf(
          'screenshot',
          screenshot.advisory === true ? 'advisory'
          : screenshot.pass ? 'pass'
          : 'fail',
          [judgeText(screenshot.judge)],
        ),
      ]
  const rest = failedSet.filter(({ on }) => on === undefined || !names.has(on))
  const setParts = [...rest.map(({ text }) => text), judgeText(result.set)]
  return [
    ...result.slots.map(slotRow),
    ...screenshotRow,
    ...(setParts.some((part) => part !== undefined) ? [rowOf('set', undefined, setParts)] : []),
    `submit ${String(result.n)}: ${result.result}`,
  ]
}

const sha256Of = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')

const slotNames = async (facts: RunFacts): Promise<readonly string[]> =>
  facts.slots === 'all' ? (await readAssetSlots(facts.project)).slots.map(({ name }) => name) : facts.slots

/**
 * The slots of the run whose slot file has the bytes of the start of the trial game.
 */
const untouchedSlots = async (facts: RunFacts): Promise<string[]> => {
  const start = facts.startSlots ?? {}
  const found: string[] = []
  for (const name of await slotNames(facts)) {
    const bytes = await readFile(join(facts.project, slotFile(name))).catch((error: unknown) => {
      if (missing(error)) {
        return undefined
      }
      throw error
    })
    if (bytes !== undefined && start[name] === sha256Of(bytes)) {
      found.push(name)
    }
  }
  return found
}

const writeRecord = async (run: string, n: number, record: object, line: string, at: string): Promise<void> => {
  const folder = join(run, PRIVATE, 'submits', String(n))
  await writeFile(join(folder, 'result.json'), `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 })
  const { result, judge } = record as { result: string; judge: string }
  await appendFile(join(run, PRIVATE, 'submits.jsonl'), `${JSON.stringify({ n, at, result, judge, line })}\n`, {
    mode: 0o600,
  })
}

const submitLocked = async (run: string, options: SubmitOptions, clock: Clock): Promise<SubmitResult> => {
  const facts = await readRun(run)
  const { thresholds } = facts
  const { state, ended } = await endOf(run, facts, clock)
  if (state.startedAt === undefined) {
    throw new RunError('the run has not started.')
  }
  if (ended !== undefined) {
    throw new RunError(`the run ended: ${ended.why}.`)
  }
  if (
    thresholds.picture === null ||
    thresholds.animation === null ||
    thresholds.screenshot === null ||
    thresholds.set === null
  ) {
    throw new RunError('the run has no thresholds.')
  }
  const gateProblem = gateSetProblem(facts.gates)
  if (gateProblem !== undefined) {
    throw new RunError(`${gateProblem}.`)
  }
  const quiet = await waitQuiet(
    facts.project,
    options.driver ?? 'wishem-driver',
    { quietMs: options.quietMs, quietLimitMs: options.quietLimitMs, pollMs: options.pollMs },
    clock,
  )
  if (!quiet.quiet) {
    throw new NotQuiet(`${quiet.reason}. No submit is counted. Wait, then run submit again.`)
  }

  const criteria = await readCriteriaFile(join(run, PRIVATE, 'criteria.txt')).catch(() => {
    throw new RunError('the criteria file cannot be read.')
  })
  const untouched = await untouchedSlots(facts)
  if (untouched.length > 0) {
    throw new RunError(
      `the slot file of ${untouched.join(', ')} is still the starting picture. No submit is counted. Make the slot asset itself produce the picture, then run submit again.`,
    )
  }
  const n = (state.submits ?? 0) + 1
  await writeState(run, { ...state, submits: n })
  const setFolder = join(run, PRIVATE, 'submits', String(n), 'set')
  await mkdir(setFolder, { recursive: true, mode: 0o700 })
  const names = await slotNames(facts)
  const freeze = async (list: readonly string[]): Promise<Map<string, Uint8Array>> => {
    const frozen = new Map<string, Uint8Array>()
    for (const name of list) {
      const target = join(setFolder, `${name}.png`)
      const copied = await copyFile(join(facts.project, slotFile(name)), target).then(
        () => true,
        (error: unknown) => {
          if (missing(error)) {
            return false
          }
          throw error
        },
      )
      if (copied) {
        frozen.set(name, await readFile(target))
      }
    }
    return frozen
  }
  const files = await freeze(names)
  const manifest = await readAssetSlots(facts.project)
  const gateFiles = await freeze(gateOnlySlots(names, manifest))
  await options.hold?.('frozen')

  const host = createModelHost({
    command: [process.execPath, modelBin],
    criteria,
    leakCheck: facts.leakCheck,
    fixedTexts: await judgeFixedTexts(),
    log: join(run, PRIVATE, 'model.jsonl'),
    env: { WISHEM_IMAGE_TRIAL_RUN: run },
  })
  const at = new Date(clock.now()).toISOString()
  try {
    const done = await finalCheck({
      run: facts,
      folder: facts.project,
      files,
      gateFiles,
      call: (request) => host.ask(request),
      criteriaMark: host.criteriaMark,
      criteria,
      cache: createJudgeCache(join(run, PRIVATE, 'judge-cache')),
    })
    const problem = [
      ...done.slots.map((slot) => slot.judge),
      ...done.animations.map((animation) => animation.judge),
      done.screenshot?.judge,
      done.set,
    ].find((judge) => judge?.problem !== undefined)
    const result: SubmitResult = { n, at, ...done }
    if (problem !== undefined) {
      await writeRecord(run, n, result, `submit ${String(n)}: no-result`, at)
      throw new RunError(`the judge could not run: ${designerProblem(problem.problem ?? '')}`)
    }
    await writeRecord(run, n, result, `submit ${String(n)}: ${result.result}`, at)
    if (result.result === 'pass') {
      await writeState(run, { ...(await readState(run)), ended: { why: 'pass', at, submit: n } })
    }
    return result
  } catch (error) {
    if (error instanceof RunError) {
      throw error
    }
    const record = {
      n,
      at,
      result: 'no-result',
      slots: [...files].map(([slot, bytes]) => ({ slot, sha256: sha256Of(bytes) })),
      thresholds,
      judge: (await loadJudge()).judgeVersion(facts.judge, host.criteriaMark),
    }
    await writeRecord(run, n, record, `submit ${String(n)}: no-result`, at)
    if (!(error instanceof ModelRefusedError)) {
      throw error
    }
    if (SAFETY_STOP.test(error.message)) {
      await writeState(run, { ...(await readState(run)), ended: { why: 'model-calls', at, submit: n } })
    }
    throw new RunError(`the judge could not run: ${designerRefusal(error.message)}`)
  } finally {
    await host.stop()
  }
}

/**
 * One submit: it freezes the PNG file of each slot of the run, runs the final check on the frozen files, writes the
 * record, and ends the run on a pass. It rejects with a `RunError` for a refusal, and with a `NotQuiet` when the copy is
 * not quiet.
 */
export const submit = async (run: string, options: SubmitOptions = {}): Promise<SubmitResult> => {
  const clock = options.clock ?? realClock
  await readRun(run)
  const free = await takeLock(run, clock)
  try {
    await options.hold?.('locked')
    return await submitLocked(run, options, clock)
  } finally {
    await free()
  }
}
