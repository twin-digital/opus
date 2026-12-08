import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { resultFileName, type ResultFile } from './results.ts'
import { stats, type Stats } from './stats.ts'

type CaseName = Pick<ResultFile, 'kind' | 'mode' | 'stepMs'>

const STEPS = [50, 33, 16] as const
const MOTION_STEP = 16
const TICK_LIMIT_MS = 4
const FRAME_LIMIT_MS = 8
const MOTION_LIMIT_PIXELS = 2
const PIXELS_EACH_SECOND = 70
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
   * The run with the median 95th percentile.
   */
  readonly kept: ResultFile
  readonly runs: number
  /**
   * The sum of each run.
   */
  readonly notValid: number
  /**
   * Of the kept run. Undefined with no sample.
   */
  readonly numbers: Stats | undefined
}

const numbersOf = (samples: readonly number[]): Stats | undefined => (samples.length === 0 ? undefined : stats(samples))

const caseOf = (results: readonly ResultFile[], name: CaseName): CaseResult => {
  const file = resultFileName(name)
  const runs = results.filter((result) => resultFileName(result) === file)
  if (runs.length === 0) {
    throw new Error(`There is no result for the case ${file}.`)
  }
  const p95 = (result: ResultFile) => numbersOf(result.samples.main)?.p95 ?? Number.MAX_VALUE
  const kept = [...runs].sort((a, b) => p95(a) - p95(b))[Math.floor(runs.length / 2)]
  return {
    kept,
    runs: runs.length,
    notValid: runs.reduce((sum, run) => sum + run.notValid, 0),
    numbers: numbersOf(kept.samples.main),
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

export interface Limits {
  readonly tick: TimeLimit
  readonly frame: TimeLimit
  readonly motion: {
    readonly verdict: 'pass' | 'fail' | 'not decided'
    /**
     * The smallest step that passes the limits 1 and 2.
     */
    readonly stepMs: number | undefined
    /**
     * Why the limit is not decided. Undefined for a pass and a fail.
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

/**
 * Compares the results with the three limits. A case can have more than one result, one for each run.
 */
export const limits = (results: readonly ResultFile[]): Limits => {
  const steps = STEPS.map((stepMs) => {
    const tick = timeLimit([caseOf(results, { kind: 'tick', mode: 'node', stepMs })], TICK_LIMIT_MS)
    const frame = timeLimit([caseOf(results, { kind: 'frame', mode: 'production', stepMs })], FRAME_LIMIT_MS)
    const failed = tick.verdict === 'fail' || frame.verdict === 'fail'
    return { stepMs, verdict: failed ? 'fail' : frame.verdict }
  })
  const tick = timeLimit(
    STEPS.map((stepMs) => caseOf(results, { kind: 'tick', mode: 'node', stepMs })),
    TICK_LIMIT_MS,
  )
  const frame = timeLimit(
    STEPS.map((stepMs) => caseOf(results, { kind: 'frame', mode: 'production', stepMs })),
    FRAME_LIMIT_MS,
  )
  const last = steps.find((step) => step.stepMs === MOTION_STEP)?.verdict
  const smallest = steps.findLast((step) => step.verdict === 'pass')?.stepMs
  const reason =
    frame.verdict === 'not valid' ? LIMIT_2_NOT_VALID
    : last === 'not valid' ? `the step of ${String(MOTION_STEP)} ms is not valid`
    : undefined
  const verdict =
    reason !== undefined ? 'not decided'
    : last === 'pass' ? 'pass'
    : 'fail'
  return { tick, frame, motion: { verdict, stepMs: smallest, reason } }
}

const ms = (value: number): string => value.toFixed(2)

const measured = ({ worst }: TimeLimit): string =>
  worst === undefined ? 'no sample' : `${ms(worst.p95)} ms at ${String(worst.stepMs)} ms`

const notDecided = (reason: string): string => `not decided (${reason})`

const motionText = ({ verdict, stepMs, reason = LIMIT_2_NOT_VALID }: Limits['motion']): string => {
  if (verdict === 'not decided') {
    return notDecided(reason)
  }
  if (stepMs === undefined) {
    return 'fail (no step passes the limits 1 and 2)'
  }
  const pixels = ((PIXELS_EACH_SECOND * stepMs) / 1000).toFixed(2)
  const motion = `a sprite at ${String(PIXELS_EACH_SECOND)} logical pixels each second moves ${pixels} logical pixels`
  return verdict === 'pass' ?
      `pass (${motion} in a tick of ${String(stepMs)} ms)`
    : `fail (the smallest step that passes the limits 1 and 2 is ${String(stepMs)} ms: ${motion} in a tick)`
}

/**
 * One line for each limit, for example `limit 1 (tick below 4 ms): fail (12.31 ms at 16 ms)`.
 */
export const limitLines = ({ tick, frame, motion }: Limits): string[] => [
  `limit 1 (tick below ${String(TICK_LIMIT_MS)} ms): ${tick.verdict} (${measured(tick)})`,
  `limit 2 (frame below ${String(FRAME_LIMIT_MS)} ms): ${frame.verdict} (${measured(frame)})`,
  `limit 3 (motion of ${String(MOTION_LIMIT_PIXELS)} logical pixels or less): ${motionText(motion)}`,
]

const heldLine = (
  item: string,
  limit: number,
  verdict: Limits['motion']['verdict'] | Verdict,
  reason = LIMIT_2_NOT_VALID,
): string => {
  if (verdict === 'pass') {
    return `${item}: not needed (the limit ${String(limit)} passes).`
  }
  return verdict === 'fail' ? `${item}: needed (the limit ${String(limit)} fails).` : `${item}: ${notDecided(reason)}.`
}

/**
 * One line for each item of the held work.
 */
export const heldWorkLines = ({ tick, frame, motion }: Limits): string[] => [
  heldLine('The batch write of a tick (#676)', 1, tick.verdict),
  heldLine('The milestone for a PixiJS stage (#832, #945)', 2, frame.verdict),
  heldLine('The React renderer draws between two ticks', 3, motion.verdict, motion.reason),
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
    ['Step', 'Page', 'Median', 'p95', 'Max', 'Samples', 'Not valid', 'Load average', 'Runs'],
    CASES.filter((name) => name.kind === 'frame').map((name) => {
      const one = caseOf(results, name)
      return [
        `${String(name.stepMs)} ms`,
        name.mode,
        ...three(one.numbers),
        String(one.kept.samples.main.length),
        String(one.notValid),
        loadOf(one),
        String(one.runs),
      ]
    }),
  )

const listed = (items: readonly string[]): string =>
  items.length < 3 ? items.join(' and ') : `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`

/**
 * The line for the steps at which only the development page is not below the frame limit.
 */
const stageLine = (results: readonly ResultFile[]): string[] => {
  const steps = STEPS.flatMap((stepMs) => {
    const development = caseOf(results, { kind: 'frame', mode: 'development', stepMs }).numbers
    const production = caseOf(results, { kind: 'frame', mode: 'production', stepMs }).numbers
    return (
        development !== undefined &&
          production !== undefined &&
          development.p95 >= FRAME_LIMIT_MS &&
          production.p95 < FRAME_LIMIT_MS
      ) ?
        [`${String(stepMs)} ms (${ms(development.p95)} ms)`]
      : []
  })
  return steps.length === 0 ?
      []
    : [
        `  - The development page (the stage) is not below ${String(FRAME_LIMIT_MS)} ms at ${listed(steps)}, and the production page is.`,
      ]
}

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

Each row holds the numbers of one run. For a case with more than one run, the row holds the run with the median 95th percentile, and \`Runs\` gives the number of runs. \`Load average\` holds the values for 1, 5, and 15 minutes at the start of that run. Each time is in milliseconds.

## Tick time

The tick time is the time of one \`time/advance\` in a product construct.

${tickTable(results)}

The link part of a tick is the 95th percentile with one link client minus the 95th percentile with no client. It is the difference of two separate constructs, measured one after the other, so it is not a stable number.

## Frame time

The frame time is the time from the arrival of a tick to the end of the React commit that draws it.

- The arrival of a tick is the dispatch of the \`message\` event. The time that the main thread is busy before the dispatch is not in the sample.
- The sample ends at the end of the commit. It does not hold the style, the layout, and the paint of the browser after the commit.
- Only a valid tick has a sample. \`Not valid\` is the sum of all runs of the case.

${frameTable(results)}

## Limits

The limit 1 uses the construct with one link client. The limit 2 uses the production page.

${[limit1, limit2, ...stageLine(results), limit3].join('\n')}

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

When a 95th percentile is from 75 % to 125 % of its limit, run that case two more times, with \`--out .results/run-2\` and \`--out .results/run-3\`. Delete the folder \`.results\` before a new measurement.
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
  return { lines: limitLines(verdicts), exitCode: verdicts.motion.verdict === 'not decided' ? 1 : 0, written: true }
}
