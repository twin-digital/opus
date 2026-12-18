import { readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { RunError } from './config.js'
import type { Measure } from './measures.js'
import { readRun, type RunFacts } from './run.js'

const PRIVATE = 'private'
const SCORE_ROWS = new Set(['picture scores', 'set scores'])
const NOT_COMPARED = 'scores are not compared: the judge version or the criteria differ'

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

interface Loaded {
  run: string
  facts: RunFacts
  measures: readonly Measure[]
  // judge versions of the submits, sorted
  judges: readonly string[]
}

const judgesOf = async (run: string): Promise<readonly string[]> => {
  const text = (await readOrNull(join(run, PRIVATE, 'submits.jsonl'))) ?? ''
  const found = text
    .split('\n')
    .filter((line) => line !== '')
    .flatMap((line) => {
      try {
        const { judge } = JSON.parse(line) as { judge?: unknown }
        return typeof judge === 'string' ? [judge] : []
      } catch {
        return []
      }
    })
  return [...new Set(found)].sort()
}

const load = async (run: string): Promise<Loaded> => {
  const facts = await readRun(run)
  const text = await readOrNull(join(run, PRIVATE, 'measures.json'))
  if (text === null) {
    throw new RunError(`${run} has no measures; run measures first`)
  }
  return { run, facts, measures: JSON.parse(text) as Measure[], judges: await judgesOf(run) }
}

const same = (values: readonly unknown[]): boolean =>
  values.every((value) => JSON.stringify(value) === JSON.stringify(values[0]))

type Part = [name: string, pick: (loaded: Loaded) => unknown]

const judgePart: Part = [
  'judge version',
  ({ facts, judges }) => [facts.judge.model, facts.judge.checkModel, facts.judge.samples, judges],
]
const criteriaPart: Part = ['criteria', ({ facts }) => [facts.criteriaMark, facts.criteriaSha256]]

const PARTS: readonly Part[] = [
  ['pin commit', ({ facts }) => facts.pinCommit],
  ['brief', ({ facts }) => facts.briefSha256],
  criteriaPart,
  ['gate set', ({ facts }) => facts.gates],
  judgePart,
  ['thresholds', ({ facts }) => facts.thresholds],
  ['limits', ({ facts }) => facts.limits],
  ['designer model', ({ facts }) => facts.designerModel],
  ['agent model', ({ facts }) => facts.agentModel],
  ['vision', ({ facts }) => facts.visionSha256 ?? null],
]

const valueText = (value: Measure['value'] | undefined): string =>
  value === undefined ? '-'
  : typeof value === 'object' ?
    Object.keys(value).length === 0 ?
      'none'
    : Object.entries(value)
        .map(([key, one]) => `${key} ${String(one)}`)
        .join(', ')
  : String(value)

export const table = (rows: readonly (readonly string[])[]): string[] => {
  const widths = (rows[0] ?? []).map((_, column) => Math.max(...rows.map((row) => row[column]?.length ?? 0)))
  return rows.map((row) =>
    row
      .map((cell, column) => cell.padEnd(widths[column] ?? 0))
      .join('  ')
      .trimEnd(),
  )
}

const namesOf = (runs: readonly string[]): string[] => {
  const names = runs.map((run) => basename(run))
  return names.map((name, index) =>
    names.indexOf(name) === index && names.lastIndexOf(name) === index ? name : (runs[index] ?? name),
  )
}

/**
 * The table of the measures of two or more runs, the parts of `run.json` that differ, and the line about the scores.
 * The scores are not compared when the judge version or the criteria differ. Rejects with a `RunError` when a run has no
 * `measures.json`.
 */
export const compareRuns = async (runs: readonly string[]): Promise<string> => {
  const loaded = await Promise.all(runs.map(load))
  const differs = PARTS.filter(([, pick]) => !same(loaded.map(pick))).map(([name]) => name)
  const comparable = [judgePart, criteriaPart].every(([, pick]) => same(loaded.map(pick)))
  const order: string[] = []
  for (const { measures } of loaded) {
    for (const { name } of measures) {
      if (!order.includes(name) && (comparable || !SCORE_ROWS.has(name))) {
        order.push(name)
      }
    }
  }
  const rows = [
    ['measure', ...namesOf(runs)],
    ...order.map((name) => [
      name,
      ...loaded.map(({ measures }) => valueText(measures.find((measure) => measure.name === name)?.value)),
    ]),
  ]
  return [
    ...table(rows),
    '',
    `differs: ${differs.length === 0 ? 'none' : differs.join(', ')}`,
    ...(comparable ? [] : [NOT_COMPARED]),
    '',
  ].join('\n')
}
