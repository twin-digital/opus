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
const TRIAGE_START = new RegExp(`^(${ID})(?: |\\|)`)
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
const triage = new Map()
for (const text of read(triageFile)) {
  const start = TRIAGE_START.exec(text)
  if (!start) continue
  const id = start[1]
  const fields = text.split(' | ').map((f) => f.trim())
  if (fields.length !== 5) {
    problems.push(`${id}: the triage line needs 5 fields (ID | severity | claim | disposition | reason)`)
    continue
  }
  const [, severity, claim, disposition, reason] = fields
  const letter = start[2]
  if (severity !== letter) problems.push(`${id}: the severity ${severity || '(empty)'} differs from the ID`)
  if (!claim) problems.push(`${id}: the claim is empty`)
  if (!DISPOSITIONS.includes(disposition))
    problems.push(`${id}: the disposition ${disposition || '(empty)'} is not valid`)
  if (!reason) problems.push(`${id}: the reason is empty`)
  if ((letter === 'C' || letter === 'I') && (disposition === 'deferred' || disposition === 'rejected'))
    problems.push(`${id}: a ${letter === 'C' ? 'Critical' : 'Important'} finding cannot be ${disposition}`)
  triage.set(id, true)
}

for (const file of reviewFiles)
  for (const text of read(file)) {
    const id = FINDING.exec(text)?.[1]
    if (id && !triage.has(id)) problems.push(`${id}: no triage line (${file})`)
  }

if (problems.length > 0) {
  console.log(problems.join('\n'))
  process.exit(1)
}
console.log(`triage ok: ${triage.size} lines`)
