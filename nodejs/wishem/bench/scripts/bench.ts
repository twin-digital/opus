// Runs the selected cases of the bench, with the frame cases under `browser-server.ts`. A wrong option: exit code 2.
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import type { FrameMode } from '../src/frame-case.ts'
import { resultFileName, type ResultFile } from '../src/results.ts'
import { stats } from '../src/stats.ts'
import { runTickCase } from '../src/tick-case.ts'

const STEPS = [50, 33, 16]
const KINDS = ['tick', 'frame']
const MODES: readonly FrameMode[] = ['production', 'development']
const RESULTS_FOLDER = fileURLToPath(new URL('../.results', import.meta.url))
const REPOSITORY = fileURLToPath(new URL('../../../..', import.meta.url))

const wholeNumber = (text: string | undefined, least: number, what: string): number | undefined => {
  if (text === undefined) {
    return undefined
  }
  if (!/^\d+$/.test(text) || Number(text) < least) {
    throw new Error(`the number of ${what} ${text} is not a whole number of ${String(least)} or more`)
  }
  return Number(text)
}

const readOptions = () => {
  const { values } = parseArgs({
    options: {
      kind: { type: 'string' },
      step: { type: 'string' },
      mode: { type: 'string' },
      out: { type: 'string' },
      ticks: { type: 'string' },
      discard: { type: 'string' },
    },
  })
  if (values.kind !== undefined && !KINDS.includes(values.kind)) {
    throw new Error(`the kind ${values.kind} is not tick or frame`)
  }
  const steps = values.step === undefined ? STEPS : STEPS.filter((step) => String(step) === values.step)
  if (steps.length === 0) {
    throw new Error(`the step ${String(values.step)} is not 50, 33, or 16`)
  }
  const modes = values.mode === undefined ? MODES : MODES.filter((mode) => mode === values.mode)
  if (modes.length === 0) {
    throw new Error(`the mode ${String(values.mode)} is not production or development`)
  }
  if (values.kind === 'tick' && values.mode !== undefined) {
    throw new Error('a tick case has no mode')
  }
  return {
    // A mode selects frame cases only.
    tick: values.kind !== 'frame' && values.mode === undefined,
    frame: values.kind !== 'tick',
    steps,
    modes,
    out: path.resolve(values.out ?? RESULTS_FOLDER),
    ticks: wholeNumber(values.ticks, 1, 'ticks'),
    discard: wholeNumber(values.discard, 0, 'discarded ticks'),
  }
}

type Options = ReturnType<typeof readOptions>

const numbers = (samples: readonly number[], unit = 'ms'): string => {
  if (samples.length === 0) {
    return 'no sample'
  }
  const { median, p95, max } = stats(samples)
  return `median ${median.toFixed(2)} ${unit}, p95 ${p95.toFixed(2)} ${unit}, max ${max.toFixed(2)} ${unit}`
}

const line = (kind: string, stepMs: number, label: string, samples: readonly number[]): string =>
  `bench: ${kind}, ${String(stepMs)} ms, ${label}: ${numbers(samples)} (${String(samples.length)} ticks)`

const frameLine = (stepMs: number, { mode, samples, motion }: ResultFile): string =>
  [
    `bench: frame, ${String(stepMs)} ms, ${mode}`,
    `tick commit: ${numbers(samples.main)} (${String(samples.main.length)} ticks)`,
    `frame commit: ${numbers(samples.second)} (${String(samples.second.length)} frames)`,
    `motion: ${numbers(motion, 'px')} (${String(motion.length)} frames)`,
  ].join(', ')

/**
 * The path from the root of the repository, or the full path of a file outside it.
 */
const shown = (file: string): string => {
  const relative = path.relative(REPOSITORY, file)
  return relative.startsWith('..') ? file : relative
}

const write = async (out: string, result: ResultFile) => {
  await mkdir(out, { recursive: true })
  const file = path.join(out, resultFileName(result))
  await writeFile(file, `${JSON.stringify(result, null, 2)}\n`)
  console.log(`bench: wrote ${shown(file)}`)
}

const runTickCases = async ({ steps, out, ticks, discard }: Options) => {
  for (const stepMs of steps) {
    const { result } = await runTickCase({ stepMs, ticks, discard })
    console.log(line('tick', stepMs, 'one link client', result.samples.main))
    console.log(line('tick', stepMs, 'no client', result.samples.second))
    await write(out, result)
  }
}

const runFrameCases = async ({ steps, modes, out, ticks, discard }: Options, endpoint: string) => {
  // Vite and Playwright load only for a frame case.
  const { runFrameCase } = await import('../src/frame-case.ts')
  for (const stepMs of steps) {
    for (const mode of modes) {
      const { result, lost, drawnBeforeProbe } = await runFrameCase({ stepMs, mode, endpoint, ticks, discard })
      const causes = `lost: ${String(lost)}, drawn before the probe: ${String(drawnBeforeProbe)}`
      console.log(`${frameLine(stepMs, result)}, not valid: ${String(result.notValid)} (${causes})`)
      await write(out, result)
    }
  }
}

/**
 * Runs the frame cases of this script with the browser server, and gives the exit code.
 */
const runWithBrowser = ({ steps, modes, out, ticks, discard }: Options): Promise<number> => {
  const script = (name: string) => fileURLToPath(new URL(name, import.meta.url))
  const args = [
    script('browser-server.ts'),
    process.execPath,
    script('bench.ts'),
    '--kind=frame',
    `--out=${out}`,
    ...(steps.length === 1 ? [`--step=${String(steps[0])}`] : []),
    ...(modes.length === 1 ? [`--mode=${modes[0]}`] : []),
    ...(ticks === undefined ? [] : [`--ticks=${String(ticks)}`]),
    ...(discard === undefined ? [] : [`--discard=${String(discard)}`]),
  ]
  const child = spawn(process.execPath, args, { stdio: 'inherit' })
  // The child gets the signal and removes the container. This process waits for it.
  for (const signal of ['SIGHUP', 'SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => child.kill(signal))
  }
  return new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', (code) => {
      resolve(code ?? 1)
    })
  })
}

let options: Options
try {
  options = readOptions()
} catch (error) {
  console.error(`bench: ${(error as Error).message}`)
  process.exit(2)
}

if (options.tick) {
  await runTickCases(options)
}
if (options.frame) {
  const endpoint = process.env.WISHEM_BROWSER_WS_ENDPOINT
  if (endpoint === undefined) {
    process.exitCode = await runWithBrowser(options)
  } else {
    await runFrameCases(options, endpoint)
  }
}
