// Test code only: starts the workbench with `claudeCommand` set to the fake Claude command.
// Usage: WISHEM_FAKE_CLAUDE=<script.json> node tests/start-fake.ts <the options of scripts/start.ts>
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { OPTION_SPEC, optionsFromValues, runWorkbench } from '../scripts/start.ts'

/**
 * The fake Claude command of the agent package.
 */
export const FAKE_CLAUDE = join(import.meta.dirname, '..', '..', 'agent', 'tests', 'fake-claude.mjs')

/**
 * The value of `claudeCommand` that starts the fake.
 */
export const FAKE_COMMAND: readonly string[] = [process.execPath, FAKE_CLAUDE]

/**
 * Writes a copy of the script of the fake to `folder`, with the `record` file that the fake needs. Gives the path of
 * the copy and the path of the record.
 */
export const copyFakeScript = (script: string, folder: string): { script: string; record: string } => {
  const copy = join(folder, 'fake.json')
  const record = join(folder, 'record.json')
  writeFileSync(copy, JSON.stringify({ ...(JSON.parse(readFileSync(script, 'utf8')) as object), record }))
  return { script: copy, record }
}

const main = async () => {
  const script = process.env.WISHEM_FAKE_CLAUDE
  if (script === undefined || script === '') {
    console.error('wishem: WISHEM_FAKE_CLAUDE must name the script of the fake')
    process.exit(1)
  }
  const folder = mkdtempSync(join(tmpdir(), 'wishem-fake-'))
  process.on('exit', () => {
    rmSync(folder, { recursive: true, force: true })
  })
  const copy = copyFakeScript(script, folder)
  process.env.WISHEM_FAKE_CLAUDE = copy.script
  console.log(`wishem: fake: record at ${copy.record}`)
  await runWorkbench({ ...optionsFromValues(parseArgs({ options: OPTION_SPEC }).values), claudeCommand: FAKE_COMMAND })
}

if (import.meta.filename === process.argv[1]) {
  void main()
}
