// Usage: node sheet.mjs row <match> "<new row text>" | add "<row text>" | drop <match>
// Edits the lead sheet (default /workspace/.agent/wishem/lead.md, override with WISHEM_LEAD_SHEET).
// `row` and `drop` need exactly one table row that contains <match> (else exit 1).
// `add` appends a row to the first table. Each command sets the `Updated:` stamp (UTC) and prints the changed row.
// A sheet above 6000 bytes gives one warning line on stderr. The exit code stays 0.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { STATE_DIR, requireStateDir } from './state-dir.mjs'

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
