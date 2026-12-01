// Usage: node after-merge.mjs <pr> --issue <number>... [--worktree <path>] [--row <match>]
// Run after `merge-when-green.mjs`. Confirms the merge (REST API), sets the board item of each issue to done,
// prints the run id of `main` for the merge commit, and drops the sheet row with --row.
// With --worktree it removes the worktree and its branch only when nothing is lost. It closes no issue.
import { execFileSync, spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { dirname, join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setStatus } from './board.mjs'

const REPO = 'twin-digital/opus'
const RUN_WAIT_MS = 60_000
const RUN_POLL_MS = 5_000
const USAGE = 'usage: node after-merge.mjs <pr> --issue <number>... [--worktree <path>] [--row <match>]'

const defaults = () => ({
  now: () => Date.now(),
  sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
  gh: (args) =>
    execFileSync('gh', args, {
      env: { ...process.env, GH_ORG: 'twin-digital' },
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  setBoard: setStatus,
  dropRow: (match) => {
    const result = spawnSync(process.execPath, [join(import.meta.dirname, 'sheet.mjs'), 'drop', match], {
      encoding: 'utf8',
    })
    if (result.status !== 0) throw new Error(result.stderr.trim())
  },
  repoRoot: dirname(
    execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim(),
  ),
})

const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()

const parse = (argv) => {
  const [pr, ...rest] = argv
  const issues = []
  let worktree
  let row
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === '--worktree') worktree = rest[++i]
    else if (rest[i] === '--row') row = rest[++i]
    else if (rest[i] === '--issue') {
      while (i + 1 < rest.length && !rest[i + 1].startsWith('--')) issues.push(rest[++i])
    } else return undefined
  }
  const valid = /^\d+$/.test(pr ?? '') && issues.length > 0 && issues.every((issue) => /^\d+$/.test(issue))
  return valid && worktree !== '' && row !== '' ? { pr, issues, worktree, row } : undefined
}

/** Returns the reason to keep the worktree, or undefined when it can go. */
const keepReason = (path, pull, repoRoot) => {
  let real
  try {
    real = realpathSync(path)
  } catch {
    return `${path} does not exist`
  }
  if (!real.startsWith(`${join(realpathSync(repoRoot), '.claude', 'worktrees')}${sep}`)) {
    return `${path} is not under .claude/worktrees/`
  }
  try {
    if (realpathSync(git(real, 'rev-parse', '--show-toplevel')) !== real) return `${path} is not a worktree`
    if (git(real, 'status', '--porcelain') !== '') return 'it has uncommitted or untracked files'
    const head = git(real, 'rev-parse', 'HEAD')
    if (head !== pull.head.sha) return `the branch head ${head.slice(0, 8)} differs from the head of the pull request`
    if (git(real, 'rev-parse', '--abbrev-ref', 'HEAD') === 'HEAD') return 'its HEAD is detached'
  } catch (error) {
    return `git failed: ${String(error.stderr ?? error.message).split('\n')[0]}`
  }
  return undefined
}

const removeWorktree = (path, repoRoot) => {
  const real = realpathSync(path)
  const branch = git(real, 'rev-parse', '--abbrev-ref', 'HEAD')
  const head = git(real, 'rev-parse', 'HEAD')
  git(repoRoot, 'worktree', 'remove', real)
  // The old value makes the delete fail when the branch moved.
  git(repoRoot, 'update-ref', '-d', `refs/heads/${branch}`, head)
  return branch
}

/** Returns `{ output, code }`. The overrides replace the clock, gh, the board, the sheet, and the repository root. */
export const afterMerge = async (argv, overrides = {}) => {
  const options = parse(argv)
  if (!options) return { output: USAGE, code: 2 }
  const deps = { ...defaults(), ...overrides }
  const out = []
  let code = 0
  const pull = JSON.parse(deps.gh(['api', `repos/${REPO}/pulls/${options.pr}`]))
  if (pull.merged !== true) return { output: `after-merge: pull request ${options.pr} is not merged`, code: 1 }
  out.push(`pull request ${options.pr} merged ${String(pull.merge_commit_sha).slice(0, 8)}`)

  const items = JSON.parse(
    deps.gh(['project', 'item-list', '6', '--owner', 'twin-digital', '--format', 'json', '--limit', '2000']),
  ).items
  for (const issue of options.issues) {
    const item = items.find((entry) => String(entry.content?.number) === issue)
    if (!item) {
      out.push(`no board item for #${issue}`)
      code = 1
      continue
    }
    deps.setBoard(item.id, 'done')
    out.push(`#${issue} done`)
  }

  const deadline = deps.now() + RUN_WAIT_MS
  let runId
  for (;;) {
    const runs = JSON.parse(
      deps.gh([
        'run',
        'list',
        '-R',
        REPO,
        '--commit',
        pull.merge_commit_sha,
        '--branch',
        'main',
        '--workflow',
        'CI/CD',
        '--json',
        'databaseId,createdAt',
        '-L',
        '5',
      ]),
    )
    if (runs.length > 0) {
      runId = runs.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))[0].databaseId
      break
    }
    if (deps.now() >= deadline) break
    await deps.sleep(RUN_POLL_MS)
  }
  out.push(runId === undefined ? 'no run of main within 60 s' : `run ${runId}`)

  if (options.row !== undefined) {
    deps.dropRow(options.row)
    out.push(`row dropped: ${options.row}`)
  }

  if (options.worktree !== undefined) {
    const reason = keepReason(options.worktree, pull, deps.repoRoot)
    if (reason) {
      out.push(`worktree kept: ${reason}`)
      code = 1
    } else {
      out.push(`worktree removed with branch ${removeWorktree(options.worktree, deps.repoRoot)}`)
    }
  }
  return { output: out.join('\n'), code }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { output, code } = await afterMerge(process.argv.slice(2))
    console[code === 2 ? 'error' : 'log'](output)
    process.exit(code)
  } catch (error) {
    console.error(`after-merge: ${String(error.stderr ?? error.message).trim()}`)
    process.exit(1)
  }
}
