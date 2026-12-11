import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { scoreAbsolute } from './absolute.js'
import { ClaudeMissingError } from './errors.js'
import { InputError, readBrief, readManifest, readSet } from './inputs.js'
import { generateLadder, writeLadder } from './ladder.js'
import { measure } from './measure.js'
import { rateAgainstLadder } from './pairwise.js'
import { loadPack } from './pack.js'
import { buildResult, hashFile, writeOutput } from './result.js'
import type { JudgeResult } from './result.js'
import { createClaudeRunner } from './runner.js'
import { renderSheet } from './sheet.js'

const USAGE = `usage:
  wishem-art-judge measure --set <dir> --manifest <file> --brief <file> --out <dir>
  wishem-art-judge judge   --set <dir> --manifest <file> --brief <file> --out <dir> [--samples n] [--no-pairwise] [--seed n]
  wishem-art-judge anchors --manifest <file> --brief <file> --out <dir>`

class UsageError extends Error {}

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
        'no-pairwise': { type: 'boolean' },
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
    s,
    pairwise,
  })
  await writeOutput(out, result, sheet)
  process.stdout.write(`${summary(result)}\nwrote ${join(out, 'result.json')} and ${join(out, 'sheet.png')}\n`)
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
  throw new UsageError(positionals.length === 0 ? 'no command' : `unknown command ${positionals.join(' ')}`)
}

try {
  await main(process.argv.slice(2))
} catch (error) {
  if (error instanceof UsageError) {
    process.stderr.write(`wishem-art-judge: ${error.message}\n${USAGE}\n`)
    process.exitCode = 2
  } else if (error instanceof InputError || error instanceof ClaudeMissingError) {
    process.stderr.write(`${error.message}\n`)
    process.exitCode = 1
  } else {
    throw error
  }
}
