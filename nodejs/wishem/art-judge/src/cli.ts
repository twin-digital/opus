import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { scoreAbsolute } from './absolute.js'
import { compareResults } from './compare.js'
import type { Comparable, HealthNoise } from './compare.js'
import { ClaudeMissingError } from './errors.js'
import { PairwiseFailedError, runHealth } from './health.js'
import { InputError, readBrief, readManifest, readSet } from './inputs.js'
import { generateLadder, writeLadder } from './ladder.js'
import { measure } from './measure.js'
import { rateAgainstLadder } from './pairwise.js'
import { loadPack } from './pack.js'
import { PinError, readPin } from './pin.js'
import type { ResultPin } from './pin.js'
import { buildResult, hashFile, writeOutput } from './result.js'
import type { JudgeResult } from './result.js'
import { createClaudeRunner, stopModelRuns } from './runner.js'
import { renderSheet } from './sheet.js'

const USAGE = `usage:
  wishem-art-judge measure --set <dir> --manifest <file> --brief <file> --out <dir> [--pin <dir>]
  wishem-art-judge judge   --set <dir> --manifest <file> --brief <file> --out <dir> [--samples n] [--no-pairwise] [--seed n] [--pin <dir>]
  wishem-art-judge anchors --manifest <file> --brief <file> --out <dir>
  wishem-art-judge health  --out <dir> [--repeats n] [--samples n] [--levels 0,2,4]
  wishem-art-judge compare <old result.json> <new result.json> --health <health.json>`

class UsageError extends Error {}
class ModelError extends Error {}

const NO_ANSWER = 'no valid answer from the model'

const parse = (argv: string[]) => {
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        set: { type: 'string' },
        manifest: { type: 'string' },
        brief: { type: 'string' },
        out: { type: 'string' },
        samples: { type: 'string' },
        seed: { type: 'string' },
        pin: { type: 'string' },
        'no-pairwise': { type: 'boolean' },
        repeats: { type: 'string' },
        levels: { type: 'string' },
        health: { type: 'string' },
      },
    })
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error))
  }
}

const plural = (count: number) => `${count} slot${count === 1 ? '' : 's'}`

const summary = (result: JudgeResult) => {
  const failed = Object.entries(result.floors.failed)
  const floors =
    result.floors.pass ?
      'floors pass'
    : `floors fail (${failed.map(([floor, names]) => `${floor}: ${plural(names.length)}`).join(', ')})`
  const score = result.totals.s === null ? '' : ` · S ${result.totals.s.toFixed(2)}`
  const rating = result.totals.rating === null ? '' : ` · rating ${Math.round(result.totals.rating)}`
  return `${floors} · H ${result.totals.h.toFixed(2)}${score}${rating} · judge ${result.judgeVersion}`
}

type Values = Record<string, string | boolean | undefined>

const wholeNumber = (name: string, text: string | boolean | undefined, fallback: number): number => {
  if (text === undefined) {
    return fallback
  }
  const value = Number(text)
  if (typeof text !== 'string' || !Number.isInteger(value) || value < 1) {
    throw new UsageError(`--${name} needs a whole number above 0`)
  }
  return value
}

const runSet = async (verb: string, values: Values, withModel: boolean) => {
  const { set, manifest, brief, out } = values
  if (typeof set !== 'string' || typeof manifest !== 'string' || typeof brief !== 'string' || typeof out !== 'string') {
    throw new UsageError(`${verb} needs --set, --manifest, --brief, and --out`)
  }
  const samples = wholeNumber('samples', values.samples, 0)
  const seed = wholeNumber('seed', values.seed, 1)
  let pin: ResultPin | null = null
  if (typeof values.pin === 'string') {
    try {
      pin = await readPin(values.pin)
    } catch (error) {
      if (!(error instanceof PinError)) {
        throw error
      }
      process.stderr.write(
        `${error.faults.join('\n')}\nwishem-art-judge: the pin ${values.pin} does not agree, so no result is written\n`,
      )
      process.exitCode = 1
      return
    }
  }
  const slots = await readManifest(manifest)
  const briefValue = await readBrief(brief, slots)
  const { images, missing, ignored } = await readSet(set, slots)
  const { pack, rubric, judgeVersion } = await loadPack()
  const h = measure({ images, missing, slots, brief: briefValue, pack })
  const present = slots.filter((slot) => !missing.includes(slot.name)).map((slot) => `${slot.name}.png`)
  const sha256: Record<string, string> = {}
  for (const file of present) {
    sha256[file] = await hashFile(join(set, file))
  }
  sha256[basename(manifest)] = await hashFile(manifest)
  sha256[basename(brief)] = await hashFile(brief)
  const sheet = renderSheet({ images, slots, brief: briefValue })
  const runner = createClaudeRunner()
  const used = samples > 0 ? { ...pack, samples } : pack
  const s =
    withModel ?
      await scoreAbsolute({ runner, pack: used, rubric, brief: briefValue, slots, images, sheet, seed })
    : null
  const pairwise =
    withModel && values['no-pairwise'] !== true ?
      await rateAgainstLadder({
        runner,
        pack: used,
        brief: briefValue,
        sheet,
        ladder: generateLadder(briefValue, slots),
        slots,
      })
    : null
  const result = buildResult({
    judgeVersion,
    input: { set: present, manifest: basename(manifest), brief: basename(brief), sha256 },
    ignored,
    h,
    pin,
    s,
    pairwise,
  })
  const pairwiseFailed = withModel && values['no-pairwise'] !== true && result.totals.rating === null
  const unanswered = pairwiseFailed || (withModel && values['no-pairwise'] === true && result.totals.s === null)
  if (unanswered && result.s !== null) {
    result.s.errors.push(NO_ANSWER)
  }
  await writeOutput(out, result, sheet)
  if (unanswered) {
    throw new ModelError(`${NO_ANSWER}. See s.errors in ${join(out, 'result.json')}.`)
  }
  const pinLine = pin === null ? '' : `pin ${pin.trial} ${pin.commit} ${pin.sha256}\n`
  process.stdout.write(
    `${summary(result)}\n${pinLine}wrote ${join(out, 'result.json')} and ${join(out, 'sheet.png')}\n`,
  )
}

const runAnchors = async (values: Values) => {
  const { manifest, brief, out } = values
  if (typeof manifest !== 'string' || typeof brief !== 'string' || typeof out !== 'string') {
    throw new UsageError('anchors needs --manifest, --brief, and --out')
  }
  const slots = await readManifest(manifest)
  const briefValue = await readBrief(brief, slots)
  await writeLadder(out, generateLadder(briefValue, slots))
  process.stdout.write(`wrote level-0 to level-4 with ${slots.length} files each in ${out}\n`)
}

const FIXTURES = new URL('../fixtures/', import.meta.url)

const parseLevels = (text: string | boolean | undefined): number[] => {
  if (text === undefined) {
    return [0, 1, 2, 3, 4]
  }
  const levels = typeof text === 'string' ? text.split(',').map((part) => Number(part)) : []
  if (levels.length === 0 || levels.some((level) => !Number.isInteger(level) || level < 0 || level > 4)) {
    throw new UsageError('--levels needs levels from 0 to 4 as a list, for example 0,2,4')
  }
  return [...new Set(levels)].sort((a, b) => a - b)
}

const runHealthVerb = async (values: Values) => {
  const { out } = values
  if (typeof out !== 'string') {
    throw new UsageError('health needs --out')
  }
  const repeats = wholeNumber('repeats', values.repeats, 3)
  const samples = wholeNumber('samples', values.samples, 0)
  const levels = parseLevels(values.levels)
  const slots = await readManifest(fileURLToPath(new URL('asset-slots.json', FIXTURES)))
  const brief = await readBrief(fileURLToPath(new URL('brief.json', FIXTURES)), slots)
  const { pack, rubric, judgeVersion } = await loadPack()
  const health = await runHealth({
    runner: createClaudeRunner(),
    pack: samples > 0 ? { ...pack, samples } : pack,
    rubric,
    brief,
    slots,
    ladder: generateLadder(brief, slots),
    levels,
    repeats,
    judgeVersion,
  }).catch((error: unknown) => {
    if (error instanceof PairwiseFailedError) {
      throw new ModelError(`${NO_ANSWER} in the pairwise part (${error.message}). No health.json is written.`)
    }
    throw error
  })
  await mkdir(out, { recursive: true })
  const file = join(out, 'health.json')
  await writeFile(file, `${JSON.stringify(health, null, 2)}\n`)
  process.stdout.write(
    `rank stability ${health.rankStability.toFixed(2)} · H spread ${health.hSpread} · noise S ${health.minDiff.toFixed(2)}, rating ${health.ratingMinDiff.toFixed(2)} · judge ${judgeVersion}\nwrote ${file}\n`,
  )
}

const readJson = async <T>(file: string): Promise<T> => {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T
  } catch (error) {
    throw new InputError(`${file}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

const runCompare = async (files: string[], values: Values) => {
  const { health } = values
  const [before, after] = files
  if (files.length !== 2 || typeof health !== 'string') {
    throw new UsageError('compare needs two result files and --health <file>')
  }
  const lines = compareResults(
    await readJson<Comparable>(before),
    await readJson<Comparable>(after),
    await readJson<HealthNoise>(health),
  )
  process.stdout.write(`${lines.join('\n')}\n`)
}

const main = async (argv: string[]) => {
  const { values, positionals } = parse(argv)
  if (positionals.length === 1 && positionals[0] === 'measure') {
    await runSet('measure', values, false)
    return
  }
  if (positionals.length === 1 && positionals[0] === 'judge') {
    await runSet('judge', values, true)
    return
  }
  if (positionals.length === 1 && positionals[0] === 'anchors') {
    await runAnchors(values)
    return
  }
  if (positionals.length === 1 && positionals[0] === 'health') {
    await runHealthVerb(values)
    return
  }
  if (positionals[0] === 'compare') {
    await runCompare(positionals.slice(1), values)
    return
  }
  throw new UsageError(positionals.length === 0 ? 'no command' : `unknown command ${positionals.join(' ')}`)
}

// Ctrl+C and SIGTERM stop the model processes and remove their folders.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void stopModelRuns().finally(() => process.exit(signal === 'SIGINT' ? 130 : 143))
  })
}

try {
  await main(process.argv.slice(2))
} catch (error) {
  if (error instanceof UsageError) {
    process.stderr.write(`wishem-art-judge: ${error.message}\n${USAGE}\n`)
    process.exitCode = 2
  } else if (error instanceof InputError || error instanceof ClaudeMissingError || error instanceof ModelError) {
    process.stderr.write(`${error.message}\n`)
    process.exitCode = 1
  } else {
    throw error
  }
}
