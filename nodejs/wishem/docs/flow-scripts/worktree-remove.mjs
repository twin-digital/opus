// Usage: node worktree-remove.mjs <worktree-path> [--pr <number>] [--reports-copied] [--check]
// Removes a linked worktree and its branch. --check does each check and removes nothing.
// Exits 2 and changes nothing when the worktree has uncommitted or untracked files,
// has files in .superpowers/ (unless --reports-copied), has commits that are not on origin/main,
// or is the main checkout.
// A branch that a squash merge put on origin/main is refused. With --pr <number>, the script accepts
// a branch whose head is the head of that pull request or an ancestor of it (compare API).
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = 'origin/main'

const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()

const refuse = (message) => {
  process.stderr.write(`worktree-remove: ${message}\n`)
  return 2
}

const REPO = 'twin-digital/opus'

/** Returns true when the head is the head of the pull request or an ancestor of it. */
const inPullRequest = (cwd, pr) => {
  try {
    const gh = (...args) =>
      execFileSync('gh', args, { cwd, encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] })
    const sha = JSON.parse(gh('api', `repos/${REPO}/pulls/${pr}`)).head.sha
    const head = git(cwd, 'rev-parse', 'HEAD')
    return JSON.parse(gh('api', `repos/${REPO}/compare/${head}...${sha}`)).behind_by === 0
  } catch {
    return false
  }
}

const filesIn = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesIn(resolve(dir, entry.name)) : [resolve(dir, entry.name)],
  )

export const worktreeRemove = (input, { pr, reportsCopied = false, check = false } = {}) => {
  if (!input) return refuse('usage: worktree-remove.mjs <worktree-path> [--pr <number>] [--reports-copied] [--check]')
  const path = resolve(input)
  let gitDir
  let commonDir
  let branch
  try {
    gitDir = resolve(path, git(path, 'rev-parse', '--git-dir'))
    commonDir = resolve(path, git(path, 'rev-parse', '--git-common-dir'))
    branch = git(path, 'rev-parse', '--abbrev-ref', 'HEAD')
  } catch {
    return refuse(`not a worktree: ${path}`)
  }
  if (gitDir === commonDir) return refuse(`not a linked worktree (it is the main checkout): ${path}`)
  const mainTree = dirname(commonDir)

  const status = git(path, 'status', '--porcelain')
  if (status) return refuse(`worktree has uncommitted files:\n${status}`)
  let unmerged
  try {
    unmerged = git(path, 'rev-list', `${BASE}..HEAD`)
  } catch {
    return refuse(`cannot compare with ${BASE}`)
  }
  if (unmerged && !(pr && inPullRequest(path, pr)))
    return refuse(`worktree has commits that are not on ${BASE}:\n${unmerged}`)

  const reports = existsSync(`${path}/.superpowers`) ? filesIn(`${path}/.superpowers`) : []
  if (reports.length > 0 && !reportsCopied) {
    const names = reports.slice(0, 3).map((file) => file.slice(path.length + 1))
    return refuse(`.superpowers/ holds files (${names.join(', ')}); run agent-return.mjs, then give --reports-copied`)
  }

  if (check) return 0

  try {
    git(mainTree, 'worktree', 'remove', path)
    if (branch !== 'HEAD') git(mainTree, 'branch', '-D', branch)
  } catch (error) {
    return refuse(`remove failed: ${String(error.stderr ?? error.message).trim()}`)
  }
  process.stdout.write(`removed worktree ${path}${branch === 'HEAD' ? '' : ` and branch ${branch}`}\n`)
  return 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const at = args.indexOf('--pr')
  const pr = at === -1 ? undefined : args[at + 1]
  const rest = args.filter(
    (arg, i) => arg !== '--pr' && (at === -1 || i !== at + 1) && arg !== '--reports-copied' && arg !== '--check',
  )
  process.exitCode =
    at !== -1 && !/^\d+$/.test(pr ?? '') ?
      refuse('--pr needs a number')
    : worktreeRemove(rest[0], {
        pr,
        reportsCopied: args.includes('--reports-copied'),
        check: args.includes('--check'),
      })
}
