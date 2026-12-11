// Usage: node worktree-remove.mjs <worktree-path>
// Removes a worktree and its branch. Exit 2 and no change when the worktree has
// uncommitted files or commits that are not on origin/main.
import { execFileSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = 'origin/main'

const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()

const refuse = (message) => {
  process.stderr.write(`worktree-remove: ${message}\n`)
  return 2
}

export const worktreeRemove = (input) => {
  if (!input) return refuse('usage: worktree-remove.mjs <worktree-path>')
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
  if (unmerged) return refuse(`worktree has commits that are not on ${BASE}:\n${unmerged}`)

  git(mainTree, 'worktree', 'remove', path)
  if (branch !== 'HEAD') git(mainTree, 'branch', '-D', branch)
  process.stdout.write(`removed worktree ${path}${branch === 'HEAD' ? '' : ` and branch ${branch}`}\n`)
  return 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = worktreeRemove(process.argv[2])
