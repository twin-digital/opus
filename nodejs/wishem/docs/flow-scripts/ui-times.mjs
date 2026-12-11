// Usage: node ui-times.mjs [--since <ISO time>] [--receipt <key prefix>] [--top <n>] [--receipts <dir>]
// Reads the `ui` parts of the receipts of check-change.mjs and their logs. Prints the blocks `parts`, `specs`, and `tests`.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { STATE_DIR } from './state-dir.mjs'

const USAGE = 'usage: node ui-times.mjs [--since <ISO time>] [--receipt <key prefix>] [--top <n>] [--receipts <dir>]'
const usage = () => {
  console.error(USAGE)
  process.exit(2)
}

const options = { since: 0, receipt: '', top: 15, receipts: join(STATE_DIR, 'receipts') }
const args = process.argv.slice(2)
for (let at = 0; at < args.length; at += 2) {
  const name = args[at]
  const value = args[at + 1]
  if (!['--since', '--receipt', '--top', '--receipts'].includes(name)) usage()
  if (value === undefined || value.startsWith('--')) usage()
  if (name === '--since') options.since = Date.parse(value)
  if (name === '--receipt') options.receipt = value
  if (name === '--top') options.top = /^\d+$/.test(value) ? Number(value) : Number.NaN
  if (name === '--receipts') options.receipts = value
}
if (Number.isNaN(options.since) || Number.isNaN(options.top)) usage()

const median = (numbers) => {
  const sorted = [...numbers].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`
const ANSI = /\u001b\[[0-9;]*m/g
const PLAYWRIGHT = /^\s*[✓✘]\s+\d+ \[[^\]]*\] › (.+?):\d+:\d+ › (.+) \(([\d.]+)(ms|s|m)\)$/u
const NODE = /^(\s*)[✔✖] (.+) \(([\d.]+)ms\)$/u
const UNIT = { ms: 1, s: 1000, m: 60000 }

/** Reads the tests of one log: Playwright tests, and the top-level node tests. */
const readTests = (text) => {
  const tests = []
  const nodeLines = []
  for (const raw of text.split('\n')) {
    const line = raw.replace(ANSI, '').replace(/^\S+:test:ui: /, '')
    if (/^\s*✖ failing tests:/u.test(line)) break
    const playwright = PLAYWRIGHT.exec(line)
    if (playwright) {
      tests.push({ spec: playwright[1], title: playwright[2], ms: Number(playwright[3]) * UNIT[playwright[4]] })
      continue
    }
    const node = NODE.exec(line)
    if (node) nodeLines.push({ indent: node[1].length, title: node[2], ms: Number(node[3]) })
  }
  const top = Math.min(...nodeLines.map((line) => line.indent))
  for (const line of nodeLines) if (line.indent === top) tests.push({ spec: 'node', title: line.title, ms: line.ms })
  return tests
}

/** The key of a part: the shard number is removed, and a shard of the style-guide project has its own key. */
const partKey = (part) => {
  if (!/^ui:g\d+of\d+$/.test(part.id)) return part.id
  const command = Array.isArray(part.command) ? part.command.join(' ') : String(part.command ?? '')
  return command.includes('--project=style-guide') ? 'ui:style-guide' : 'ui:other'
}

const files =
  existsSync(options.receipts) ?
    readdirSync(options.receipts).filter((name) => name.endsWith('.json') && name.startsWith(options.receipt))
  : []
const sums = (map, key, ms) => map.set(key, (map.get(key) ?? 0) + ms)
const push = (map, key, value) => map.set(key, [...(map.get(key) ?? []), value])

const partRows = new Map()
const specRows = new Map()
const testRows = new Map()
let receiptCount = 0
let partCount = 0
let logCount = 0

for (const file of files) {
  let receipt
  try {
    receipt = JSON.parse(readFileSync(join(options.receipts, file), 'utf8'))
  } catch {
    continue
  }
  const parts = (receipt.parts ?? []).filter((part) => part.kind === 'ui' && Date.parse(part.start) >= options.since)
  if (parts.length === 0) continue
  receiptCount += 1
  for (const part of parts) {
    partCount += 1
    if (typeof part.log !== 'string' || !existsSync(part.log)) continue
    logCount += 1
    const tests = readTests(readFileSync(part.log, 'utf8'))
    const testMs = tests.reduce((sum, test) => sum + test.ms, 0)
    push(partRows, `${part.package} ${partKey(part)}`, { duration: part.durationMs, tests: testMs })
    const bySpec = new Map()
    const byTest = new Map()
    for (const test of tests) {
      sums(bySpec, `${part.package} ${test.spec}`, test.ms)
      sums(byTest, `${part.package} ${test.spec} :: ${test.title}`, test.ms)
    }
    for (const [key, ms] of bySpec) push(specRows, key, ms)
    for (const [key, ms] of byTest) push(testRows, key, ms)
  }
}

/** Prints the rows of a block, the largest median first, with the names in one column. */
const printBlock = (name, rows) => {
  console.log(name)
  const shown = [...rows].sort((a, b) => b.median - a.median || a.name.localeCompare(b.name)).slice(0, options.top)
  const width = Math.max(0, ...shown.map((row) => row.name.length))
  for (const row of shown) console.log(`  ${row.name.padEnd(width)}  ${row.text}`)
}

if (partCount > 0) {
  printBlock(
    'parts',
    [...partRows].map(([name, runs]) => {
      const duration = median(runs.map((run) => run.duration))
      const tests = median(runs.map((run) => run.tests))
      const overhead = median(runs.map((run) => run.duration - run.tests))
      return {
        name,
        median: duration,
        text: `runs ${runs.length}  median ${seconds(duration)}  tests ${seconds(tests)}  overhead ${seconds(overhead)}`,
      }
    }),
  )
  const timeRows = (map) =>
    [...map].map(([name, list]) => ({ name, median: median(list), text: seconds(median(list)) }))
  printBlock('specs', timeRows(specRows))
  printBlock('tests', timeRows(testRows))
}
console.log(`ui-times: ${receiptCount} receipts, ${partCount} parts, ${logCount} logs`)
