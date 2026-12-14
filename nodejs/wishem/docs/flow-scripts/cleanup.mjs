// Usage: node cleanup.mjs [--remove]
// Lists the old temporary folders of Wishem tests and the worktrees of merged pull requests. --remove removes them.
// --remove first copies the reports of a worktree to `reports/<issue>/<worktree>/` of the state folder.
// Run it from a folder of the repository. WISHEM_CLEANUP_PROC replaces /proc (tests only).
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, sep } from 'node:path'
import { agentReturn } from './agent-return.mjs'
import { openClaims } from './capacity.mjs'
import { isMain } from './main-guard.mjs'
import { STATE_DIR } from './state-dir.mjs'

const REPO = 'twin-digital/opus'
const MIN_AGE_HOURS = 2

// Each name is `<prefix>-` and the 6 characters of mkdtemp. `wishem-trial-game-` holds the copies of trial runs.
const PREFIXES = [
  'wishem-(?!trial-game-)(?:[a-z0-9]+-)*',
  'workbench-(?:[a-z0-9]+-)*',
  'art-judge-(?:[a-z0-9]+-)*',
  'driver-(?:cli|empty|session|ui|wait|wish)-',
  '(?:after-merge|agent-return|board-sync|compact-log|dispatch-check|finish-change|finish-check|logger-check)-test-',
  '(?:read-many|read-pack|resource-log|review-gate|scout|sheet|sheet-lock|sheet-event|ship|state|state-dir)-test-',
  '(?:token|triage|heavy|runner|capacity|drain-guard|drain-hook|drain-lib|drain-status|ui-times|week)-test-',
  '(?:worktree-remove-(?:test|gh)|cleanup-(?:test|gh)|flow-hook-check|check-change(?:-real)?|change-check)-',
  '(?:copy-spawn-(?:bin|copy|repo|state)|dispatch-check-(?:spawn|projects)|dispatch-store|finish-change-main)-',
  '(?:trial-world|trial-pin|construct-code|construct-packages|package-files|package-storage|code-storage)-',
  '(?:project-files|project-files-out|project-paths|project-paths-out|refs-refuse|refs-write|refs-write-check)-',
  '(?:replace-file|replace-processes|replace-races|replace-reader|storage-kill|storage-child|repair-kill|repair-model)-',
  '(?:task-storage|task-storage-outside|e2e-tasks-fixture|e2e-cleanup|e2e-project-build|fake-image-service)-',
]
const TEST_FOLDER = new RegExp(`^(?:${PREFIXES.join('|')})[A-Za-z0-9]{6}$`)

export const isTestFolder = (name) => TEST_FOLDER.test(name)

const attempt = (read, fallback) => {
  try {
    return read()
  } catch {
    return fallback
  }
}

/** Returns each process of `procRoot` with its arguments, environment, linked paths, and start time in ms. */
export const readProcesses = (procRoot = '/proc') => {
  const boot = Number(/^btime (\d+)$/m.exec(attempt(() => readFileSync(join(procRoot, 'stat'), 'utf8'), ''))?.[1])
  const list = (pid, file) => attempt(() => readFileSync(join(procRoot, pid, file), 'utf8').split('\0'), [])
  const link = (path) => attempt(() => [readlinkSync(path)], [])
  return readdirSync(procRoot)
    .filter((name) => /^\d+$/.test(name))
    .map((pid) => {
      const fds = attempt(() => readdirSync(join(procRoot, pid, 'fd')), [])
      const stat = attempt(() => readFileSync(join(procRoot, pid, 'stat'), 'utf8'), '')
      // Field 22 is the start in ticks of 10 ms after the boot. Field 2 can hold spaces.
      const ticks = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19])
      return {
        pid: Number(pid),
        args: list(pid, 'cmdline').filter(Boolean),
        env: list(pid, 'environ').filter(Boolean),
        paths: [
          ...link(join(procRoot, pid, 'cwd')),
          ...link(join(procRoot, pid, 'exe')),
          ...fds.flatMap((fd) => link(join(procRoot, pid, 'fd', fd))),
        ],
        start: Number.isFinite(boot + ticks) && stat !== '' ? boot * 1000 + ticks * 10 : undefined,
      }
    })
}

const mentions = (text, path) => {
  for (let at = text.indexOf(path); at !== -1; at = text.indexOf(path, at + 1)) {
    if (!/[A-Za-z0-9_-]/.test(text[at + path.length] ?? '')) return true
  }
  return false
}

const userOf = (processes, path) =>
  processes.find(({ args, env, paths }) => [args, env, paths].some((values) => values.some((v) => mentions(v, path))))

const isRunner = ({ args }) =>
  args.some(
    (arg) => arg === '--test' || /(?:\/vitest\/vitest\.mjs|\/\.bin\/vitest|@playwright\/test\/cli\.js)$/.test(arg),
  ) || /^node \(vitest/.test(args[0] ?? '')

/** Returns true when the folder or an entry in it changed after `since`. It follows no symbolic link. */
const changedSince = (path, since) => {
  const stat = attempt(() => lstatSync(path), undefined)
  if (stat === undefined) return false
  if (stat.mtimeMs > since) return true
  return (
    stat.isDirectory() && attempt(() => readdirSync(path), []).some((name) => changedSince(join(path, name), since))
  )
}

/** Returns `{ name, path, keep }` for each Wishem test folder of `tmpRoot`. `keep` is the reason, or undefined. */
export const sweepFolders = ({ tmpRoot, processes, now = Date.now() }) => {
  const root = realpathSync(tmpRoot)
  const runners = processes.filter((entry) => entry.start !== undefined && isRunner(entry))
  return readdirSync(root)
    .filter(isTestFolder)
    .flatMap((name) => {
      const path = join(root, name)
      const stat = attempt(() => lstatSync(path), undefined)
      if (!stat?.isDirectory() || stat.uid !== process.getuid()) return []
      const made = stat.birthtimeMs || stat.ctimeMs
      let keep
      if (changedSince(path, now - MIN_AGE_HOURS * 3_600_000)) keep = `changed less than ${MIN_AGE_HOURS} hours ago`
      else {
        const user = userOf(processes, path)
        const runner = runners.find((entry) => made >= entry.start - 1000)
        if (user) keep = 'in use by a process'
        else if (runner) keep = 'made after the start of a test runner that still runs'
      }
      return [{ name, path, keep }]
    })
}

const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()

const gh = (cwd, path) =>
  JSON.parse(
    execFileSync('gh', ['api', path], {
      cwd,
      encoding: 'utf8',
      timeout: 20_000,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GH_ORG: 'twin-digital' },
    }),
  )

// The names that the flow gives: `<issue>-<name>`, with an optional `fix-`, `flow-`, `fable-`, or `impl-`.
const FLOW_NAME = /^(?:(?:fix|flow|fable|impl)-)?\d+-[a-z0-9-]+$/

/** Returns `{ pr }` for a merged Wishem pull request of the branch, or `{ keep }` with the reason. */
const mergedPull = (root, branch) => {
  const pulls = gh(root, `repos/${REPO}/pulls?state=all&head=twin-digital:${branch}`)
  if (pulls.some((pull) => pull.state === 'open')) return { keep: 'its pull request is open' }
  const merged = pulls.filter((pull) => pull.merged_at && pull.base.ref === 'main')
  if (merged.length === 0) return { keep: 'no merged pull request into main' }
  const pr = merged.reduce((a, b) => (b.number > a.number ? b : a))
  const files = gh(root, `repos/${REPO}/pulls/${pr.number}/files?per_page=100`)
  return files.some((file) => /(^|\/)wishem\//.test(file.filename)) ?
      { pr }
    : { keep: 'its pull request changes no Wishem file' }
}

// GitHub answers the compare of a commit that it does not have with an error.
const headInPull = (root, head, pr) =>
  head === pr.head.sha ||
  attempt(() => gh(root, `repos/${REPO}/compare/${head}...${pr.head.sha}`).behind_by === 0, false)

const worktreeRemove = (root, path, pr, ...flags) => {
  const script = join(import.meta.dirname, 'worktree-remove.mjs')
  const args = [script, path, '--pr', String(pr), '--reports-copied', ...flags]
  const result = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 120_000 })
  if (result.status === 0) return undefined
  return (result.stderr || String(result.error))
    .replace(/^worktree-remove: /, '')
    .replaceAll(/\s+/g, ' ')
    .slice(0, 200)
}

/** Returns true when no report is left to copy or the copy to the state folder lost no report. */
const copyReports = (path) => {
  if (!existsSync(join(path, '.superpowers'))) return true
  // A copy must not make a new state folder.
  if (!existsSync(STATE_DIR)) return false
  const name = basename(path)
  const dest = join(STATE_DIR, 'reports', /\d+/.exec(name)[0], name)
  return attempt(() => {
    const { code, lost } = agentReturn([path, dest])
    return code === 0 && lost === 0
  }, false)
}

// The check comes first, so that a worktree that stays gets no copy.
const removal = (root, path, pr, remove) => {
  const refusal = worktreeRemove(root, path, pr, '--check')
  if (refusal !== undefined || !remove) return refusal
  return copyReports(path) ? worktreeRemove(root, path, pr) : 'the copy of its reports failed'
}

/** Returns the numbers of the issues with a running agent, or undefined when `work/state.json` or the event log cannot be read. */
const runningIssues = () =>
  attempt(() => {
    const { current } = JSON.parse(readFileSync(join(STATE_DIR, 'work', 'state.json'), 'utf8'))
    return new Set([
      ...current.filter(({ agents }) => agents.length > 0).map(({ number }) => number),
      ...openClaims(join(STATE_DIR, 'work')).map(({ issue }) => issue),
    ])
  }, undefined)

/**
 * Returns `{ path, pr, keep }` for each linked worktree. With `remove`, it removes each worktree with no `keep`.
 * `pr` is set for a worktree of a merged Wishem pull request.
 */
const sweepWorktrees = ({ cwd, processes, remove }) => {
  const root = dirname(realpathSync(git(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir')))
  const here = realpathSync(cwd)
  const folder = join(root, '.claude', 'worktrees')
  const blocks = git(root, 'worktree', 'list', '--porcelain').split('\n\n').slice(1)
  const running = runningIssues()
  return blocks.map((block) => {
    const lines = block.split('\n')
    const path = lines[0].slice('worktree '.length)
    const branch = lines.find((line) => line.startsWith('branch refs/heads/'))?.slice(18)
    if (dirname(path) !== folder || !FLOW_NAME.test(basename(path)))
      return { path, keep: 'not made by the Wishem flow' }
    if (branch === undefined) return { path, keep: 'its HEAD is detached' }
    try {
      const { pr, keep } = mergedPull(root, branch)
      if (!pr) return { path, keep }
      const user = userOf(processes, path)
      const reason =
        lines.some((line) => line === 'locked' || line.startsWith('locked ')) ? 'it is locked'
        : here === path || here.startsWith(`${path}${sep}`) ? 'it is the worktree of the current directory'
        : user ? `in use by process ${user.pid}`
        : running === undefined && existsSync(join(path, '.superpowers')) ? 'work/state.json cannot be read'
        : running?.has(Number(/\d+/.exec(basename(path))[0])) ? 'its issue has a running agent'
        : !headInPull(root, git(path, 'rev-parse', 'HEAD'), pr) ? 'its head is not in the pull request'
        : removal(root, path, pr.number, remove)
      return { path, pr: pr.number, keep: reason }
    } catch (error) {
      return { path, keep: `git or GitHub gave no answer: ${String(error.message).split('\n')[0]}` }
    }
  })
}

const counts = (values) => values.reduce((map, value) => map.set(value, (map.get(value) ?? 0) + 1), new Map())
const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`

const main = (argv) => {
  if (argv.some((arg) => arg !== '--remove')) {
    process.stderr.write('usage: node cleanup.mjs [--remove]\n')
    return 2
  }
  const remove = argv.includes('--remove')
  const processes = readProcesses(process.env.WISHEM_CLEANUP_PROC || '/proc')
  const verb = remove ? 'removed' : 'would remove'
  let code = 0

  const folders = sweepFolders({ tmpRoot: tmpdir(), processes })
  const gone = folders
    .filter(({ keep }) => keep === undefined)
    .filter(({ path }) => {
      if (!remove) return true
      try {
        rmSync(path, { recursive: true, force: true })
        return true
      } catch (error) {
        console.log(`remove failed: ${path}: ${error.message}`)
        code = 1
        return false
      }
    })
  console.log(`${verb} ${plural(gone.length, 'temporary folder')} of ${tmpdir()}`)
  const top = [...counts(gone.map(({ name }) => name.slice(0, -7)))].sort((a, b) => b[1] - a[1]).slice(0, 3)
  if (top.length > 0) console.log(`  most: ${top.map(([prefix, count]) => `${count} ${prefix}`).join(', ')}`)
  const kept = [...counts(folders.flatMap(({ keep }) => keep ?? []))].map(([reason, count]) => `${count} ${reason}`)
  if (kept.length > 0) console.log(`keep temporary folders: ${kept.join('; ')}`)
  const trees = sweepWorktrees({ cwd: process.cwd(), processes, remove })
  const done = trees.filter((tree) => tree.pr !== undefined && tree.keep === undefined)
  console.log(
    `${verb} ${plural(done.length, 'worktree')}${done.length > 0 ? `: ${done.map(({ pr }) => `#${pr}`).join(' ')}` : ''}`,
  )
  const why = (keep) =>
    keep
      .replace(/ \(.*$/, '')
      .replace(/;.*$/, '')
      .replace(/ by process \d+$/, ' by a process')
  const reasons = [...counts(trees.flatMap(({ keep }) => (keep === undefined ? [] : [why(keep)])))]
  for (const [reason, count] of reasons.slice(0, 4)) console.log(`keep ${plural(count, 'worktree')}: ${reason}`)
  if (reasons.length > 4)
    console.log(`keep ${reasons.slice(4).reduce((sum, [, count]) => sum + count, 0)} more worktrees for other reasons`)
  return code
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2))
