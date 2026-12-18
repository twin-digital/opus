import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readPng, writePng } from '@thrashplay/wishem-art-judge'
import { createModelHost, ModelRefusedError, readCriteriaFile } from '@thrashplay/wishem-construct-manager/node'
import { judgeFixedTexts, loadJudge, type NamedPicture, type Verdict } from '@thrashplay/wishem-image-pipeline/node'
import { readAssetSlots, sceneOf } from '@thrashplay/wishem-trial-game'
import { finalCheckGates, TICK_MS } from './final-check.js'
import { RunError } from './config.js'
import { ensureOperatorToken } from './model-command.js'
import { readRun } from './run.js'
import { drawScreenshot, sceneSlots } from './scene.js'
import { writeContactSheets } from './sheet.js'
import { designerProblem, designerRefusal, modelBin } from './submit.js'

type Label = 'good' | 'middle' | 'bad'

const LABELS: readonly Label[] = ['good', 'middle', 'bad']
const PRIVATE = 'private'

export interface LabelScores {
  mean: number
  low: number
  high: number
  set?: number
  animation?: { low: number; high: number }
  screenshot?: number
}

export interface GateRange {
  low: number
  high: number
}

export interface GateProposal {
  good: GateRange | null
  middle: GateRange | null
  bad: GateRange | null
  proposed: number | null
}

export interface Calibration {
  picture: number
  set: number | null
  animation: number | null
  screenshot: number | null
  labels: Readonly<Record<Label, LabelScores>>
  /**
   * Keyed `<check>.<setting>`, in the order of `SETTINGS`.
   */
  gates: Readonly<Record<string, GateProposal>>
}

type Gates = Awaited<ReturnType<typeof finalCheckGates>>

interface Setting {
  key: string
  limit: 'lower' | 'upper'
  /**
   * The values of one label, from its gate verdicts.
   */
  values: (gates: Gates) => number[]
}

const verdicts = (gates: Gates, check: string): Verdict[] => [
  ...gates.slots.flatMap((slot) => slot.gates.filter((gate) => gate.check === check).map(({ verdict }) => verdict)),
  ...gates.setGates.flatMap((gate) => (gate.check === check && gate.verdict !== 'skipped' ? [gate.verdict] : [])),
]

const measure = (check: string, name: string) => (gates: Gates) =>
  verdicts(gates, check).flatMap(({ measures }) => (name in measures ? [measures[name]] : []))

const measuresWith = (check: string, prefix: string) => (gates: Gates) =>
  verdicts(gates, check).flatMap(({ measures }) =>
    Object.entries(measures)
      .filter(([key]) => key.startsWith(prefix))
      .map(([, value]) => value),
  )

/**
 * The growth in percent of each step from one frame area to the next. A step from an area of 0 gives no value.
 */
const growthSteps = (gates: Gates): number[] =>
  verdicts(gates, 'growth').flatMap(({ measures }) => {
    const areas = Object.entries(measures)
      .filter(([key]) => key.startsWith('area.'))
      .map(([, area]) => area)
    return areas.flatMap((area, index) =>
      index === 0 || areas[index - 1] === 0 ?
        []
      : [Math.floor(((area - areas[index - 1]) * 10_000) / areas[index - 1]) / 100],
    )
  })

/**
 * The gate settings of D10, in the order of their lines.
 */
const SETTINGS: readonly Setting[] = [
  { key: 'palette.colours', limit: 'upper', values: measure('palette', 'colours') },
  { key: 'body.share', limit: 'lower', values: measure('body', 'share') },
  { key: 'setPalette.colours', limit: 'upper', values: measure('setPalette', 'colours') },
  { key: 'frames.differMin', limit: 'lower', values: measuresWith('frames', 'differ.') },
  { key: 'frames.differMax', limit: 'upper', values: measuresWith('frames', 'differ.') },
  { key: 'growth.grow', limit: 'lower', values: growthSteps },
  { key: 'series.keep2Min', limit: 'lower', values: measure('series', 'keep2') },
  { key: 'series.keep2Max', limit: 'upper', values: measure('series', 'keep2') },
  { key: 'series.keep3Min', limit: 'lower', values: measure('series', 'keep3') },
  { key: 'series.keep3Max', limit: 'upper', values: measure('series', 'keep3') },
  { key: 'seams.ratio', limit: 'upper', values: measure('seams', 'ratio') },
  { key: 'contrast.lightness', limit: 'lower', values: measure('contrast', 'lightness') },
]

const rangeOf = (values: readonly number[]): GateRange | null =>
  values.length === 0 ? null : { low: Math.min(...values), high: Math.max(...values) }

/**
 * A value to one decimal, down or up. The value has two decimals at most, so it goes through hundredths.
 */
const roundTenth = (value: number, direction: 'lower' | 'upper'): number => {
  const hundredths = Math.round(value * 100)
  return (direction === 'lower' ? Math.floor(hundredths / 10) : Math.ceil(hundredths / 10)) / 10
}

const proposeGates = (byLabel: ReadonlyMap<Label, Gates>): Record<string, GateProposal> =>
  Object.fromEntries(
    SETTINGS.map(({ key, limit, values }) => {
      const [good, middle, bad] = LABELS.map((label) => {
        const gates = byLabel.get(label)
        return rangeOf(gates === undefined ? [] : values(gates))
      })
      const edge =
        good === null ? null
        : limit === 'lower' ? good.low
        : good.high
      return [key, { good, middle, bad, proposed: edge === null ? null : roundTenth(edge, limit) }]
    }),
  )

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
 * Scores the pictures, the animations, the screenshot, and the set of the folders `good`, `middle`, and `bad` of
 * `pictures` with the judges of the run, through the model command of the run with the operator token. Writes
 * `private/calibration.json` and the contact sheets of each label into `private/calibration/<label>/`, and proposes the
 * thresholds. It writes no threshold into a configuration. Rejects with a `RunError` when a label has no picture or the
 * judge cannot run.
 */
export const calibrate = async (run: string, pictures: string): Promise<Calibration> => {
  const facts = await readRun(run)
  const manifest = await readAssetSlots(facts.project)
  const names = facts.slots === 'all' ? manifest.slots.map(({ name }) => name) : facts.slots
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
    leakCheck: facts.leakCheck,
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
  const scores = new Map<Label, { pictures: number[]; set?: number; animations: number[]; screenshot?: number }>()
  const gateResults = new Map<Label, Gates>()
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
      gateResults.set(
        label,
        await finalCheckGates({ manifest, slots: names, gates: facts.gates, pictures: named, gatePictures: [] }),
      )
      const results = await judge.judgePictures(named, options)
      const animations = []
      for (const { name, frames, loop, frameTicks } of manifest.animations) {
        const pieces = frames.map((frame) => named.find((one) => one.name === frame))
        if (pieces.every((piece) => piece !== undefined)) {
          animations.push(
            await judge.judgeAnimation(
              { name, frames: pieces, loop, frameMs: frameTicks === null ? null : frameTicks * TICK_MS },
              options,
            ),
          )
        }
      }
      const full = names.every((name) => list.includes(name))
      let screenshot
      let set
      if (full) {
        const scene = sceneOf(manifest)
        const drawn = new Map(named.map(({ name, picture }) => [name, picture]))
        screenshot = await judge.judgeScreenshot(
          { picture: drawScreenshot(scene, drawn), slots: sceneSlots(scene).filter((slot) => drawn.has(slot)) },
          options,
        )
        set = await judge.judgeSet(
          names.flatMap((name) => named.filter((one) => one.name === name)),
          options,
        )
      }
      problems.push(
        ...results.map(({ problem }) => problem),
        ...animations.map(({ problem }) => problem),
        screenshot?.problem,
        set?.problem,
      )
      scores.set(label, {
        pictures: results.map(({ score }) => score ?? 0),
        animations: animations.map(({ score }) => score ?? 0),
        ...(set?.score === undefined ? {} : { set: set.score }),
        ...(screenshot?.score === undefined ? {} : { screenshot: screenshot.score }),
      })
      const files = new Map(
        await Promise.all(
          list.map(async (name) => [name, await readFile(join(pictures, label, `${name}.png`))] as const),
        ),
      )
      const sheets = join(run, PRIVATE, 'calibration', label)
      await mkdir(sheets, { recursive: true })
      await writeContactSheets(sheets, manifest, files)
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
      const one = scores.get(label) ?? { pictures: [], animations: [] }
      return [
        label,
        {
          mean: oneDecimal(mean(one.pictures)),
          low: Math.min(...one.pictures),
          high: Math.max(...one.pictures),
          ...(one.set === undefined ? {} : { set: one.set }),
          ...(one.animations.length === 0 ?
            {}
          : { animation: { low: Math.min(...one.animations), high: Math.max(...one.animations) } }),
          ...(one.screenshot === undefined ? {} : { screenshot: one.screenshot }),
        },
      ]
    }),
  ) as Record<Label, LabelScores>
  const good = scores.get('good')
  const middle = scores.get('middle')
  const result: Calibration = {
    picture: oneDecimal((labels.good.low + labels.middle.high) / 2),
    animation:
      labels.good.animation === undefined || labels.middle.animation === undefined ?
        null
      : oneDecimal((labels.good.animation.low + labels.middle.animation.high) / 2),
    screenshot:
      good?.screenshot === undefined || middle?.screenshot === undefined ?
        null
      : oneDecimal((good.screenshot + middle.screenshot) / 2),
    set: good?.set === undefined || middle?.set === undefined ? null : oneDecimal((good.set + middle.set) / 2),
    labels,
    gates: proposeGates(gateResults),
  }
  await mkdir(join(run, PRIVATE), { recursive: true })
  await writeFile(join(run, PRIVATE, 'calibration.json'), `${JSON.stringify(result, null, 2)}\n`, { mode: 0o600 })
  return result
}

const fixed = (value: number): string => value.toFixed(1)

const bounds = (range: GateRange | null): string =>
  range === null ? 'no value' : `${String(range.low)} to ${String(range.high)}`

/**
 * The lines of the result: one for each label, one for each gate setting, then the proposed thresholds.
 */
export const formatCalibration = (result: Calibration): string[] => [
  ...LABELS.map((label) => {
    const { mean: average, low, high, set, animation, screenshot } = result.labels[label]
    return [
      `${label.padEnd(7)} mean ${fixed(average)}  low ${fixed(low)}  high ${fixed(high)}`,
      set === undefined ? '' : `  set ${fixed(set)}`,
      animation === undefined ? '' : `  animation ${fixed(animation.low)} to ${fixed(animation.high)}`,
      screenshot === undefined ? '' : `  screenshot ${fixed(screenshot)}`,
    ].join('')
  }),
  ...Object.entries(result.gates).map(
    ([key, { good, middle, bad, proposed }]) =>
      `gate ${key}: good ${bounds(good)}, middle ${bounds(middle)}, bad ${bounds(bad)}, proposed ${proposed === null ? 'none' : String(proposed)}`,
  ),
  `${[
    `picture threshold ${fixed(result.picture)}`,
    result.animation === null ? 'no animation threshold' : `animation threshold ${fixed(result.animation)}`,
    result.screenshot === null ? 'no screenshot threshold' : `screenshot threshold ${fixed(result.screenshot)}`,
    result.set === null ? 'no set threshold' : `set threshold ${fixed(result.set)}`,
  ].join(', ')}: the owner approves the thresholds`,
]
