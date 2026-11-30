// Usage: node ship.mjs "<message>" [--all | <path>...] [--no-push] [-- <path>...]
// Paths after `--` can start with `--`.
// Run from the root of a worktree. Stages, commits (--no-verify), runs finish-check.mjs, and pushes.
// Exit code: 0 shipped, 1 refused or finish-check failed (the commit stays), 2 token found in the git config.
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const argv = process.argv.slice(2)
const message = argv[0]?.startsWith('--') ? undefined : argv[0]
const rest = argv.slice(1)
const separator = rest.indexOf('--')
const options = separator === -1 ? rest : rest.slice(0, separator)
const all = options.includes('--all')
const noPush = options.includes('--no-push')
const paths = [
  ...options.filter((arg) => !arg.startsWith('--')),
  ...(separator === -1 ? [] : rest.slice(separator + 1)),
]
if (message === undefined || message.trim() === '') {
  console.error('usage: node ship.mjs "<message>" [--all | <path>...] [--no-push]')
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

const check = spawnSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'finish-check.mjs')], {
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
console.log(`shipped ${sha} ${branch} finish-check=pass push=${push} tokens-in-config=0`)
