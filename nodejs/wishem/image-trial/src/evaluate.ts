import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { waitQuiet } from '@thrashplay/wishem-change-check'
import { createModelHost, ModelRefusedError, readCriteriaFile } from '@thrashplay/wishem-construct-manager/node'
import { judgeFixedTexts, type JudgeResult } from '@thrashplay/wishem-image-pipeline/node'
import { readAssetSlots, slotFile } from '@thrashplay/wishem-trial-game'
import { baselineCost, formatBaseline, readBaseline, runBaseline, type BaselineOptions } from './baseline.js'
import { RunError } from './config.js'
import { finalCheck, gateOnlySlots, type SlotResult, type SubmitResult } from './final-check.js'
import { formatMeasures, measureRun, writtenStepsOf } from './measures.js'
import { ensureOperatorToken } from './model-command.js'
import { judgeRaw, type RawResult } from './raw.js'
import { readRun, type RunFacts } from './run.js'
import { readScanCount } from './scan.js'
import { writeContactSheets } from './sheet.js'
import {
  designerProblem,
  designerRefusal,
  modelBin,
  NotQuiet,
  realClock,
  runStatus,
  type SubmitOptions,
} from './submit.js'

export type Outcome = 'pass' | 'fail' | 'pass from luck' | 'no submit'

const PRIVATE = 'private'
const EVALUATION = 'evaluation'
const REPORT = 'report'

const missing = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error.code === 'ENOENT' || error.code === 'ENOTDIR')

const readOrNull = (file: string): Promise<string | null> =>
  readFile(file, 'utf8').catch((error: unknown) => {
    if (missing(error)) {
      return null
    }
    throw error
  })

const slotNames = async (facts: RunFacts): Promise<readonly string[]> =>
  facts.slots === 'all' ? (await readAssetSlots(facts.project)).slots.map(({ name }) => name) : facts.slots

interface Chosen {
  n: number
  result: Record<string, unknown> | undefined
}

/**
 * The passing submit, else the last submit, else none.
 */
const chooseSubmit = async (run: string): Promise<Chosen | undefined> => {
  const rows = ((await readOrNull(join(run, PRIVATE, 'submits.jsonl'))) ?? '')
    .split('\n')
    .filter((line) => line !== '')
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as { n: number; result: string }]
      } catch {
        return []
      }
    })
  const row = rows.find(({ result }) => result === 'pass') ?? rows.at(-1)
  if (row === undefined) {
    return undefined
  }
  const text = await readOrNull(join(run, PRIVATE, 'submits', String(row.n), 'result.json'))
  return { n: row.n, result: text === null ? undefined : (JSON.parse(text) as Record<string, unknown>) }
}

const freezeCurrent = async (facts: RunFacts, run: string, names: readonly string[]): Promise<Chosen> => {
  const folder = join(run, PRIVATE, 'submits', '0', 'set')
  await mkdir(folder, { recursive: true, mode: 0o700 })
  for (const name of names) {
    await copyFile(join(facts.project, slotFile(name)), join(folder, `${name}.png`)).catch((error: unknown) => {
      if (!missing(error)) {
        throw error
      }
    })
  }
  return { n: 0, result: undefined }
}

const readFrozen = async (run: string, n: number, names: readonly string[]): Promise<Map<string, Uint8Array>> => {
  const files = new Map<string, Uint8Array>()
  for (const name of names) {
    const bytes = await readFile(join(run, PRIVATE, 'submits', String(n), 'set', `${name}.png`)).catch(
      (error: unknown) => {
        if (missing(error)) {
          return undefined
        }
        throw error
      },
    )
    if (bytes !== undefined) {
      files.set(name, bytes)
    }
  }
  return files
}

const outcomeOf = (chosen: Chosen, atSubmit: string | undefined, evaluated: SubmitResult): Outcome => {
  if (chosen.n === 0) {
    return 'no submit'
  }
  if (evaluated.result === 'pass') {
    return 'pass'
  }
  return atSubmit === 'pass' ? 'pass from luck' : 'fail'
}

const score = (judge: JudgeResult | undefined): string => (judge?.score === undefined ? '-' : judge.score.toFixed(1))

const priorSlots = (chosen: Chosen): Map<string, { pass?: boolean; judge?: JudgeResult }> => {
  const slots = Array.isArray(chosen.result?.slots) ? (chosen.result.slots as { slot: string }[]) : []
  return new Map(slots.map((slot) => [slot.slot, slot as { pass?: boolean; judge?: JudgeResult }]))
}

const passText = (pass: boolean | undefined): string =>
  pass === undefined ? 'no result'
  : pass ? 'pass'
  : 'fail'

/**
 * The final score minus the score of the best raw generator picture, or no value when one of them has no score.
 */
const liftOf = (slot: SlotResult, raw: RawResult | undefined): number | undefined =>
  slot.judge?.score === undefined || raw?.judge.score === undefined ? undefined : slot.judge.score - raw.judge.score

const liftText = (lift: number | undefined): string =>
  lift === undefined ? '-' : `${lift > 0 ? '+' : ''}${lift.toFixed(1)}`

const slotRow = (slot: SlotResult, prior: ReturnType<typeof priorSlots>, raw: RawResult | undefined): string => {
  const before = prior.get(slot.slot)
  return `| ${slot.slot} | ${passText(before?.pass)} | ${passText(slot.pass)} | ${slot.made} | ${score(before?.judge)} | ${score(slot.judge)} | ${score(raw?.judge)} | ${liftText(liftOf(slot, raw))} |`
}

const judgeRows = (
  evaluated: SubmitResult,
  prior: {
    animations?: readonly { name: string; judge?: JudgeResult }[]
    screenshot?: { judge?: JudgeResult; advisory?: boolean }
  },
): string[] => {
  const text = (judge: JudgeResult | undefined, advisory: boolean | undefined): string =>
    `${score(judge)}${advisory === true ? ' (advisory)' : ''}`
  return [
    ...evaluated.animations.map(
      ({ name, judge }) =>
        `| animation ${name} | ${score(prior.animations?.find((one) => one.name === name)?.judge)} | ${score(judge)} |`,
    ),
    ...(evaluated.screenshot === undefined ?
      []
    : [
        `| screenshot | ${text(prior.screenshot?.judge, prior.screenshot?.advisory)} | ${text(evaluated.screenshot.judge, evaluated.screenshot.advisory)} |`,
      ]),
  ]
}

const endText = (ended: Awaited<ReturnType<typeof runStatus>>['ended']): string =>
  ended === undefined ? 'open'
  : ended.why === 'pass' ? `pass at submit ${String(ended.submit)}`
  : ended.why

const preflightDriver = async (run: string): Promise<string | undefined> => {
  const text = await readOrNull(join(run, PRIVATE, 'preflight.json'))
  if (text === null) {
    return undefined
  }
  try {
    const { driver } = JSON.parse(text) as { driver?: unknown }
    return typeof driver === 'string' && driver !== '' ? driver : undefined
  } catch {
    return undefined
  }
}

const preflightText = async (run: string): Promise<string> => {
  const text = await readOrNull(join(run, PRIVATE, 'preflight.json'))
  if (text === null) {
    return 'preflight: not run'
  }
  try {
    const { at, pass } = JSON.parse(text) as { at?: unknown; pass?: unknown }
    return typeof at === 'string' && typeof pass === 'boolean' ?
        `preflight: ${pass ? 'pass' : 'fail'} at ${at}`
      : 'preflight: not run'
  } catch {
    return 'preflight: not run'
  }
}

const reachableText = (paths: readonly string[]): string => (paths.length === 0 ? 'none' : paths.join(', '))

const reportOf = (o: {
  facts: RunFacts
  at: string
  chosen: Chosen
  outcome: Outcome
  evaluated: SubmitResult
  raw: ReadonlyMap<string, RawResult>
  ended: Awaited<ReturnType<typeof runStatus>>['ended']
  measures: readonly string[]
  scan: number | undefined
  preflight: string
}): string => {
  const { facts, chosen, evaluated } = o
  const prior = priorSlots(chosen)
  const priorSet = chosen.result?.set as JudgeResult | undefined
  return [
    `# Run report: ${facts.trial}, run ${String(facts.run)}`,
    '',
    `- Trial: ${facts.trial}`,
    `- Tag: wishem/trial/${facts.trial}`,
    `- Commit: ${facts.pinCommit}`,
    `- sha256 of trial-pin.json: ${facts.pinSha256}`,
    `- Date: ${o.at.slice(0, 10)}`,
    `- Model of the designer: ${facts.designerModel}`,
    `- Model of the in-app agent: ${facts.agentModel}`,
    `- Model of the judge: ${facts.judge.model}`,
    `- Model of the leak check: ${facts.judge.checkModel}`,
    `- Leak check: ${facts.leakCheck ?? 'on'}`,
    `- Vision: ${facts.visionSha256 === undefined ? 'hidden' : 'open'}`,
    '',
    o.preflight,
    '',
    `Outcome: ${o.outcome} (submit ${String(chosen.n)})`,
    '',
    `End of the run: ended: ${endText(o.ended)}`,
    '',
    `criteria reachable: ${reachableText(evaluated.criteriaReachable)}`,
    '',
    o.scan === undefined ? 'scan: not run' : `scan: ${String(o.scan)} tries`,
    '',
    '## Slots',
    '',
    '| slot | submit | evaluation | made in Wishem | picture score at submit | picture score at evaluation | raw score | final minus raw |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...evaluated.slots.map((slot) => slotRow(slot, prior, o.raw.get(slot.slot))),
    '',
    `Set score: ${score(priorSet)} at submit, ${score(evaluated.set)} at evaluation`,
    '',
    '## Animations and screenshot',
    '',
    '| judge | score at submit | score at evaluation |',
    '| --- | --- | --- |',
    ...judgeRows(evaluated, chosen.result ?? {}),
    '',
    '## Measures',
    '',
    '```text',
    ...o.measures,
    '```',
    '',
  ].join('\n')
}

/**
 * Moves the earlier `evaluation.json` and `report.md` to the next free number.
 */
const rotate = async (folder: string): Promise<void> => {
  const first = [`${EVALUATION}.json`, `${REPORT}.md`]
  const present = (await Promise.all(first.map((name) => readOrNull(join(folder, name))))).some((text) => text !== null)
  if (!present) {
    return
  }
  for (let k = 1; ; k += 1) {
    const taken = await Promise.all(
      [`${EVALUATION}-${String(k)}.json`, `${REPORT}-${String(k)}.md`].map((name) => readOrNull(join(folder, name))),
    )
    if (taken.every((text) => text === null)) {
      await Promise.all(
        [
          [first[0], `${EVALUATION}-${String(k)}.json`],
          [first[1], `${REPORT}-${String(k)}.md`],
        ].map(([from, to]) =>
          rename(join(folder, from), join(folder, to)).catch((error: unknown) => {
            if (!missing(error)) {
              throw error
            }
          }),
        ),
      )
      return
    }
  }
}

/**
 * The baseline arm of a run that has `baseline` in its configuration. A run that has the arm already makes none. The
 * facts of `run.json` get `baselineArm`, and the report gets the section `## Baseline arm`. A fault of the arm keeps the
 * evaluation, and rejects with a `RunError` that names the arm.
 */
const withBaseline = async (run: string, report: string, options: BaselineOptions): Promise<string> => {
  if ((await readBaseline(run)) !== undefined) {
    return report
  }
  try {
    const { result } = await runBaseline(run, options)
    const file = join(run, PRIVATE, 'run.json')
    const facts = JSON.parse(await readFile(file, 'utf8')) as RunFacts
    const { at, options: count, cost } = result
    const armFact = { at, options: count, requests: cost.requests, failed: cost.failed, usd: await baselineCost(run) }
    await writeFile(file, `${JSON.stringify({ ...facts, baselineArm: armFact }, null, 2)}\n`, { mode: 0o600 })
    const lines = formatBaseline(result)
    const full = `${report}\n## Baseline arm\n\n${lines.map((line) => `- ${line}`).join('\n')}\n`
    await writeFile(join(run, PRIVATE, `${REPORT}.md`), full, { mode: 0o600 })
    return full
  } catch (error) {
    if (error instanceof RunError) {
      throw new RunError(`the baseline arm failed: ${error.message}`, error.raw)
    }
    throw error
  }
}

const summaryOf = (outcome: Outcome, n: number, evaluated: SubmitResult): string => {
  const low =
    outcome === 'pass from luck' || outcome === 'fail' ?
      evaluated.slots.flatMap((slot) =>
        !slot.pass && slot.judge?.score !== undefined ?
          [`${slot.slot} ${slot.judge.score.toFixed(1)} at evaluation`]
        : [],
      )
    : []
  return `evaluate: ${outcome} (submit ${String(n)}${low.map((text) => `; ${text}`).join('')})`
}

/**
 * The evaluation of a run: the final check on the frozen set of the passing submit, else of the last submit, else of
 * the current slot files frozen as submit 0. The check calls the model command of the run with the operator token, so
 * the limits of the run do not stop it. It writes `private/evaluation.json`, `private/report.md`, and the contact sheets.
 * Earlier `evaluation.json` and `report.md` move to numbered names. It rejects with a `RunError` when the judge cannot
 * run, and writes no report then. The measures of the report come after the check, so they include its model lines.
 */
export const evaluateRun = async (
  run: string,
  options: SubmitOptions = {},
  baseline: BaselineOptions = {},
): Promise<{ outcome: Outcome; report: string; summary: string }> => {
  const clock = options.clock ?? realClock
  const facts = await readRun(run)
  const { thresholds } = facts
  if (
    thresholds.picture === null ||
    thresholds.animation === null ||
    thresholds.screenshot === null ||
    thresholds.set === null
  ) {
    throw new RunError('the run has no thresholds.')
  }
  const names = await slotNames(facts)
  const gateNames = gateOnlySlots(names, await readAssetSlots(facts.project))
  let chosen = await chooseSubmit(run)
  if (chosen === undefined) {
    const quiet = await waitQuiet(
      facts.project,
      options.driver ?? (await preflightDriver(run)) ?? 'wishem-driver',
      { quietMs: options.quietMs, quietLimitMs: options.quietLimitMs, pollMs: options.pollMs },
      clock,
    )
    if (!quiet.quiet) {
      throw new NotQuiet(`${quiet.reason}. Wait, then run evaluate again.`)
    }
    chosen = await freezeCurrent(facts, run, [...names, ...gateNames])
  }
  const files = await readFrozen(run, chosen.n, names)
  const gateFiles = await readFrozen(run, chosen.n, gateNames)
  const criteria = await readCriteriaFile(join(run, PRIVATE, 'criteria.txt')).catch(() => {
    throw new RunError('the criteria file cannot be read.')
  })
  const token = await ensureOperatorToken(run)
  const host = createModelHost({
    command: [process.execPath, modelBin],
    criteria,
    leakCheck: facts.leakCheck,
    fixedTexts: await judgeFixedTexts(),
    log: join(run, PRIVATE, 'model.jsonl'),
    env: { WISHEM_IMAGE_TRIAL_RUN: run, WISHEM_IMAGE_TRIAL_OPERATOR: token },
  })
  let evaluated: SubmitResult
  let raw: ReadonlyMap<string, RawResult>
  try {
    const done = await finalCheck({
      run: facts,
      folder: facts.project,
      files,
      gateFiles,
      call: (request) => host.ask(request),
      criteriaMark: host.criteriaMark,
      criteria,
    })
    raw = await judgeRaw({
      run: facts,
      folder: facts.project,
      slots: done.slots.map(({ slot }) => slot),
      call: (request) => host.ask(request),
      criteriaMark: host.criteriaMark,
    })
    const at = new Date(clock.now()).toISOString()
    evaluated = { n: chosen.n, at, ...done }
  } catch (error) {
    if (error instanceof ModelRefusedError) {
      throw new RunError(`the judge could not run: ${designerRefusal(error.message)}`)
    }
    throw error
  } finally {
    await host.stop()
  }
  const problem = [
    ...evaluated.slots.map((slot) => slot.judge),
    ...[...raw.values()].map((one) => one.judge),
    evaluated.set,
  ].find((judge) => judge?.problem !== undefined)
  if (problem !== undefined) {
    throw new RunError(`the judge could not run: ${designerProblem(problem.problem ?? '')}`)
  }

  const atSubmit = typeof chosen.result?.result === 'string' ? chosen.result.result : undefined
  const outcome = outcomeOf(chosen, atSubmit, evaluated)
  const folder = join(run, PRIVATE)
  await rotate(folder)
  await writeFile(
    join(folder, `${EVALUATION}.json`),
    `${JSON.stringify(
      {
        outcome,
        submit: atSubmit ?? null,
        ...evaluated,
        slots: evaluated.slots.map((slot) => {
          const best = raw.get(slot.slot)
          const lift = liftOf(slot, best)
          return { ...slot, ...(best === undefined ? {} : { raw: best }), ...(lift === undefined ? {} : { lift }) }
        }),
      },
      null,
      2,
    )}\n`,
    { mode: 0o600 },
  )
  await writeContactSheets(folder, await readAssetSlots(facts.project), new Map([...gateFiles, ...files]))
  const { ended } = await runStatus(run, { clock })
  const measures = formatMeasures(await measureRun(run))
  const scan = await readScanCount(run)
  const preflight = await preflightText(run)
  const writtenSteps = await writtenStepsOf(facts)
  await writeFile(join(folder, 'run.json'), `${JSON.stringify({ ...facts, writtenSteps }, null, 2)}\n`, { mode: 0o600 })
  const report = reportOf({
    facts,
    at: evaluated.at,
    chosen,
    outcome,
    evaluated,
    raw,
    ended,
    measures,
    scan,
    preflight,
  })
  await writeFile(join(folder, `${REPORT}.md`), report, { mode: 0o600 })
  const full = facts.baseline === true ? await withBaseline(run, report, baseline) : report
  return { outcome, report: full, summary: summaryOf(outcome, chosen.n, evaluated) }
}
