// Usage: node nodejs/wishem/docs/flow-scripts/state.mjs [--sheet]
// With --sheet, it also prints the lead sheet. Without it, it prints one line with the path of the sheet.
// It prints `RETROSPECTIVE DUE` when the last retrospective period on Process notes (#521) ended 8 hours ago or more.
// Prints the state of the autonomous Wishem work from its sources. Nothing in this output is kept by hand.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { execGh } from './rate-limit.mjs'
import { STATE_DIR, requireStateDir } from './state-dir.mjs'

if (!process.env.WISHEM_LEAD_SHEET) requireStateDir('state')

const env = { ...process.env, GH_ORG: 'twin-digital' }
const run = (command, args) => {
  try {
    const options = { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }
    return (command === 'gh' ? execGh(args, options) : execFileSync(command, args, options)).trim()
  } catch (error) {
    return `error: ${String(error.stderr || error.message).split('\n')[0]}`
  }
}
// Reads each page of a REST list. Returns `{ items }`, with an `error` when the call fails.
const jsonList = (path, jq = '.[] | @json') => {
  const out = run('gh', ['api', '--paginate', path, '--jq', jq])
  if (out.startsWith('error:')) return { items: [], error: out }
  return { items: out === '' ? [] : out.split('\n').map((line) => JSON.parse(line)) }
}
const unknown = (what, error) => console.log(`unknown: the ${what} failed (${error})`)
const readList = (what, path) => {
  const { items, error } = jsonList(path)
  if (error) unknown(`read of the ${what}`, error)
  return items
}
const section = (title) => console.log(`\n## ${title}\n`)
const REPO = 'twin-digital/opus'
const HOUR_MS = 3_600_000
const RETRO_EVERY_HOURS = 8
const RETRO_LOOKBACK_DAYS = 14
const PERIOD_END = /^\*\*Period end:\*\*\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?Z)/m

// Prints `RESOURCE LOG STALE <minutes>` when the last line of resources.csv is older than stops.maxLogAgeMinutes.
// It reads control/limits.json itself: the copy of the resume hook has no limits.mjs.
// WISHEM_NOW (an ISO time) sets the clock. Only a test sets it.
const maxLogAge = () => {
  try {
    const value = JSON.parse(readFileSync(join(STATE_DIR, 'control/limits.json'), 'utf8')).stops?.maxLogAgeMinutes
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value
  } catch {}
  return 3
}
const logAgeMinutes = () => {
  try {
    const lines = readFileSync(join(STATE_DIR, 'resources.csv'), 'utf8').split('\n').filter(Boolean)
    const time = Date.parse(lines.length > 1 ? lines.at(-1).split(',')[0] : '')
    const age = (Date.parse(process.env.WISHEM_NOW ?? '') || Date.now()) - time
    return Number.isFinite(age) && age > maxLogAge() * 60_000 ? Math.floor(age / 60_000) : null
  } catch {
    return null
  }
}
const stale = logAgeMinutes()
if (stale !== null) console.log(`RESOURCE LOG STALE ${stale}`)

// Prints `MAIL UNREAD <reader> <id> <minutes> min` for each mail that waits more than 30 minutes (3 lines at most for each reader).
// The folder `mail/to-<reader>` holds only mail with no ack. The resume hook has no mail-lib.mjs, so this reads the files.
const MAIL_ALARM_MINUTES = 30
const MAIL_ALARM_LINES = 3
const nowMs = () => Date.parse(process.env.WISHEM_NOW ?? '') || Date.now()
for (const reader of ['concierge', 'lead']) {
  const box = join(STATE_DIR, 'mail', `to-${reader}`)
  let names = []
  try {
    names = readdirSync(box).filter((name) => name.endsWith('.md'))
  } catch {}
  let shown = 0
  let more = 0
  for (const name of names.sort()) {
    try {
      const sent = Date.parse(/^sent:\s*"?([^"\n]+?)"?\s*$/m.exec(readFileSync(join(box, name), 'utf8'))?.[1] ?? '')
      const minutes = Math.floor((nowMs() - sent) / 60_000)
      if (Number.isFinite(minutes) && minutes > MAIL_ALARM_MINUTES) {
        if (shown < MAIL_ALARM_LINES) console.log(`MAIL UNREAD ${reader} ${name.replace(/\.md$/, '')} ${minutes} min`)
        else more++
        shown++
      }
    } catch {}
  }
  if (more > 0) console.log(`MAIL UNREAD ${reader} ${more} more`)
}

// The `**Period end:**` line of the newest retrospective comment on Process notes is the one record of that time.
section('Retrospective')
const since = new Date(Date.now() - RETRO_LOOKBACK_DAYS * 24 * HOUR_MS).toISOString()
const notes = jsonList(`repos/${REPO}/issues/521/comments?since=${since}&per_page=100`)
if (notes.error) unknown('read of Process notes', notes.error)
else {
  const ends = notes.items
    .map((comment) => Date.parse(PERIOD_END.exec(comment.body ?? '')?.[1] ?? ''))
    .filter(Number.isFinite)
  if (ends.length === 0) {
    console.log(
      `- RETROSPECTIVE DUE: no comment on #521 in ${RETRO_LOOKBACK_DAYS} days has a "**Period end:**" line. Do one now (flow/retrospective.md).`,
    )
  } else {
    const end = Math.max(...ends)
    const due = end + RETRO_EVERY_HOURS * HOUR_MS
    const text = `the last period ended ${new Date(end).toISOString().slice(0, 16)}Z`
    console.log(
      Date.now() >= due ?
        `- RETROSPECTIVE DUE: ${text}, ${((Date.now() - end) / HOUR_MS).toFixed(1)} h ago. Do one now (flow/retrospective.md).`
      : `- Next retrospective at ${new Date(due).toISOString().slice(0, 16)}Z (${text}).`,
    )
  }
}

section('Project items that are not Todo and not Done')
// The resume hook copies this file alone, so it does not import board-sync.mjs.
const STATUS_FIELD = 451429469
const board = jsonList(`orgs/twin-digital/projectsV2/6/items?per_page=100&fields[]=${STATUS_FIELD}`)
if (board.error) unknown('read of the project board', board.error)
for (const [status, option] of [
  ['In Progress', 'f04b0216'],
  ['Blocked', '6e1cb228'],
]) {
  for (const item of board.items) {
    if (item.fields.find((field) => field.id === STATUS_FIELD)?.value?.id !== option) continue
    console.log(`- ${status}: #${item.content?.number} ${item.content?.title}`)
  }
}

const FAILED = new Set(['failure', 'error', 'timed_out', 'cancelled', 'action_required', 'startup_failure', 'stale'])
// Gives the state of the check runs and the commit statuses of one commit.
const checkText = (sha) => {
  const runs = jsonList(`repos/${REPO}/commits/${sha}/check-runs?per_page=100`, '.check_runs[] | @json')
  const statuses = jsonList(`repos/${REPO}/commits/${sha}/status?per_page=100`, '.statuses[] | @json')
  const error = runs.error ?? statuses.error
  if (error) return `checks unknown (${error})`
  const checks = [
    ...runs.items.map((entry) => ({ name: entry.name, result: entry.conclusion ?? 'pending' })),
    ...statuses.items.map((entry) => ({ name: entry.context, result: entry.state })),
  ]
  if (checks.length === 0) return 'no checks'
  const failed = checks.filter((entry) => FAILED.has(entry.result)).map((entry) => entry.name)
  if (failed.length > 0) return `checks failed: ${failed.join(', ')}`
  return checks.some((entry) => entry.result === 'pending') ? 'checks run' : 'checks passed'
}

section('Open pull requests of Wishem')
const pulls = readList('open pull requests', `repos/${REPO}/pulls?state=open&per_page=100`)
const waitingPulls = []
for (const pull of pulls.filter((entry) => /wishem/i.test(entry.title) || /^worktree-|^\d{3}-/.test(entry.head.ref))) {
  const draft = pull.draft ? ' (draft)' : ''
  const checks = checkText(pull.head.sha)
  console.log(`- #${pull.number}${draft} ${pull.title} [${pull.head.ref}] ${checks}`)
  // A pull request that is not a draft and has finished checks waits for a merge or a fix.
  if (!pull.draft && (checks === 'checks passed' || checks.startsWith('checks failed'))) waitingPulls.push(pull.number)
}

// Prints `LEAD IDLE <minutes> min ...` when the transcript of the lead has no write for 20 minutes, no agent of the
// work snapshot runs, and a pull request waits. The lead is the newest live record of control/lead-pids.json.
const LEAD_IDLE_MINUTES = 20
const leadIdleMinutes = () => {
  if (waitingPulls.length === 0) return null
  try {
    const proc = process.env.WISHEM_PROC_DIR ?? '/proc'
    const records = JSON.parse(readFileSync(join(STATE_DIR, 'control/lead-pids.json'), 'utf8'))
    const live = ([, record]) => {
      try {
        const text = readFileSync(join(proc, String(record.pid), 'stat'), 'utf8')
        return (
          text
            .slice(text.lastIndexOf(')') + 1)
            .trim()
            .split(/\s+/)[19] === String(record.started)
        )
      } catch {
        return false
      }
    }
    const [session] =
      Object.entries(records)
        .filter(live)
        .sort(([, a], [, b]) => String(b.at).localeCompare(String(a.at)))[0] ?? []
    if (!session) return null
    const total = JSON.parse(readFileSync(join(STATE_DIR, 'work', 'state.json'), 'utf8')).slots?.total?.milestones ?? {}
    if (
      Object.values(total)
        .flat()
        .some((agent) => agent.verdict === 'live' || agent.verdict === 'unread')
    )
      return null
    const projects = process.env.WISHEM_PROJECTS_DIR ?? join(homedir(), '.claude', 'projects')
    const idle = Math.floor(
      (nowMs() - statSync(join(projects, '-workspace-opus', `${session}.jsonl`)).mtimeMs) / 60_000,
    )
    return idle >= LEAD_IDLE_MINUTES ? idle : null
  } catch {
    return null
  }
}
const idle = leadIdleMinutes()
if (idle !== null) console.log(`LEAD IDLE ${idle} min with no running agent while #${waitingPulls.join(', #')} waits`)

section(
  'Worktrees of this work (from the work snapshot: each worktree of an issue in work, and the leftovers), with the ledger of each one',
)
let snapshot = null
try {
  snapshot = JSON.parse(readFileSync(join(STATE_DIR, 'work', 'state.json'), 'utf8'))
} catch {}
const oldFormat =
  snapshot !== null && !Array.isArray(snapshot.current) ?
    true
  : snapshot !== null &&
    snapshot.current.length > 0 &&
    !snapshot.current.some((issue) => Array.isArray(issue.worktreeNames))
if (oldFormat) {
  console.log('WARNING: work/state.json has the old format; the worktree section lists all worktrees.')
  snapshot = null
}
const stages = new Map()
for (const issue of snapshot?.current ?? [])
  for (const name of issue.worktreeNames ?? []) stages.set(name, `#${issue.number} ${issue.stage ?? 'in work'}`)
for (const name of snapshot?.leftovers ?? []) stages.set(name, 'no open issue')
if (snapshot === null && !oldFormat) console.log('no snapshot: each worktree is listed (node work-state.mjs build)')
const worktrees = run('git', ['worktree', 'list', '--porcelain'])
  .split('\n\n')
  .map((block) =>
    Object.fromEntries(block.split('\n').map((line) => [line.split(' ')[0], line.split(' ').slice(1).join(' ')])),
  )
  .filter((tree) => (tree.worktree ?? '').includes('/.claude/worktrees/'))
  .filter((tree) => snapshot === null || stages.has(tree.worktree.split('/').pop()))
for (const tree of worktrees) {
  const branch = (tree.branch ?? '').replace('refs/heads/', '')
  const ahead = run('git', ['rev-list', '--count', `origin/main..${branch}`])
  const pushed =
    run('git', ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`]).startsWith('error') ?
      'not pushed'
    : 'pushed'
  const stage = stages.get(tree.worktree.split('/').pop())
  console.log(`- ${tree.worktree} [${branch}] ${ahead} commits ahead of main, ${pushed}${stage ? `, ${stage}` : ''}`)
  const sdd = join(tree.worktree, '.superpowers', 'sdd')
  if (!existsSync(sdd)) continue
  for (const folder of readdirSync(sdd)) {
    const ledger = join(sdd, folder, 'progress.md')
    if (!existsSync(ledger)) continue
    const lines = readFileSync(ledger, 'utf8').trim().split('\n')
    console.log(`  ${lines[0]}`)
    console.log(`  ledger: ${ledger}`)
    for (const line of lines.filter((entry) => entry.trim() !== '').slice(-3)) {
      console.log(`    ${line.length > 300 ? `${line.slice(0, 300)}...` : line}`)
    }
  }
}

section('Open milestones (released or held by control/milestones.json)')
const milestones = readList('milestones', `repos/${REPO}/milestones?state=open&per_page=100`)
let control = { released: [], paused: {} }
try {
  // Standalone read: the resume hook copies only this file and its own imports.
  const file = join(STATE_DIR, 'control/milestones.json')
  if (existsSync(file)) {
    const data = JSON.parse(readFileSync(file, 'utf8'))
    const faults = []
    if (!Array.isArray(data.released)) faults.push('released is not a list')
    if (!Array.isArray(data.order)) faults.push('order is not a list')
    if (typeof data.paused !== 'object' || data.paused === null || Array.isArray(data.paused))
      faults.push('paused is not an object')
    if (faults.length) throw new Error(`milestones.json: ${faults.join('; ')}`)
    control = data
  }
} catch (error) {
  console.log(
    `ALERT milestone order unknown: ${error.message}. Start no new work until the owner fixes control/milestones.json.`,
  )
}
for (const milestone of milestones) {
  const state = control.released.includes(milestone.number) ? 'released' : 'held'
  const paused = control.paused[String(milestone.number)] ? ' (paused)' : ''
  console.log(`- ${state}: M${milestone.number} ${milestone.title}${paused}`)
}

section('Issues that wait for the owner')
const waiting = readList(
  'issues that wait for the owner',
  `repos/${REPO}/issues?state=open&assignee=skleinjung&labels=app:wishem&per_page=100`,
)
for (const issue of waiting) {
  console.log(`- #${issue.number} [${issue.type?.name ?? 'no type'}] ${issue.title}`)
}

section('Break-test issues that are open')
const open = run('gh', [
  'api',
  '--paginate',
  `repos/${REPO}/issues?state=open&milestone=33&per_page=100`,
  '--jq',
  '.[] | select(.pull_request == null) | "- #\\(.number) \\(.title)"',
])
if (open.startsWith('error:')) unknown('read of the break-test issues', open)
else console.log(open === '' ? 'none' : open)

section('Processes that can hold the lock or that stayed alive')
const alive = run('pgrep', ['-af', 'vitest|playwright|wishem.js start'])
console.log(alive === '' || alive.startsWith('error:') ? 'none' : alive)

const sheet = process.env.WISHEM_LEAD_SHEET ?? join(STATE_DIR, 'lead.md')
if (process.argv.includes('--sheet')) {
  section(`Lead sheet (${sheet})`)
  console.log(existsSync(sheet) ? readFileSync(sheet, 'utf8') : 'none')
} else {
  console.log(`\nLead sheet: ${sheet} (${existsSync(sheet) ? 'exists' : 'none'}). Run with --sheet to print it.`)
}
