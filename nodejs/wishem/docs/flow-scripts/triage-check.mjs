// Checks the triage file of a change against the review files of its tasks.
// Usage: node triage-check.mjs <triage file> <review file>...
// Exit 0 when the triage is complete. Exit 1 with a list of problems. Exit 2 for a wrong call.
// The formats are in docs/flow/sublead.md.
import { readFileSync } from 'node:fs'

const [triageFile, ...reviewFiles] = process.argv.slice(2)
if (!triageFile || reviewFiles.length === 0) {
  console.error('usage: node triage-check.mjs <triage file> <review file>...')
  process.exit(2)
}

const ID = 'T\\d+-([CIM])\\d+'
const FINDING = new RegExp(`^(?:- )?Finding (${ID}): \\S`)
const TRIAGE = new RegExp(`^(${ID}) \\| `)
const DISPOSITIONS = ['fixed', 'deferred', 'rejected', 'escalated']

const read = (file) => {
  try {
    return readFileSync(file, 'utf8').split('\n')
  } catch {
    console.error(`cannot read ${file}`)
    process.exit(2)
  }
}

const problems = []
const reviewIds = new Map()
for (const file of reviewFiles) {
  const ids = new Set()
  const counts = []
  for (const text of read(file)) {
    if (text.startsWith('Findings:')) {
      const n = /^Findings: (\d+)$/.exec(text)?.[1]
      if (n === undefined) problems.push(`${file}: malformed line "${text}"`)
      else counts.push(Number(n))
    } else if (/^(?:- )?Finding/.test(text)) {
      const id = FINDING.exec(text)?.[1]
      if (!id) problems.push(`${file}: malformed finding line "${text}"`)
      else if (reviewIds.has(id)) problems.push(`${id}: used twice (${reviewIds.get(id)} and ${file})`)
      else {
        reviewIds.set(id, file)
        ids.add(id)
      }
    }
  }
  if (counts.length !== 1) problems.push(`${file}: needs exactly one "Findings: <n>" line (found ${counts.length})`)
  else if (counts[0] !== ids.size) problems.push(`${file}: "Findings: ${counts[0]}" but ${ids.size} finding IDs`)
}

const triage = new Set()
for (const text of read(triageFile)) {
  if (!/^T\d+-/.test(text)) continue
  const start = TRIAGE.exec(text)
  if (!start) {
    problems.push(`malformed triage line "${text}"`)
    continue
  }
  const id = start[1]
  const letter = start[2]
  const fields = text.split(' | ').map((f) => f.trim())
  if (fields.length !== 5) {
    problems.push(`${id}: the triage line needs 5 fields (ID | severity | claim | disposition | reason)`)
    continue
  }
  const [, severity, claim, disposition, reason] = fields
  if (triage.has(id)) problems.push(`${id}: two triage lines`)
  triage.add(id)
  if (!reviewIds.has(id)) problems.push(`${id}: no finding in the given reviews`)
  if (severity !== letter) problems.push(`${id}: the severity ${severity || '(empty)'} differs from the ID`)
  if (!claim) problems.push(`${id}: the claim is empty`)
  if (!DISPOSITIONS.includes(disposition))
    problems.push(`${id}: the disposition ${disposition || '(empty)'} is not valid`)
  if (!reason) problems.push(`${id}: the reason is empty`)
  if (letter === 'C' && disposition !== 'escalated') problems.push(`${id}: a Critical finding must be escalated`)
  if (letter === 'I' && (disposition === 'deferred' || disposition === 'rejected'))
    problems.push(`${id}: an Important finding cannot be ${disposition}`)
  if (disposition === 'deferred' && !reason.includes('follow-up'))
    problems.push(`${id}: a deferred reason needs the text follow-up`)
}

for (const [id, file] of reviewIds) if (!triage.has(id)) problems.push(`${id}: no triage line (${file})`)

if (problems.length > 0) {
  console.log(problems.join('\n'))
  process.exit(1)
}
console.log(`triage ok: ${triage.size} lines`)
