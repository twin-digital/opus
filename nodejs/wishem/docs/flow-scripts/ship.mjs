// Usage: node ship.mjs "<message>" [--all | <path>...] [--no-push] [--wip "<reason>"] [-- <path>...]
// Paths after `--` can start with `--`.
// Run from the root of a worktree. Stages, commits (--no-verify), runs finish-check.mjs, runs lint and the tests of the
// changed packages (check-change.mjs run --lint-test), and pushes. A change with no package file runs no test.
// A receipt of the same HEAD that verifies with lint and tests (finish-change, the gate) replaces the run.
// --wip "<reason>" skips lint and tests and adds one line to <state>/ship-wip.log (time, branch, commit, reason).
// --no-push runs no lint and no test.
// Exit code: 0 shipped, 1 refused, finish-check failed, or lint or tests failed (the commit stays), 2 token found in the git config.
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { STATE_DIR } from './state-dir.mjs'

const argv = process.argv.slice(2)
const message = argv[0]?.startsWith('--') ? undefined : argv[0]
const rest = argv.slice(1)
const separator = rest.indexOf('--')
const rawOptions = separator === -1 ? rest : rest.slice(0, separator)
const wipAt = rawOptions.indexOf('--wip')
const wip = wipAt !== -1
const wipReason = wip ? (rawOptions[wipAt + 1] ?? '').trim() : ''
const options = wip ? rawOptions.filter((_, at) => at !== wipAt && at !== wipAt + 1) : rawOptions
const all = options.includes('--all')
const noPush = options.includes('--no-push')
const paths = [
  ...options.filter((arg) => !arg.startsWith('--')),
  ...(separator === -1 ? [] : rest.slice(separator + 1)),
]
if (message === undefined || message.trim() === '') {
  console.error('usage: node ship.mjs "<message>" [--all | <path>...] [--no-push] [--wip "<reason>"]')
  process.exit(1)
}

if (wip && (wipReason === '' || wipReason.startsWith('--'))) {
  console.error('ship: --wip needs a reason')
  process.exit(1)
}

const git = (...gitArgs) => spawnSync('git', gitArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const refuse = (text) => {
  console.error(`ship: ${text}`)
  process.exit(1)
}

const branch = git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim()
if (branch === 'HEAD' || branch === '') refuse('HEAD is detached')
if (branch === 'main') refuse('the branch is main')

if (all) git('add', '-A')
else if (paths.length > 0) {
  const added = git('add', '--', ...paths)
  if (added.status !== 0) refuse(added.stderr.trim())
}
const staged = git('diff', '--cached', '--quiet').status !== 0
const upstream = git('rev-list', '--count', '@{upstream}..HEAD')
const counted = upstream.status === 0 ? upstream : git('rev-list', '--count', 'origin/main..HEAD')
const ahead = counted.status === 0 ? Number.parseInt(counted.stdout, 10) : 0
if (!staged && ahead === 0) refuse('nothing is staged and nothing is ahead of the upstream or of origin/main')
if (!staged) console.log(`nothing to commit, pushing ${ahead} commits`)

if (staged) {
  const commit = git('commit', '--no-verify', '-m', message)
  if (commit.status !== 0) refuse(`commit failed: ${commit.stderr.trim() || commit.stdout.trim()}`)
}

const here = dirname(fileURLToPath(import.meta.url))
const check = spawnSync(process.execPath, [process.env.SHIP_FINISH_CHECK ?? join(here, 'finish-check.mjs')], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
  env: process.env,
})
const fails = `${check.stdout}${check.stderr}`.split('\n').filter((line) => line.startsWith('FAIL'))
if (check.status !== 0 || fails.length > 0) {
  for (const line of fails) console.log(line)
  if (fails.length === 0)
    console.log(`FAIL finish-check: exit ${check.status} ${check.stderr.trim().split('\n').at(-1)}`.trim())
  process.exit(1)
}

/** True when a receipt of this HEAD verifies with lint and tests: a run of check-change that just ended. */
const hasReceipt = (run) => {
  const head = git('rev-parse', 'HEAD').stdout.trim().slice(0, 8)
  const dir = process.env.WISHEM_RECEIPTS_DIR ?? join(STATE_DIR, 'receipts')
  if (head === '' || !existsSync(dir)) return false
  return readdirSync(dir)
    .filter((name) => name.startsWith(`${head}-`) && name.endsWith('.json'))
    .some((name) => run('verify', join(dir, name), '--need', 'lint,test').status === 0)
}

let wipState = 'none'
if (wip) {
  const sha = git('rev-parse', '--short', 'HEAD').stdout.trim()
  mkdirSync(STATE_DIR, { recursive: true })
  appendFileSync(join(STATE_DIR, 'ship-wip.log'), `${new Date().toISOString()}\t${branch}\t${sha}\t${wipReason}\n`)
  wipState = 'logged'
} else if (!noPush) {
  const checkChange = process.env.SHIP_CHECK_CHANGE ?? join(here, 'check-change.mjs')
  const run = (...args) =>
    spawnSync(process.execPath, [checkChange, ...args], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, WISHEM_UNIT_DEFER: '1' },
    })
  const tests = hasReceipt(run) ? { status: 0 } : run('run', '--lint-test')
  if (tests.status !== 0) {
    const lines = `${tests.stdout}${tests.stderr}`.split('\n').filter((line) => line.trim() !== '')
    for (const line of lines.slice(-8)) console.log(line)
    if (tests.status === 3 && tests.stdout.includes('in its own Bash call'))
      refuse(
        'unit-test parts remain: run check-change.mjs run --lint-test in its own Bash call (timeout 600000 ms); on exit 3 run it again, on exit 0 run ship.mjs again',
      )
    if (tests.status === 3) refuse('lint and tests stopped before the end: run ship.mjs again')
    refuse(`checks failed (exit ${tests.status}): fix them, or push with --wip "<reason>"`)
  }
}

let push = 'skipped'
if (!noPush) {
  const pushed = git('push', '--no-verify', 'origin', `HEAD:${branch}`)
  if (pushed.status !== 0) refuse(`push failed: ${pushed.stderr.trim().split('\n').slice(-3).join(' | ')}`)
  push = 'ok'
}

const tokens = git('config', '--list')
  .stdout.split('\n')
  .filter((line) => line.includes('x-access-token')).length
if (tokens > 0) {
  console.error(`ship: ${tokens} x-access-token entries in the git config`)
  process.exit(2)
}
const sha = git('rev-parse', '--short', 'HEAD').stdout.trim()
console.log(`shipped ${sha} ${branch} finish-check=pass push=${push} wip=${wipState} tokens-in-config=0`)
