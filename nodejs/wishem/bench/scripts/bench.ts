// Runs the selected cases of the bench and writes one result file for each. Exit code 2 for a wrong option.
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { resultFileName } from '../src/results.ts'
import { stats } from '../src/stats.ts'
import { runTickCase } from '../src/tick-case.ts'

const STEPS = [50, 33, 16]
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
      out: { type: 'string' },
      ticks: { type: 'string' },
      discard: { type: 'string' },
    },
  })
  if (values.kind !== undefined && values.kind !== 'tick') {
    throw new Error(`the kind ${values.kind} is not tick`)
  }
  const steps = values.step === undefined ? STEPS : STEPS.filter((step) => String(step) === values.step)
  if (steps.length === 0) {
    throw new Error(`the step ${String(values.step)} is not 50, 33, or 16`)
  }
  return {
    steps,
    out: path.resolve(values.out ?? RESULTS_FOLDER),
    ticks: wholeNumber(values.ticks, 1, 'ticks'),
    discard: wholeNumber(values.discard, 0, 'discarded ticks'),
  }
}

const line = (stepMs: number, label: string, samples: readonly number[]): string => {
  const { median, p95, max } = stats(samples)
  const numbers = `median ${median.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, max ${max.toFixed(2)} ms`
  return `bench: tick, ${String(stepMs)} ms, ${label}: ${numbers} (${String(samples.length)} ticks)`
}

/**
 * The path from the root of the repository, or the full path of a file outside it.
 */
const shown = (file: string): string => {
  const relative = path.relative(REPOSITORY, file)
  return relative.startsWith('..') ? file : relative
}

let options: ReturnType<typeof readOptions>
try {
  options = readOptions()
} catch (error) {
  console.error(`bench: ${(error as Error).message}`)
  process.exit(2)
}

const { steps, out, ticks, discard } = options
for (const stepMs of steps) {
  const { result } = await runTickCase({ stepMs, ticks, discard })
  console.log(line(stepMs, 'one link client', result.samples.main))
  console.log(line(stepMs, 'no client', result.samples.second))
  await mkdir(out, { recursive: true })
  const file = path.join(out, resultFileName(result))
  await writeFile(file, `${JSON.stringify(result, null, 2)}\n`)
  console.log(`bench: wrote ${shown(file)}`)
}
