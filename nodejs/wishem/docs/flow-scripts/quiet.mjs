// Usage: node quiet.mjs <command> [<argument>...]
// Runs a command in a heavy slot (heavy.mjs), saves the full output to .superpowers/quiet/<time>.log,
// and prints the exit code, the duration, the summary lines, at most 30 failure lines, and the log path.
// Run from the root of a worktree. The exit code is the one of the command (75 and 124 as heavy.mjs gives them).
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { failureLines, stripAnsi } from './failure-lines.mjs'

const command = process.argv.slice(2)
if (command.length === 0) {
  console.error('usage: node quiet.mjs <command> [<argument>...]')
  process.exit(2)
}

const heavy = join(dirname(fileURLToPath(import.meta.url)), 'heavy.mjs')
const start = Date.now()
const run = spawnSync(process.execPath, [heavy, ...command], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
if (run.error) throw run.error
const seconds = ((Date.now() - start) / 1000).toFixed(1)
const exit = run.status ?? 1
const output = `${run.stdout}${run.stderr}`

mkdirSync('.superpowers/quiet', { recursive: true })
const log = `.superpowers/quiet/${new Date().toISOString().replaceAll(':', '-')}.log`
writeFileSync(log, output)

const SUMMARY = /^(Tasks:|Tests\b|Test Files\b|# pass\b|# fail\b)/
const summary = stripAnsi(output)
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => SUMMARY.test(line))

console.log(`exit ${exit}`)
console.log(`duration ${seconds}s`)
for (const line of summary) console.log(line)
for (const line of failureLines(output, 30)) console.log(line)
console.log(log)
process.exit(exit)
