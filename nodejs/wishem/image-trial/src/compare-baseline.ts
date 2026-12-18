import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { RunError } from './config.js'
import { table } from './compare.js'
import { readBaseline, type BaselineResult } from './baseline.js'
import type { SlotResult, SubmitResult } from './final-check.js'
import { readGatewayRecord } from './gateway.js'
import { usdText } from './price.js'

const NOT_COMPARED = 'scores are not compared: the judge version or the criteria differ'

const readEvaluation = async (run: string): Promise<SubmitResult> => {
  const text = await readFile(join(run, 'private', 'evaluation.json'), 'utf8').catch(() => undefined)
  if (text === undefined) {
    throw new RunError(`${run} has no evaluation; run evaluate first`)
  }
  return JSON.parse(text) as SubmitResult
}

const gatesPass = (slot: SlotResult | undefined): string =>
  slot === undefined ? 'no picture'
  : slot.gates.every(({ verdict }) => verdict.pass) ? 'gates pass'
  : 'gates fail'

const cell = (score: number | undefined, gates: string, show: boolean): string =>
  `${show && score !== undefined ? score.toFixed(1) : '-'}  ${gates}`

const scoreCell = (score: number | undefined, advisory: boolean | undefined, show: boolean): string =>
  show && score !== undefined ? `${score.toFixed(1)}${advisory === true ? ' (advisory)' : ''}` : '-'

/**
 * The table of the Wishem run against the baseline arm: the picture score and the gates of each slot, the set score and
 * the set gates, and the image cost of each arm. The scores are not compared when the judge versions differ. Rejects
 * with a `RunError` when the run has no `evaluation.json` or no baseline.
 */
export const compareBaseline = async (run: string): Promise<string> => {
  const evaluation = await readEvaluation(run)
  const baseline: BaselineResult | undefined = await readBaseline(run)
  if (baseline === undefined) {
    throw new RunError(`${run} has no baseline; run baseline first`)
  }
  const comparable = evaluation.judge === baseline.judge
  const names = [...new Set([...evaluation.slots, ...baseline.slots].map(({ slot }) => slot))]
  const animationNames = [...new Set([...evaluation.animations, ...baseline.animations].map(({ name }) => name))]
  const setGates = (result: SubmitResult | BaselineResult): string =>
    result.setGates.every(({ verdict, advisory }) => advisory === true || verdict === 'skipped' || verdict.pass) ?
      'gates pass'
    : 'gates fail'
  const runCost = (await readGatewayRecord(run)).reduce(
    (sum, { cost }) => sum + (typeof cost === 'number' ? cost : 0),
    0,
  )
  const rows = [
    ['slot', 'wishem', 'baseline'],
    ...names.map((name) => {
      const wishem = evaluation.slots.find(({ slot }) => slot === name)
      const plain = baseline.slots.find(({ slot }) => slot === name)
      return [
        name,
        cell(wishem?.judge?.score, gatesPass(wishem), comparable),
        cell(plain?.judge?.score, gatesPass(plain), comparable),
      ]
    }),
    ...animationNames.map((name) => [
      `animation ${name}`,
      scoreCell(evaluation.animations.find((one) => one.name === name)?.judge.score, undefined, comparable),
      scoreCell(baseline.animations.find((one) => one.name === name)?.judge.score, undefined, comparable),
    ]),
    [
      'screenshot',
      scoreCell(evaluation.screenshot?.judge.score, evaluation.screenshot?.advisory, comparable),
      scoreCell(baseline.screenshot?.judge.score, baseline.screenshot?.advisory, comparable),
    ],
    [
      'set',
      cell(evaluation.set?.score, setGates(evaluation), comparable),
      cell(baseline.set?.score, setGates(baseline), comparable),
    ],
    ['image cost', usdText(runCost), `${usdText(baseline.cost.usd)} (apart from the budget of the run)`],
  ]
  return [...table(rows), '', ...(comparable ? [] : [NOT_COMPARED]), ''].join('\n')
}
