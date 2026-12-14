// Usage: node review-record.mjs add <pr> <report file>
//        node review-record.mjs add <pr> --ruling <rulings file>
// The review record of a pull request is `reviews/<pr>.log` of the state folder. land.mjs reads its newest line.
// `add` reads the report of a review of the whole pull request: one line `Head: <full sha>`, one line
// `Finding <ID>: <claim>` for each finding, and exactly one line `Findings: <n>`. The letter of the ID is the severity.
// It appends and prints one tab-separated line: `<UTC time> <pr> <head sha> C=<n> I=<n> M=<n> <report path>`.
// `--ruling` appends a line with the head of the newest line and `C=0 I=0`. The `Ruling ` lines of the file must name
// each C and I ID of the report of the newest line.
// Exit code: 0 when it appends a line, 2 when it refuses (bad arguments, or a file that it cannot count).
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { isMain } from './main-guard.mjs'
import { requireStateDir, STATE_DIR } from './state-dir.mjs'

const USAGE = 'usage: node review-record.mjs add <pr> (<report file> | --ruling <rulings file>)'
const ID = /^((?:T\d+-)?[CIM]-?\d+): \S/
const ENTRY = /^[^\t]+\t\d+\t([0-9a-f]{40})\tC=(\d+)\tI=(\d+)\tM=(\d+)\t(.+)$/

const recordFile = (pr) => join(STATE_DIR, 'reviews', `${pr}.log`)

/** Returns the newest entry `{ head, c, i, m, path }` of a pull request, or `undefined` when it has none. */
export const readRecord = (pr) => {
  const file = recordFile(pr)
  if (!existsSync(file)) return undefined
  const last = readFileSync(file, 'utf8').trimEnd().split('\n').at(-1)
  if (last === '') return undefined
  const found = ENTRY.exec(last)
  if (!found) throw new Error(`the newest line of ${file} is not a review entry`)
  const [, head, c, i, m, path] = found
  return { head, c: Number(c), i: Number(i), m: Number(m), path }
}

/** Returns `{ head, ids }` of a review report. Throws when the report cannot be counted. */
const parseReport = (text) => {
  const head = /^Head: ([0-9a-f]{40})\s*$/m.exec(text)?.[1]
  if (head === undefined) throw new Error('no line "Head: <40-hex sha>"')
  const ids = new Set()
  for (const line of text.split('\n')) {
    const found = /^(?:- )?Finding (.*)$/.exec(line)
    if (!found) continue
    const id = ID.exec(found[1])?.[1]
    if (id === undefined) throw new Error(`bad finding line: ${line.trim()}`)
    ids.add(id)
  }
  const counts = [...text.matchAll(/^Findings: (\d+)\s*$/gm)]
  if (counts.length !== 1) throw new Error('needs exactly one line "Findings: <n>"')
  const stated = Number(counts[0][1])
  if (stated !== ids.size) throw new Error(`the count is ${stated}, and the distinct IDs are ${ids.size}`)
  return { head, ids: [...ids] }
}

// The letter of the ID, after the task number.
const severity = (id) => id.replace(/^T\d+-/, '')[0]

const fromReport = (path) => {
  const { head, ids } = parseReport(readFileSync(path, 'utf8'))
  const count = (letter) => ids.filter((id) => severity(id) === letter).length
  return { head, c: count('C'), i: count('I'), m: count('M'), path }
}

const fromRuling = (pr, path) => {
  const newest = readRecord(pr)
  if (newest === undefined) throw new Error(`pull request ${pr} has no review entry`)
  if (newest.c + newest.i === 0) throw new Error('the newest entry has no Critical or Important finding')
  const report = parseReport(readFileSync(newest.path, 'utf8'))
  if (report.head !== newest.head) throw new Error(`${newest.path} is not the report of the newest entry`)
  const rulings = readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('Ruling '))
    .join('\n')
  const missing = report.ids.filter(
    (id) => severity(id) !== 'M' && !new RegExp(`(?<![\\w-])${id}(?![\\w-])`).test(rulings),
  )
  if (missing.length > 0) throw new Error(`no "Ruling" line names ${missing.join(', ')}`)
  return { head: newest.head, c: 0, i: 0, m: newest.m, path }
}

/** Returns `{ output, code }`. The override `now` replaces the clock. */
export const reviewRecord = (argv, { now = () => new Date().toISOString() } = {}) => {
  const [command, pr, ...rest] = argv
  const ruling = rest[0] === '--ruling'
  const file = rest[ruling ? 1 : 0]
  if (command !== 'add' || !/^\d+$/.test(pr ?? '') || rest.length !== (ruling ? 2 : 1) || file.startsWith('--'))
    return { output: USAGE, code: 2 }
  let entry
  try {
    entry = ruling ? fromRuling(pr, resolve(file)) : fromReport(resolve(file))
  } catch (error) {
    return { output: `review-record: ${error.message}`, code: 2 }
  }
  const { head, c, i, m, path } = entry
  const line = [now(), pr, head, `C=${c}`, `I=${i}`, `M=${m}`, path].join('\t')
  mkdirSync(join(STATE_DIR, 'reviews'), { recursive: true })
  appendFileSync(recordFile(pr), `${line}\n`)
  return { output: line, code: 0 }
}

if (isMain(import.meta.url)) {
  requireStateDir('review-record')
  const { output, code } = reviewRecord(process.argv.slice(2))
  console[code === 0 ? 'log' : 'error'](output)
  process.exit(code)
}
