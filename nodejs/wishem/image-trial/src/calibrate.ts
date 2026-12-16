import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readPng, writePng } from '@thrashplay/wishem-art-judge'
import { createModelHost, ModelRefusedError, readCriteriaFile } from '@thrashplay/wishem-construct-manager/node'
import { judgeFixedTexts, loadJudge, type NamedPicture } from '@thrashplay/wishem-image-pipeline/node'
import { readAssetSlots } from '@thrashplay/wishem-trial-game'
import { RunError } from './config.js'
import { ensureOperatorToken } from './model-command.js'
import { readRun } from './run.js'
import { designerProblem, designerRefusal, modelBin } from './submit.js'

type Label = 'good' | 'middle' | 'bad'

const LABELS: readonly Label[] = ['good', 'middle', 'bad']
const PRIVATE = 'private'

export interface LabelScores {
  mean: number
  low: number
  high: number
  set?: number
}

export interface Calibration {
  picture: number
  set: number | null
  labels: Readonly<Record<Label, LabelScores>>
}

const oneDecimal = (value: number): number => Math.round(value * 10) / 10

const mean = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0) / values.length

const missing = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error.code === 'ENOENT' || error.code === 'ENOTDIR')

const pictureNames = async (folder: string): Promise<string[]> =>
  (await readdir(folder).catch((error: unknown) => (missing(error) ? [] : Promise.reject(error as Error))))
    .filter((name) => name.endsWith('.png'))
    .map((name) => name.slice(0, -'.png'.length))
    .sort()

/**
 * Scores the pictures of the folders `good`, `middle`, and `bad` of `pictures` with the judges of the run, through the
 * model command of the run with the operator token. Writes `private/calibration.json` and proposes the thresholds. It
 * writes no threshold into a configuration. Rejects with a `RunError` when a label has no picture or the judge cannot
 * run.
 */
export const calibrate = async (run: string, pictures: string): Promise<Calibration> => {
  const facts = await readRun(run)
  const names =
    facts.slots === 'all' ? (await readAssetSlots(facts.project)).slots.map(({ name }) => name) : facts.slots
  const found = new Map<Label, string[]>()
  for (const label of LABELS) {
    const list = await pictureNames(join(pictures, label))
    if (list.length === 0) {
      throw new RunError(`${pictures}/${label} has no picture`)
    }
    found.set(label, list)
  }

  const criteria = await readCriteriaFile(join(run, PRIVATE, 'criteria.txt')).catch(() => {
    throw new RunError('the criteria file cannot be read.')
  })
  const token = await ensureOperatorToken(run)
  const host = createModelHost({
    command: [process.execPath, modelBin],
    criteria,
    fixedTexts: await judgeFixedTexts(),
    log: join(run, PRIVATE, 'model.jsonl'),
    env: { WISHEM_IMAGE_TRIAL_RUN: run, WISHEM_IMAGE_TRIAL_OPERATOR: token },
  })
  const judge = await loadJudge()
  const options = {
    call: (request: Parameters<typeof host.ask>[0]) => host.ask(request),
    criteriaMark: host.criteriaMark,
    settings: facts.judge,
    encode: writePng,
  }
  const scores = new Map<Label, { pictures: number[]; set?: number }>()
  const problems: (string | undefined)[] = []
  try {
    for (const label of LABELS) {
      const list = found.get(label) ?? []
      const named: NamedPicture[] = []
      for (const name of list) {
        const bytes = await readFile(join(pictures, label, `${name}.png`))
        try {
          named.push({ name, picture: readPng(bytes) })
        } catch {
          throw new RunError(`${pictures}/${label}/${name}.png is not a PNG file`)
        }
      }
      const results = await judge.judgePictures(
        named.map(({ picture }) => picture),
        options,
      )
      const full = names.every((name) => list.includes(name))
      const set =
        full ?
          await judge.judgeSet(
            names.flatMap((name) => named.filter((one) => one.name === name)),
            options,
          )
        : undefined
      problems.push(...results.map(({ problem }) => problem), set?.problem)
      scores.set(label, {
        pictures: results.map(({ score }) => score ?? 0),
        ...(set?.score === undefined ? {} : { set: set.score }),
      })
    }
  } catch (error) {
    if (error instanceof ModelRefusedError) {
      throw new RunError(`the judge could not run: ${designerRefusal(error.message)}`)
    }
    throw error
  } finally {
    await host.stop()
  }
  const problem = problems.find((one) => one !== undefined)
  if (problem !== undefined) {
    throw new RunError(`the judge could not run: ${designerProblem(problem)}`)
  }

  const labels = Object.fromEntries(
    LABELS.map((label) => {
      const one = scores.get(label) ?? { pictures: [] }
      return [
        label,
        {
          mean: oneDecimal(mean(one.pictures)),
          low: Math.min(...one.pictures),
          high: Math.max(...one.pictures),
          ...(one.set === undefined ? {} : { set: one.set }),
        },
      ]
    }),
  ) as Record<Label, LabelScores>
  const good = scores.get('good')
  const middle = scores.get('middle')
  const result: Calibration = {
    picture: oneDecimal((labels.good.low + labels.middle.high) / 2),
    set: good?.set === undefined || middle?.set === undefined ? null : oneDecimal((good.set + middle.set) / 2),
    labels,
  }
  await mkdir(join(run, PRIVATE), { recursive: true })
  await writeFile(join(run, PRIVATE, 'calibration.json'), `${JSON.stringify(result, null, 2)}\n`, { mode: 0o600 })
  return result
}

const fixed = (value: number): string => value.toFixed(1)

/**
 * The lines of the result: one for each label, then the proposed thresholds.
 */
export const formatCalibration = (result: Calibration): string[] => [
  ...LABELS.map((label) => {
    const { mean: average, low, high, set } = result.labels[label]
    return `${label.padEnd(7)} mean ${fixed(average)}  low ${fixed(low)}  high ${fixed(high)}${set === undefined ? '' : `  set ${fixed(set)}`}`
  }),
  `picture threshold ${fixed(result.picture)}, ${result.set === null ? 'no set threshold' : `set threshold ${fixed(result.set)}`}: the owner approves the thresholds`,
]
