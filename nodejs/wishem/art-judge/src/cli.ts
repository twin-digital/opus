import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { InputError, readBrief, readManifest, readSet } from './inputs.js'
import { measure } from './measure.js'
import { loadPack } from './pack.js'
import { buildResult, hashFile, writeOutput } from './result.js'
import type { JudgeResult } from './result.js'
import { renderSheet } from './sheet.js'

const USAGE = `usage:
  wishem-art-judge measure --set <dir> --manifest <file> --brief <file> --out <dir>`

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
  return `${floors} · H ${result.totals.h.toFixed(2)} · judge ${result.judgeVersion}`
}

const runMeasure = async (values: Record<string, string | undefined>) => {
  const { set, manifest, brief, out } = values
  if (set === undefined || manifest === undefined || brief === undefined || out === undefined) {
    throw new UsageError('measure needs --set, --manifest, --brief, and --out')
  }
  const slots = await readManifest(manifest)
  const briefValue = await readBrief(brief, slots)
  const { images, missing, ignored } = await readSet(set, slots)
  const { pack, judgeVersion } = await loadPack()
  const h = measure({ images, missing, slots, brief: briefValue, pack })
  const present = slots.filter((slot) => !missing.includes(slot.name)).map((slot) => `${slot.name}.png`)
  const sha256: Record<string, string> = {}
  for (const file of present) {
    sha256[file] = await hashFile(join(set, file))
  }
  sha256[basename(manifest)] = await hashFile(manifest)
  sha256[basename(brief)] = await hashFile(brief)
  const result = buildResult({
    judgeVersion,
    input: { set: present, manifest: basename(manifest), brief: basename(brief), sha256 },
    ignored,
    h,
  })
  await writeOutput(out, result, renderSheet({ images, slots, brief: briefValue }))
  process.stdout.write(`${summary(result)}\nwrote ${join(out, 'result.json')} and ${join(out, 'sheet.png')}\n`)
}

const main = async (argv: string[]) => {
  const { values, positionals } = parse(argv)
  if (positionals.length === 1 && positionals[0] === 'measure') {
    await runMeasure(values)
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
  } else if (error instanceof InputError) {
    process.stderr.write(`${error.message}\n`)
    process.exitCode = 1
  } else {
    throw error
  }
}
