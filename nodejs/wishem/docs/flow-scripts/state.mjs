// Usage: node nodejs/wishem/docs/flow-scripts/state.mjs [--sheet]
// With --sheet, it also prints the lead sheet. Without it, it prints one line with the path of the sheet.
// Prints the state of the autonomous Wishem work from its sources. Nothing in this output is kept by hand.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { STATE_DIR, requireStateDir } from './state-dir.mjs'

if (!process.env.WISHEM_LEAD_SHEET) requireStateDir('state')

const env = { ...process.env, GH_ORG: 'twin-digital' }
const run = (command, args, { keepStdout = false } = {}) => {
  try {
    return execFileSync(command, args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  } catch (error) {
    // `gh pr checks` exits 1 for a failed check and 8 for a pending check, and still prints the checks
    if (keepStdout && String(error.stdout ?? '').trim() !== '') return String(error.stdout).trim()
    return `error: ${String(error.stderr ?? error.message).split('\n')[0]}`
  }
}
const json = (command, args) => {
  const out = run(command, args)
  try {
    return JSON.parse(out)
  } catch {
    return undefined
  }
}
// Reads each page of a REST list. Returns undefined when the call fails.
const jsonList = (path) => {
  const out = run('gh', ['api', '--paginate', path, '--jq', '.[] | @json'])
  if (out.startsWith('error:')) return undefined
  return out === '' ? [] : out.split('\n').map((line) => JSON.parse(line))
}
const section = (title) => console.log(`\n## ${title}\n`)
const REPO = 'twin-digital/opus'

section('Project items that are not Todo and not Done')
const items =
  json('gh', ['project', 'item-list', '6', '--owner', 'twin-digital', '--format', 'json', '--limit', '2000'])?.items ??
  []
for (const status of ['In Progress', 'Blocked']) {
  for (const item of items.filter((entry) => entry.status === status)) {
    console.log(`- ${status}: #${item.content?.number} ${item.title}`)
  }
}

section('Open pull requests of Wishem')
const pulls =
  json('gh', [
    'pr',
    'list',
    '-R',
    REPO,
    '--state',
    'open',
    '--json',
    'number,title,headRefName,isDraft',
    '--limit',
    '50',
  ]) ?? []
for (const pull of pulls.filter(
  (entry) => /wishem/i.test(entry.title) || /^worktree-|^\d{3}-/.test(entry.headRefName),
)) {
  const checks = run('gh', ['pr', 'checks', String(pull.number), '-R', REPO], { keepStdout: true })
  const failed = checks
    .split('\n')
    .filter((line) => /\tfail\t/.test(line))
    .map((line) => line.split('\t')[0])
  const pending = /\tpending\t/.test(checks)
  const state =
    checks === '' || checks.startsWith('error:') ? 'checks unknown'
    : failed.length > 0 ? `checks failed: ${failed.join(', ')}`
    : pending ? 'checks run'
    : 'checks passed'
  console.log(`- #${pull.number}${pull.isDraft ? ' (draft)' : ''} ${pull.title} [${pull.headRefName}] ${state}`)
}

section(
  'Worktrees of this work (a name that starts with an issue number, a milestone, or flow-), with the ledger of each one',
)
const worktrees = run('git', ['worktree', 'list', '--porcelain'])
  .split('\n\n')
  .map((block) =>
    Object.fromEntries(block.split('\n').map((line) => [line.split(' ')[0], line.split(' ').slice(1).join(' ')])),
  )
  .filter((tree) => /\/\.claude\/worktrees\/(\d{3}-|a\d+-|flow-)/.test(tree.worktree ?? ''))
for (const tree of worktrees) {
  const branch = (tree.branch ?? '').replace('refs/heads/', '')
  const ahead = run('git', ['rev-list', '--count', `origin/main..${branch}`])
  const pushed =
    run('git', ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`]).startsWith('error') ?
      'not pushed'
    : 'pushed'
  console.log(`- ${tree.worktree} [${branch}] ${ahead} commits ahead of main, ${pushed}`)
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

section('Held milestones (the issue of the milestone has no label autonomous:ready)')
const MILESTONE_ISSUES = {
  'M1 Core model': 479,
  'M2 Agent access': 480,
  'M3 Behavior prompts': 481,
  'M4 Asset prompts': 482,
  'M5 Expectations': 483,
  'M6 Tools': 484,
  'M7 Other engines': 485,
  'A1-A6 Architecture': 522,
}
const milestones = jsonList(`repos/${REPO}/milestones?state=open&per_page=100`) ?? []
for (const milestone of milestones) {
  const marker = /Marker issue: #(\d+)/.exec(milestone.description ?? '')
  if (marker) MILESTONE_ISSUES[milestone.title] = Number(marker[1])
}
for (const [name, number] of Object.entries(MILESTONE_ISSUES)) {
  const labels = json('gh', ['api', `repos/${REPO}/issues/${number}`, '--jq', '[.labels[].name]'])
  const state =
    !Array.isArray(labels) ? 'unknown'
    : labels.includes('autonomous:ready') ? 'released'
    : 'held'
  console.log(`- ${state}: #${number} ${name}`)
}

section('Issues that wait for the owner')
const waiting = jsonList(`repos/${REPO}/issues?state=open&assignee=skleinjung&labels=app:wishem&per_page=100`) ?? []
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
console.log(open === '' ? 'none' : open)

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
