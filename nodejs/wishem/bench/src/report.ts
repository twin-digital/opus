import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { resultFileName, type ResultFile } from './results.ts'
import { stats, type Stats } from './stats.ts'

type CaseName = Pick<ResultFile, 'kind' | 'mode' | 'stepMs'>

const STEPS = [50, 33, 16] as const
const TICK_LIMIT_MS = 4
const FRAME_LIMIT_MS = 8
const MOTION_LIMIT_PIXELS = 2
const NO_SAMPLE = 1e9
const LIMIT_2_NOT_VALID = 'limit 2 not valid'

const CASES: readonly CaseName[] = [
  ...STEPS.map((stepMs) => ({ kind: 'tick', mode: 'node', stepMs }) as const),
  ...STEPS.flatMap((stepMs) =>
    (['production', 'development'] as const).map((mode) => ({ kind: 'frame', mode, stepMs }) as const),
  ),
]

/**
 * The runs of one case: the kept run, and what the report says about all of them.
 */
interface CaseResult {
  /**
   * The run with the median value of the limit 2. For a case with no frame commit, the run with the median 95th
   * percentile of `samples.main`.
   */
  readonly kept: ResultFile
  readonly runs: number
  /**
   * The sum of each run.
   */
  readonly notValid: number
  /**
   * Of the kept run: `samples.main`. Undefined with no sample.
   */
  readonly numbers: Stats | undefined
  /**
   * Of the kept run: the frame commits of a frame case. Undefined with no sample.
   */
  readonly frameNumbers: Stats | undefined
  /**
   * Of the kept run: the motion of a frame case. Undefined with no sample.
   */
  readonly motionNumbers: Stats | undefined
}

const numbersOf = (samples: readonly number[]): Stats | undefined => (samples.length === 0 ? undefined : stats(samples))

/**
 * The value that picks the kept run: the 95th percentile of the tick commit plus the 95th percentile of the frame
 * commit for a frame case, and the 95th percentile of the tick time for a tick case.
 */
const keptValue = (result: ResultFile): number => {
  const main = numbersOf(result.samples.main)?.p95 ?? NO_SAMPLE
  if (result.kind === 'tick') {
    return main
  }
  return main + (numbersOf(result.samples.second)?.p95 ?? NO_SAMPLE)
}

const caseOf = (results: readonly ResultFile[], name: CaseName): CaseResult => {
  const file = resultFileName(name)
  const runs = results.filter((result) => resultFileName(result) === file)
  if (runs.length === 0) {
    throw new Error(`There is no result for the case ${file}.`)
  }
  const kept = [...runs].sort((a, b) => keptValue(a) - keptValue(b))[Math.floor(runs.length / 2)]
  return {
    kept,
    runs: runs.length,
    notValid: runs.reduce((sum, run) => sum + run.notValid, 0),
    numbers: numbersOf(kept.samples.main),
    frameNumbers: kept.kind === 'frame' ? numbersOf(kept.samples.second) : undefined,
    motionNumbers: numbersOf(kept.motion),
  }
}

export type Verdict = 'pass' | 'fail' | 'not valid'

export interface TimeLimit {
  readonly verdict: Verdict
  /**
   * The largest 95th percentile of the steps, and its step. Undefined with no sample.
   */
  readonly worst: { readonly p95: number; readonly stepMs: number } | undefined
}

/**
 * The sum of the 95th percentile of the tick commit and of the 95th percentile of the frame commit.
 */
export interface FrameSum {
  readonly sum: number
  readonly tickCommit: number
  readonly frameCommit: number
  readonly stepMs: number
}

export interface FrameLimit {
  readonly verdict: Verdict
  /**
   * The largest sum of the steps. Undefined with no sample.
   */
  readonly worst: FrameSum | undefined
}

export interface Limits {
  readonly tick: TimeLimit
  readonly frame: FrameLimit
  /**
   * The development page. It decides no limit.
   */
  readonly stage: FrameSum | undefined
  readonly motion: {
    readonly verdict: 'pass' | 'fail' | 'not decided'
    /**
     * The largest 95th percentile of the motion of the two pages, and its step. Undefined with no sample.
     */
    readonly worst: { readonly pixels: number; readonly stepMs: number } | undefined
    /**
     * The step with no motion sample. Undefined when each case has a sample.
     */
    readonly reason: string | undefined
  }
}

const timeLimit = (cases: readonly CaseResult[], limitMs: number): TimeLimit => {
  let worst: TimeLimit['worst']
  for (const { kept, numbers } of cases) {
    if (numbers !== undefined && (worst === undefined || numbers.p95 >= worst.p95)) {
      worst = { p95: numbers.p95, stepMs: kept.stepMs }
    }
  }
  if (worst !== undefined && worst.p95 >= limitMs) {
    return { verdict: 'fail', worst }
  }
  const notValid = cases.some((one) => one.notValid > 0 || one.numbers === undefined)
  return { verdict: notValid ? 'not valid' : 'pass', worst }
}

const sumOf = ({ kept, numbers, frameNumbers }: CaseResult): FrameSum | undefined =>
  numbers === undefined || frameNumbers === undefined ?
    undefined
  : {
      sum: numbers.p95 + frameNumbers.p95,
      tickCommit: numbers.p95,
      frameCommit: frameNumbers.p95,
      stepMs: kept.stepMs,
    }

const worstSum = (cases: readonly CaseResult[]): FrameSum | undefined =>
  cases.map(sumOf).reduce<FrameSum | undefined>((worst, one) => {
    if (one === undefined) {
      return worst
    }
    return worst === undefined || one.sum >= worst.sum ? one : worst
  }, undefined)

const frameLimit = (cases: readonly CaseResult[]): FrameLimit => {
  const worst = worstSum(cases)
  if (worst !== undefined && worst.sum >= FRAME_LIMIT_MS) {
    return { verdict: 'fail', worst }
  }
  const notValid = cases.some((one) => one.notValid > 0 || sumOf(one) === undefined)
  return { verdict: notValid ? 'not valid' : 'pass', worst }
}

const motionLimit = (pages: readonly (readonly CaseResult[])[]): Limits['motion'] => {
  let worst: Limits['motion']['worst']
  let missing: number | undefined
  STEPS.forEach((stepMs, index) => {
    for (const cases of pages) {
      const motion = cases[index].motionNumbers
      if (motion === undefined) {
        missing ??= stepMs
      } else if (worst === undefined || motion.p95 >= worst.pixels) {
        worst = { pixels: motion.p95, stepMs }
      }
    }
  })
  if (worst !== undefined && worst.pixels > MOTION_LIMIT_PIXELS) {
    return { verdict: 'fail', worst, reason: missing === undefined ? undefined : `no motion at ${String(missing)} ms` }
  }
  if (missing !== undefined) {
    return { verdict: 'not decided', worst, reason: `no motion at ${String(missing)} ms` }
  }
  return { verdict: 'pass', worst, reason: undefined }
}

/**
 * Compares the results with the three limits. A case can have more than one result, one for each run.
 */
export const limits = (results: readonly ResultFile[]): Limits => {
  const cases = (kind: CaseName['kind'], mode: CaseName['mode']) =>
    STEPS.map((stepMs) => caseOf(results, { kind, mode, stepMs }))
  const production = cases('frame', 'production')
  const development = cases('frame', 'development')
  return {
    tick: timeLimit(cases('tick', 'node'), TICK_LIMIT_MS),
    frame: frameLimit(production),
    stage: worstSum(development),
    motion: motionLimit([production, development]),
  }
}

const ms = (value: number): string => value.toFixed(2)

const measured = ({ worst }: TimeLimit): string =>
  worst === undefined ? 'no sample' : `${ms(worst.p95)} ms at ${String(worst.stepMs)} ms`

const parts = ({ tickCommit, frameCommit }: FrameSum): string =>
  `tick commit ${ms(tickCommit)} ms, frame commit ${ms(frameCommit)} ms`

const measuredFrame = ({ worst }: FrameLimit): string =>
  worst === undefined ? 'no sample' : `${ms(worst.sum)} ms at ${String(worst.stepMs)} ms: ${parts(worst)}`

const notDecided = (reason: string): string => `not decided (${reason})`

const motionText = ({ verdict, worst, reason }: Limits['motion']): string => {
  if (verdict === 'not decided') {
    return notDecided(reason ?? 'no motion')
  }
  const measuredMotion =
    worst === undefined ? 'no sample' : `${ms(worst.pixels)} logical pixels at ${String(worst.stepMs)} ms`
  return `${verdict} (${measuredMotion})`
}

/**
 * One line for each limit, for example `limit 1 (tick below 4 ms): fail (12.31 ms at 16 ms)`.
 */
export const limitLines = ({ tick, frame, motion }: Limits): string[] => [
  `limit 1 (tick below ${String(TICK_LIMIT_MS)} ms): ${tick.verdict} (${measured(tick)})`,
  `limit 2 (frame below ${String(FRAME_LIMIT_MS)} ms): ${frame.verdict} (${measuredFrame(frame)})`,
  `limit 3 (motion of ${String(MOTION_LIMIT_PIXELS)} logical pixels or less): ${motionText(motion)}`,
]

const heldLine = (item: string, limit: number, verdict: Verdict, reason: string): string => {
  if (verdict === 'pass') {
    return `${item}: not needed (the limit ${String(limit)} passes).`
  }
  return verdict === 'fail' ? `${item}: needed (the limit ${String(limit)} fails).` : `${item}: ${notDecided(reason)}.`
}

/**
 * One line for each item of the held work.
 */
export const heldWorkLines = ({ tick, frame }: Limits): string[] => [
  heldLine('The batch write of a tick (#676)', 1, tick.verdict, 'limit 1 not valid'),
  heldLine('The milestone for a PixiJS stage (#832, #945)', 2, frame.verdict, LIMIT_2_NOT_VALID),
]

/**
 * A Markdown table with the column widths of Prettier.
 */
const table = (head: readonly string[], rows: readonly (readonly string[])[]): string => {
  const widths = head.map((cell, column) => Math.max(3, cell.length, ...rows.map((row) => row[column].length)))
  const line = (cells: readonly string[]) =>
    `| ${cells.map((cell, column) => cell.padEnd(widths[column])).join(' | ')} |`
  return [line(head), line(widths.map((width) => '-'.repeat(width))), ...rows.map(line)].join('\n')
}

const three = (numbers: Stats | undefined): string[] =>
  numbers === undefined ? ['-', '-', '-'] : [ms(numbers.median), ms(numbers.p95), ms(numbers.max)]

const loadOf = ({ kept }: CaseResult): string => kept.loadAverage.map((load) => load.toFixed(2)).join(', ')

const tickTable = (results: readonly ResultFile[]): string =>
  table(
    [
      'Step',
      'One client: median',
      'p95',
      'Max',
      'No client: median',
      'p95',
      'Max',
      'Link part (p95)',
      'Samples',
      'Load average',
      'Runs',
    ],
    STEPS.map((stepMs) => {
      const one = caseOf(results, { kind: 'tick', mode: 'node', stepMs })
      const alone = numbersOf(one.kept.samples.second)
      const linkPart = one.numbers === undefined || alone === undefined ? '-' : ms(one.numbers.p95 - alone.p95)
      return [
        `${String(stepMs)} ms`,
        ...three(one.numbers),
        ...three(alone),
        linkPart,
        String(one.kept.samples.main.length),
        loadOf(one),
        String(one.runs),
      ]
    }),
  )

const frameTable = (results: readonly ResultFile[]): string =>
  table(
    [
      'Step',
      'Page',
      'Tick commit: median',
      'p95',
      'Max',
      'Frame commit: median',
      'p95',
      'Max',
      'Motion: median',
      'p95',
      'Max',
      'Samples',
      'Not valid',
      'Load average',
      'Runs',
    ],
    CASES.filter((name) => name.kind === 'frame').map((name) => {
      const one = caseOf(results, name)
      return [
        `${String(name.stepMs)} ms`,
        name.mode,
        ...three(one.numbers),
        ...three(one.frameNumbers),
        ...three(one.motionNumbers),
        String(one.kept.samples.main.length),
        String(one.notValid),
        loadOf(one),
        String(one.runs),
      ]
    }),
  )

/**
 * The sub-line of the limit 2 with the values of the development page.
 */
const stageLine = ({ stage }: Limits): string =>
  stage === undefined ?
    '  - The development page (the stage): no sample. It decides no limit.'
  : `  - The development page (the stage): ${ms(stage.sum)} ms at ${String(stage.stepMs)} ms (${parts(stage)}). It decides no limit.`

const values = (results: readonly ResultFile[], read: (result: ResultFile) => string | undefined): string =>
  [...new Set(results.flatMap((result) => read(result) ?? []))].sort().join(', ')

/**
 * The Markdown of the report. It takes each value from the results.
 */
export const reportText = (results: readonly ResultFile[]): string => {
  const verdicts = limits(results)
  const [limit1, limit2, limit3] = limitLines(verdicts).map((line) => `- L${line.slice(1)}`)
  return `# Smooth motion: the tick time and the frame time

This report holds the measurements of \`@thrashplay/wishem-bench\` for the model of the full size, at the steps 50 ms, 33 ms, and 16 ms. The script \`bench:report\` writes this file. Do not edit it by hand.

## The computer and the versions

- Processor: ${values(results, ({ environment }) => environment.cpu)}
- Cores that the bench process can use: ${values(results, ({ environment }) => String(environment.cores))}
- Node.js: ${values(results, ({ environment }) => environment.node)}
- Browser: ${values(results, ({ environment }) => environment.browser)}
- Date: ${values(results, ({ date }) => date)}
- Commit: ${values(results, ({ commit }) => commit)}

The browser runs in a Docker container. The Docker host can be a different computer. The processor, the number of cores, and the load average describe the computer of the bench process. The report does not name the processor or the load of the computer that drew the frames when that is a different computer. The browser has no window and no GPU. A frame time in the browser of a player can be lower. The numbers depend on the computers and their load.

Each row holds the numbers of one run. For a case with more than one run, the row holds the run with the median 95th percentile (for a frame case, the median sum of the 95th percentiles of the tick commit and of the frame commit), and \`Runs\` gives the number of runs. \`Load average\` holds the values for 1, 5, and 15 minutes at the start of that run. Each time is in milliseconds.

## Tick time

The tick time is the time of one \`time/advance\` in a product construct.

${tickTable(results)}

The link part of a tick is the 95th percentile with one link client minus the 95th percentile with no client. It is the difference of two separate constructs, measured one after the other, so it is not a stable number.

## Frame time

The tick commit is the time from the arrival of a tick to the end of the React commit that draws it. The frame commit is the time from the start of a frame callback of the renderer to the end of the React commit that it causes. The motion is the distance in logical pixels that the first mover moves between two frames.

- The arrival of a tick is the dispatch of the \`message\` event. The time that the main thread is busy before the dispatch is not in the sample.
- A sample of a commit ends at the end of the commit. It does not hold the style, the layout, and the paint of the browser after the commit.
- Only a valid tick has a tick commit sample. \`Not valid\` is the sum of all runs of the case.

${frameTable(results)}

## Limits

The limit 1 uses the construct with one link client. The limit 2 is the sum of the 95th percentile of the tick commit and of the frame commit of the production page. The limit 3 is the larger 95th percentile of the motion of the production page and of the development page.

${[limit1, limit2, stageLine(verdicts), limit3].join('\n')}

## Held work

${heldWorkLines(verdicts)
  .map((line) => `- ${line}`)
  .join('\n')}

## Run the bench again

The frame cases need Docker. Run these commands from the root of the repository:

\`\`\`sh
pnpm exec turbo run build --filter @thrashplay/wishem-bench
pnpm --filter @thrashplay/wishem-bench bench
pnpm --filter @thrashplay/wishem-bench bench:report --in .results --out ../docs/milestones/smooth-motion-measurement.md
\`\`\`

When a 95th percentile is from 75 % to 125 % of its limit, run that case two more times, with \`--out .results/run-2\` and \`--out .results/run-3\`. The rule of 75 % to 125 % also applies to the motion. Delete the folder \`.results\` before a new measurement.
`
}

const readResult = async (folder: string, name: CaseName): Promise<ResultFile | undefined> => {
  try {
    return JSON.parse(await readFile(path.join(folder, resultFileName(name)), 'utf8')) as ResultFile
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined
    }
    throw error
  }
}

const readFolder = (folder: string): Promise<(ResultFile | undefined)[]> =>
  Promise.all(CASES.map((name) => readResult(folder, name)))

export interface ReportOutcome {
  /**
   * The three limit lines, or one line for each missing case.
   */
  readonly lines: readonly string[]
  /**
   * 1 for a missing case, and for a limit that is not decided.
   */
  readonly exitCode: 0 | 1
  readonly written: boolean
}

/**
 * Reads the 9 result files of `inDir` and the repeat runs of its folders `run-<n>`, and writes the report.
 */
export const writeReport = async ({ inDir, outFile }: { inDir: string; outFile: string }): Promise<ReportOutcome> => {
  const first = await readFolder(inDir)
  const missing = CASES.filter((_name, index) => first[index] === undefined)
  if (missing.length > 0) {
    const lines = missing.map(({ kind, mode, stepMs }) => `no result for the case ${kind} ${mode} ${String(stepMs)}`)
    return { lines, exitCode: 1, written: false }
  }
  const folders = (await readdir(inDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && /^run-\d+$/.test(entry.name))
    .map((entry) => path.join(inDir, entry.name))
  const repeats = await Promise.all(folders.map(readFolder))
  const results = [first, ...repeats].flat().filter((result) => result !== undefined)
  const verdicts = limits(results)
  await mkdir(path.dirname(outFile), { recursive: true })
  await writeFile(outFile, reportText(results))
  return {
    lines: limitLines(verdicts),
    exitCode: verdicts.motion.reason !== undefined || verdicts.frame.verdict === 'not valid' ? 1 : 0,
    written: true,
  }
}
