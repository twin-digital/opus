// Usage: node sheet.mjs row <match> "<new row text>" | add "<row text>" | drop <match> | no-start <number> "<reason>"...
//        | line <section> <match> "<new line>" | append <section> "<line>"
// `line` and `append` edit the section whose `## ` heading starts with <section>. They fail (exit 1) when no section or more than one section has the name.
// `line` replaces the one line of the section that contains <match> (not the heading). `append` adds a line after the last line of the section.
// `no-start` writes one line for each milestone in the block of no-start lines and removes its earlier no-start lines in that block.
// It writes no line for a milestone in `paused` of control/milestones.json beside the sheet. The block has one line `Paused (control/milestones.json): M<n>, ...` for them.
// Edits the lead sheet (default /workspace/.agent/wishem/lead.md, override with WISHEM_LEAD_SHEET).
// `row` and `drop` need exactly one table row that contains <match> (else exit 1).
// `add` appends a row to the first table, or makes a table under `## Running agents`. It adds no row that the sheet holds, and it prints that fact. Each command sets the `Updated:` stamp (UTC) and prints the changed lines.
// A lock `<sheet>.lock` (5 s wait, a lock older than 30 s is removed) lets one writer at a time read, change, and rename the sheet.
// A sheet above 6000 bytes gives one warning line on stderr. The exit code stays 0.
//
// Usage: node sheet.mjs pause|block|wait|abandon <issue> [--on <issue>] [--by <lead|concierge>] "<reason>" | resume <issue> [--by <lead|concierge>] ["<reason>"]
// Each of these verbs writes one work event (work-events.mjs) and changes no sheet: `paused`, `blocked`, `waiting`, `abandoned`, `resumed`.
// `wait` needs `--on <issue>` (the event field `on` is `#<issue>`). `block` can have it. `--by` is `lead` by default.
// Each verb but `resume` needs a reason. A call that is not valid gives exit 2 and writes no event.
import { closeSync, existsSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { noStartBlock, pausedLine, writeNoStart } from './sheet-lib.mjs'
import { STATE_DIR, requireStateDir } from './state-dir.mjs'
import { appendEvent } from './work-events.mjs'

const EVENT_VERBS = { pause: 'paused', resume: 'resumed', block: 'blocked', wait: 'waiting', abandon: 'abandoned' }
const EVENT_USAGE =
  'usage: node sheet.mjs pause|block|wait|abandon <issue> [--on <issue>] [--by <lead|concierge>] "<reason>" | resume <issue> [--by <lead|concierge>] ["<reason>"]  (wait needs --on)'

// Returns the fields of the event for the arguments after the verb, or `undefined` when they are not valid.
const eventFields = (verb, args) => {
  const [issue, ...rest] = args
  if (!/^[1-9]\d*$/.test(issue ?? '')) return undefined
  const options = {}
  const words = []
  for (let at = 0; at < rest.length; at += 1) {
    if (rest[at] === '--on' || rest[at] === '--by') {
      if (rest[at] in options || at + 1 >= rest.length) return undefined
      options[rest[at]] = rest[(at += 1)]
    } else if (rest[at].startsWith('--')) return undefined
    else words.push(rest[at])
  }
  const on = options['--on']
  const by = options['--by'] ?? 'lead'
  if (!['lead', 'concierge'].includes(by) || words.length > 1) return undefined
  if (on !== undefined && (!/^#?[1-9]\d*$/.test(on) || !['wait', 'block'].includes(verb))) return undefined
  if ((verb === 'wait' && on === undefined) || (verb !== 'resume' && words.length === 0)) return undefined
  return {
    ev: EVENT_VERBS[verb],
    issue: Number(issue),
    ...(on === undefined ? {} : { on: `#${on.replace('#', '')}` }),
    ...(words.length === 0 ? {} : { why: words[0] }),
    by,
  }
}

if (Object.hasOwn(EVENT_VERBS, process.argv[2] ?? '')) {
  const fields = eventFields(process.argv[2], process.argv.slice(3))
  if (fields === undefined) {
    console.error(EVENT_USAGE)
    process.exit(2)
  }
  requireStateDir('sheet')
  try {
    appendEvent(STATE_DIR, fields)
  } catch (error) {
    console.error(
      `sheet: event not written: ${(error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, ' ')}`,
    )
    process.exit(1)
  }
  const { ev, issue, on, why } = fields
  console.log(`${ev} #${issue}${on === undefined ? '' : ` on ${on}`}${why === undefined ? '' : `: ${why}`}`)
  process.exit(0)
}

if (!process.env.WISHEM_LEAD_SHEET) requireStateDir('sheet')
const file = process.env.WISHEM_LEAD_SHEET ?? join(STATE_DIR, 'lead.md')
const WARN_BYTES = 6000
const [command, first, second, third] = process.argv.slice(2)
const USAGE =
  'usage: node sheet.mjs row <match> "<new row text>" | add "<row text>" | drop <match> | no-start <number> "<reason>"... | line <section> <match> "<new line>" | append <section> "<line>"'

// The entries `[milestone, reason]` of `no-start`, or `undefined` when the arguments are not valid.
const noStartEntries = (args) => {
  const entries = []
  for (let at = 0; at < args.length; at += 2) {
    const number = /^M?([1-9]\d*)$/.exec(args[at])?.[1]
    const reason = args[at + 1]?.trim()
    if (!number || !reason || reason.includes('\n') || entries.some(([seen]) => seen === Number(number)))
      return undefined
    entries.push([Number(number), reason])
  }
  return entries.length > 0 ? entries : undefined
}
const allEntries = command === 'no-start' ? noStartEntries(process.argv.slice(3)) : undefined

// The paused milestones of control/milestones.json beside the sheet. A missing or bad file gives none.
const pausedMilestones = () => {
  try {
    const { paused } = JSON.parse(readFileSync(join(dirname(file), 'control', 'milestones.json'), 'utf8'))
    return Object.keys(paused ?? {})
      .map(Number)
      .filter(Number.isInteger)
      .sort((a, b) => a - b)
  } catch {
    return []
  }
}
const paused = allEntries ? pausedMilestones() : []
const entries = allEntries?.filter(([number]) => !paused.includes(number))
class SheetError extends Error {}
const fail = (message) => {
  throw new SheetError(message)
}
const isRow = (line) => line.startsWith('|')
const isSeparator = (line) => /^\|[\s|:-]+\|?$/.test(line)
const asRow = (text) => (text.startsWith('|') ? text : `| ${text} |`)

const SECTION_COMMANDS = ['line', 'append']
const sectionText = command === 'line' ? third : second
const sectionUsageBad =
  !first ||
  !second ||
  (command === 'line' && !third) ||
  [sectionText].some((text) => text.includes('\n') || text.startsWith('#'))
if (
  command === 'no-start' ? !allEntries
  : SECTION_COMMANDS.includes(command) ? sectionUsageBad
  : !['row', 'add', 'drop'].includes(command) || !first || (command === 'row' && !second)
) {
  console.error(USAGE)
  process.exit(2)
}

const stamped = (text) => {
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
  return text.replace(/Updated: [^.\n]*? UTC/, `Updated: ${stamp} UTC`)
}

// Appends the row to the first table. A sheet with no table gets one under the heading of the running agents.
const addRow = (lines, row) => {
  let last = lines.findIndex(isRow)
  if (last !== -1) {
    while (isRow(lines[last + 1] ?? '')) last += 1
    lines.splice(last + 1, 0, row)
    return
  }
  const table = ['| Agent [role model] |', '| --- |', row]
  const heading = lines.findIndex((line) => line.startsWith('## Running agents'))
  if (heading !== -1) {
    lines.splice(heading + 1, 0, '', ...table, ...(lines[heading + 1]?.trim() ? [''] : []))
    return
  }
  while (lines.at(-1) === '') lines.pop()
  lines.push('', '## Running agents', '', ...table, '')
}

const change = (lines) => {
  if (command === 'no-start') {
    const text = writeNoStart(lines.join('\n'), entries, new Date(), paused)
    const numbers = new Set(entries.map(([number]) => `- M${number}:`))
    const changed = noStartBlock(text)
      .split('\n')
      .filter((line) => numbers.has(line.split(' ', 2).join(' ')) || (paused.length > 0 && line === pausedLine(paused)))
    return { text: stamped(text), changed: changed.join('\n') }
  }
  if (SECTION_COMMANDS.includes(command)) {
    const starts = lines.flatMap((line, index) =>
      line.startsWith('## ') && line.slice(3).startsWith(first) ? [index] : [],
    )
    if (starts.length !== 1) fail(`${starts.length} sections start with "${first}"; need exactly 1`)
    const from = starts[0] + 1
    let to = lines.findIndex((line, index) => index >= from && line.startsWith('## '))
    if (to === -1) to = lines.length
    if (command === 'append') {
      let last = to - 1
      while (last > starts[0] && lines[last].trim() === '') last -= 1
      lines.splice(last + 1, 0, second)
      return { text: stamped(lines.join('\n')), changed: second }
    }
    const hits = []
    for (let index = from; index < to; index += 1) if (lines[index].includes(second)) hits.push(index)
    if (hits.length !== 1) fail(`${hits.length} lines of section "${first}" contain "${second}"; need exactly 1`)
    lines[hits[0]] = third
    return { text: stamped(lines.join('\n')), changed: third }
  }
  const isHeader = (index) => isSeparator(lines[index + 1] ?? '')
  const findOne = () => {
    const hits = lines.flatMap((line, index) =>
      isRow(line) && !isSeparator(line) && !isHeader(index) && line.includes(first) ? [index] : [],
    )
    if (hits.length !== 1) fail(`${hits.length} rows contain "${first}"; need exactly 1`)
    return hits[0]
  }

  let changed
  if (command === 'row') {
    const index = findOne()
    lines[index] = asRow(second)
    changed = lines[index]
  } else if (command === 'drop') {
    const index = findOne()
    changed = lines[index]
    lines.splice(index, 1)
  } else {
    changed = asRow(first)
    if (lines.includes(changed)) changed = `sheet: the sheet holds this row: ${changed}`
    else addRow(lines, changed)
  }

  return { text: stamped(lines.join('\n')), changed }
}

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const lockFile = `${file}.lock`
const LOCK_WAIT_MS = Number(process.env.WISHEM_SHEET_LOCK_WAIT_MS ?? 5000)
const STALE_MS = 30_000
const takeLock = () => {
  const end = Date.now() + LOCK_WAIT_MS
  let staleRemoved = false
  for (;;) {
    try {
      closeSync(openSync(lockFile, 'wx'))
      return
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error
    }
    if (!staleRemoved) {
      try {
        if (Date.now() - statSync(lockFile).mtimeMs > STALE_MS) {
          staleRemoved = true
          rmSync(lockFile, { force: true })
          continue
        }
      } catch {
        continue
      }
    }
    if (Date.now() >= end) fail(`the lock ${lockFile} is held`)
    pause(50)
  }
}

let text
let changed
let heldLock = false
try {
  takeLock()
  heldLock = true
  const lines = readFileSync(file, 'utf8').split('\n')
  const hold = process.env.WISHEM_SHEET_HOLD
  if (hold) {
    writeFileSync(`${hold}.read-${process.pid}`, '')
    const holdEnd = Date.now() + 20_000
    while (!existsSync(hold) && Date.now() < holdEnd) pause(20)
  }
  ;({ text, changed } = change(lines))
  const temporary = `${file}.tmp-${process.pid}`
  try {
    writeFileSync(temporary, text)
    renameSync(temporary, file)
  } finally {
    rmSync(temporary, { force: true })
  }
} catch (error) {
  if (!(error instanceof SheetError)) throw error
  console.error(`sheet: ${error.message}`)
  process.exitCode = 1
} finally {
  if (heldLock) rmSync(lockFile, { force: true })
}
if (process.exitCode === 1) process.exit(1)
const bytes = Buffer.byteLength(text)
if (bytes > WARN_BYTES) console.error(`sheet: ${bytes} bytes (target 5000): move the done rows to the archive`)
console.log(changed.length > 300 ? `${changed.slice(0, 300)}...` : changed)
