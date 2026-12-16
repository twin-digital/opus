// Usage: node after-merge.mjs <pr> --issue <number>... [--worktree <path> [--reports-copied]] [--row <match>]
// Run after `merge-when-green.mjs`. Confirms the merge (REST API), prints the run id of `main` for the merge commit, and drops the sheet row with --row.
// With --worktree it removes the worktree and its branch only when nothing is lost. It closes no issue.
// The head of the worktree is the head of the pull request or an ancestor of it.
// `git worktree remove` deletes ignored files: a file in .superpowers/ blocks the removal until --reports-copied.
// The last step runs `break-test-issue.mjs --change --pr <pr>`. The step runs also when an earlier step fails. A failure of that step does not stop or undo the other steps. It gives exit code 1.
// With --worktree it writes one `worktree-removed` work event for each issue when it removes the worktree (a fault of the write is ignored).
// Copy check: after the argument check it compares its own folder with origin/main (copy-check.mjs). For an old copy it
// refreshes flow-main and runs `after-merge.mjs` of the new copy with the same arguments (self-refresh.mjs).
// When the refresh fails or the check cannot decide, it prints `after-merge: NOT run: <reason>` (exit 1) and does nothing else.
// A rerun is safe: a dropped row and a removed worktree are reported and skipped.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, lstatSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { checkCopy, reasonOf } from './copy-check.mjs'
import { isMain } from './main-guard.mjs'
import { execGh } from './rate-limit.mjs'
import { selfRefresh } from './self-refresh.mjs'
import { appendEvent } from './work-events.mjs'
import { STATE_DIR } from './state-dir.mjs'

const REPO = 'twin-digital/opus'
const RUN_WAIT_MS = 60_000
const RUN_POLL_MS = 5_000
const USAGE =
  'usage: node after-merge.mjs <pr> --issue <number>... [--worktree <path> [--reports-copied]] [--row <match>]'
const MAX_NAMED = 3
const BREAK_TEST_TIMEOUT_MS = 90_000

/** Runs `break-test-issue.mjs --change --pr <pr>`. Returns `{ output, code }`. A child that a signal killed gives code 1. */
export const runBreakTest = (pr, spawn = spawnSync) => {
  const result = spawn(process.execPath, [join(import.meta.dirname, 'break-test-issue.mjs'), '--change', '--pr', pr], {
    encoding: 'utf8',
    timeout: BREAK_TEST_TIMEOUT_MS,
  })
  if (result.error) throw result.error
  const output = `${result.stdout}${result.stderr}`.trim()
  if (result.status === null)
    return { output: `${output}\nthe child ended with the signal ${result.signal}`.trim(), code: 1 }
  return { output, code: result.status }
}

export const defaults = () => ({
  copyCheck: () => checkCopy(import.meta.dirname),
  selfRefresh: (argv) => selfRefresh('after-merge.mjs', argv),
  now: () => Date.now(),
  sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
  gh: (args) =>
    execGh(args, {
      env: { ...process.env, GH_ORG: 'twin-digital' },
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  dropRow: (match) => {
    const result = spawnSync(process.execPath, [join(import.meta.dirname, 'sheet.mjs'), 'drop', match], {
      encoding: 'utf8',
    })
    if (result.status !== 0) throw new Error(result.stderr.trim())
  },
  breakTest: (pr) => runBreakTest(pr),
  event: (fields) => appendEvent(STATE_DIR, fields),
  cwd: () => process.cwd(),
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
  let reportsCopied = false
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === '--worktree') worktree = rest[++i]
    else if (rest[i] === '--row') row = rest[++i]
    else if (rest[i] === '--reports-copied') reportsCopied = true
    else if (rest[i] === '--issue') {
      while (i + 1 < rest.length && !rest[i + 1].startsWith('--')) issues.push(rest[++i])
    } else return undefined
  }
  const valid = /^\d+$/.test(pr ?? '') && issues.length > 0 && issues.every((issue) => /^\d+$/.test(issue))
  return valid && worktree !== '' && row !== '' ? { pr, issues, worktree, row, reportsCopied } : undefined
}

const filesUnder = (folder) => {
  const found = []
  const walk = (dir) => {
    let entries
    try {
      entries = readdirSync(dir)
    } catch {
      return
    }
    for (const name of entries.toSorted()) {
      const full = join(dir, name)
      if (lstatSync(full).isDirectory()) walk(full)
      else found.push(relative(folder, full))
    }
  }
  walk(folder)
  return found
}

const worktreeEntries = (repoRoot) =>
  git(repoRoot, 'worktree', 'list', '--porcelain')
    .split('\n\n')
    .map((block) => {
      const lines = block.split('\n')
      const path = lines.find((line) => line.startsWith('worktree '))?.slice(9)
      return {
        path: path === undefined ? undefined : realpathSync(path),
        branch: lines.find((line) => line.startsWith('branch refs/heads/'))?.slice(18),
        locked: lines.some((line) => line === 'locked' || line.startsWith('locked ')),
      }
    })

const defaultBranch = (repoRoot) => {
  try {
    return git(repoRoot, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD').replace(/^origin\//, '')
  } catch {
    return undefined
  }
}

const worktreesFolder = (repoRoot) => join(realpathSync(repoRoot), '.claude', 'worktrees')

/** Returns true when the head is an ancestor of the head of the pull request (compare API, `behind_by` 0). */
const isAncestor = (head, pull, gh) => {
  try {
    return JSON.parse(gh(['api', `repos/${REPO}/compare/${head}...${pull.head.sha}`])).behind_by === 0
  } catch {
    return false
  }
}

/** Returns the reason to keep the worktree, or undefined when it can go. */
const keepReason = (path, pull, repoRoot, cwd, reportsCopied, gh) => {
  let real
  try {
    real = realpathSync(path)
  } catch {
    return `${path} does not exist`
  }
  if (!real.startsWith(`${worktreesFolder(repoRoot)}${sep}`)) {
    return `${path} is not under .claude/worktrees/`
  }
  try {
    if (realpathSync(git(real, 'rev-parse', '--show-toplevel')) !== real) return `${path} is not a worktree`
    const here = realpathSync(cwd)
    if (here === real || here.startsWith(`${real}${sep}`)) return 'it is the worktree of the current directory'
    const own = worktreeEntries(repoRoot).find((entry) => entry.path === real)
    if (own?.locked) return 'it is locked'
    if (git(real, 'status', '--porcelain') !== '') return 'it has uncommitted or untracked files'
    const head = git(real, 'rev-parse', 'HEAD')
    if (head !== pull.head.sha && !isAncestor(head, pull, gh)) {
      return `the branch head ${head.slice(0, 8)} differs from the head of the pull request and is not an ancestor of it`
    }
    const branch = git(real, 'rev-parse', '--abbrev-ref', 'HEAD')
    if (branch === 'HEAD') return 'its HEAD is detached'
    if (branch === 'main' || branch === defaultBranch(repoRoot)) return `branch ${branch} is the default branch`
    if (worktreeEntries(repoRoot).some((entry) => entry.branch === branch && entry.path !== real)) {
      return `branch ${branch} is in use by another worktree`
    }
    const reports = reportsCopied ? [] : filesUnder(join(real, '.superpowers'))
    if (reports.length > 0) {
      const named = reports.slice(0, MAX_NAMED).join(', ')
      const more = reports.length > MAX_NAMED ? ` and ${reports.length - MAX_NAMED} more` : ''
      return `.superpowers/ holds ${reports.length} file(s) that the removal deletes: ${named}${more}; run agent-return.mjs, then use --reports-copied`
    }
  } catch (error) {
    return `git failed: ${String(error.stderr ?? error.message).split('\n')[0]}`
  }
  return undefined
}

/** Removes the worktree and the branch. Returns the output line and the exit code. */
const removeWorktree = (path, repoRoot, beforeBranchDelete) => {
  const real = realpathSync(path)
  const branch = git(real, 'rev-parse', '--abbrev-ref', 'HEAD')
  const head = git(real, 'rev-parse', 'HEAD')
  git(repoRoot, 'worktree', 'remove', real)
  beforeBranchDelete?.()
  try {
    // The old value makes the delete fail when the branch moved.
    git(repoRoot, 'update-ref', '-d', `refs/heads/${branch}`, head)
  } catch {
    return { line: `worktree removed; branch ${branch} kept: it moved or the delete failed`, code: 1 }
  }
  try {
    git(repoRoot, 'config', '--remove-section', `branch.${branch}`)
  } catch {
    // No config section for the branch.
  }
  return { line: `worktree removed with branch ${branch}`, code: 0 }
}

/** Returns `{ output, code }`. The overrides replace the clock, gh, the sheet, and the repository root. */
export const afterMerge = async (argv, overrides = {}) => {
  const options = parse(argv)
  if (!options) return { output: USAGE, code: 2 }
  const deps = { ...defaults(), ...overrides }
  const copy = deps.copyCheck()
  if (copy.state !== 'current') {
    const { result, failed } = copy.state === 'old' ? await deps.selfRefresh(argv) : {}
    if (result) return result
    return { output: `after-merge: NOT run: ${reasonOf(copy)}${failed ? `; ${failed}` : ''}`, code: 1 }
  }
  const out = []
  let code = 0
  const pull = JSON.parse(deps.gh(['api', `repos/${REPO}/pulls/${options.pr}`]))
  if (pull.merged !== true) return { output: `after-merge: pull request ${options.pr} is not merged`, code: 1 }
  out.push(`pull request ${options.pr} merged ${String(pull.merge_commit_sha).slice(0, 8)}`)

  try {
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
      try {
        deps.dropRow(options.row)
        out.push(`row dropped: ${options.row}`)
      } catch (error) {
        const message = String(error.message).replaceAll(/\s+/g, ' ')
        if (/\b0 rows contain/.test(message)) out.push(`row already dropped: ${options.row}`)
        else {
          out.push(`row not dropped: ${message}`)
          code = 1
        }
      }
    }

    if (options.worktree !== undefined) {
      const missing = !existsSync(options.worktree)
      if (missing && resolve(options.worktree).startsWith(`${worktreesFolder(deps.repoRoot)}${sep}`)) {
        out.push('worktree already removed')
      } else {
        const reason = keepReason(options.worktree, pull, deps.repoRoot, deps.cwd(), options.reportsCopied, deps.gh)
        if (reason) {
          out.push(`worktree kept: ${reason}`)
          code = 1
        } else {
          const result = removeWorktree(options.worktree, deps.repoRoot, deps.beforeBranchDelete)
          out.push(result.line)
          for (const issue of options.issues) {
            try {
              deps.event({ ev: 'worktree-removed', issue: Number(issue), pr: Number(options.pr), by: 'after-merge' })
            } catch {}
          }
          code = Math.max(code, result.code)
        }
      }
    }
  } catch (error) {
    out.push(
      `after-merge failed: ${String(error.stderr ?? error.message)
        .replaceAll(/\s+/g, ' ')
        .trim()}`,
    )
    code = 1
  }

  try {
    const step = deps.breakTest(options.pr)
    const lines = step.output.split('\n').filter((line) => line !== '')
    if (step.code === 0) out.push(...lines.map((line) => `break-test: ${line}`))
    else {
      out.push('break-test step failed', ...lines.map((line) => `  ${line}`))
      code = 1
    }
  } catch (error) {
    out.push(
      `break-test step failed: ${String(error.stderr ?? error.message)
        .replaceAll(/\s+/g, ' ')
        .trim()}`,
    )
    code = 1
  }
  return { output: out.join('\n'), code }
}

if (isMain(import.meta.url)) {
  try {
    const { output, code } = await afterMerge(process.argv.slice(2))
    if (output !== '') console[code === 2 ? 'error' : 'log'](output)
    process.exit(code)
  } catch (error) {
    console.error(`after-merge: ${String(error.stderr ?? error.message).trim()}`)
    process.exit(1)
  }
}
