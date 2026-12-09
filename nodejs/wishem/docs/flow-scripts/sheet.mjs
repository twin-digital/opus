// Usage: node sheet.mjs row <match> "<new row text>" | add "<row text>" | drop <match>
// Edits the lead sheet (default /workspace/.agent/wishem/lead.md, override with WISHEM_LEAD_SHEET).
// `row` and `drop` need exactly one table row that contains <match> (else exit 1).
// `add` appends a row to the first table. Each command sets the `Updated:` stamp (UTC) and prints the changed row.
// A sheet above 6000 bytes gives one warning line on stderr. The exit code stays 0.
//
// Usage: node sheet.mjs pause|block|wait|abandon <issue> [--on <issue>] [--by <lead|concierge>] "<reason>" | resume <issue> [--by <lead|concierge>] ["<reason>"]
// Each of these verbs writes one work event (work-events.mjs) and changes no sheet: `paused`, `blocked`, `waiting`, `abandoned`, `resumed`.
// `wait` needs `--on <issue>` (the event field `on` is `#<issue>`). `block` can have it. `--by` is `lead` by default.
// Each verb but `resume` needs a reason. A call that is not valid gives exit 2 and writes no event.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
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
const [command, first, second] = process.argv.slice(2)
const fail = (message) => {
  console.error(`sheet: ${message}`)
  process.exit(1)
}
const isRow = (line) => line.startsWith('|')
const isSeparator = (line) => /^\|[\s|:-]+\|?$/.test(line)
const asRow = (text) => (text.startsWith('|') ? text : `| ${text} |`)

if (!['row', 'add', 'drop'].includes(command) || !first || (command === 'row' && !second)) {
  console.error('usage: node sheet.mjs row <match> "<new row text>" | add "<row text>" | drop <match>')
  process.exit(2)
}

const lines = readFileSync(file, 'utf8').split('\n')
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
  const header = lines.findIndex(isRow)
  if (header === -1) fail('no table in the sheet')
  let last = header
  while (last + 1 < lines.length && isRow(lines[last + 1])) last += 1
  changed = asRow(first)
  lines.splice(last + 1, 0, changed)
}

const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
const text = lines.join('\n').replace(/Updated: [^.\n]*? UTC/, `Updated: ${stamp} UTC`)
writeFileSync(file, text)
const bytes = Buffer.byteLength(text)
if (bytes > WARN_BYTES) console.error(`sheet: ${bytes} bytes (target 5000): move the done rows to the archive`)
console.log(changed.length > 300 ? `${changed.slice(0, 300)}...` : changed)
