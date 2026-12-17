// Usage: node review-gate.mjs <change> --receipt <receipt file> [--guide <result file>]
//        node review-gate.mjs <change> --fast [--guide <result file>]
// <change> is the folder name of the OpenSpec change. A direct fix with no OpenSpec change gives <issue>-fix or the issue number.
// The mechanical gate before the final review of a change. Run it from the root of the worktree of the change.
// It prints PASS, FAIL, or SKIP for each check, and `GATE pass` (exit 0) or `GATE fail: <n> checks` (exit 1) last.
// tasks: each box of tasks.md is checked. SKIP when the folder does not exist, no folder openspec/changes/<issue>-*
//   exists, and the branch changes no file of openspec/changes/ (a direct fix). Also SKIP for <issue>-fix with no
//   folder openspec/changes/<issue>-*.
// changesets: the new changesets name each package with a changed file that is not `.md`, and each package that depends on
//   one. A package with only changed `.md` files needs one new changeset (an empty one counts), as in `changeset status`.
//   Each name in a new changeset is a package of the workspace.
// receipt: `check-change.mjs verify <receipt> --need build,typecheck,lint,test,ui` gives a valid receipt for the whole change.
// guide: the result file (default .superpowers/guide-run.txt) has `Commit: <sha>` and one line `Step <n>: <result>` for each
//   numbered step of "The test guide" of design.md. The result is `pass`, `changed`, or `fail`, then fields split by `|`.
//   Each `pass` and `changed` line has the field `proof: <path>` of a file that exists and is not empty (the path is absolute,
//   or relative to the root of the worktree). No step failed. The commit is HEAD, or an ancestor with only changes in
//   openspec/ and .changeset/ after it.
// git status: the worktree is clean.
// It writes the result as the gate record `reports/<number of the change>/gate.json` of the state folder: the change, the
// head commit, `pass` or `fail`, the number of failed checks, the time, and the worktree. The file holds the newest record.
// The dispatch hook reads it for the gate G1.
// --fast: the checks that need no receipt (tasks, changesets, guide, git status), to run before the test parts. The last
// line is `FAST pass` (exit 0) or `FAST fail: <n> checks` (exit 1). It writes no gate record.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isMain } from './main-guard.mjs'
import { changedPackages, discoverPackages, withDependents } from './check-change.mjs'
import { gateRecordFile } from './gates.mjs'

const NEED = 'build,typecheck,lint,test,ui'
const DEFAULT_GUIDE = '.superpowers/guide-run.txt'
const USAGE = 'usage: node review-gate.mjs <change> (--receipt <receipt file> | --fast) [--guide <result file>]'
const TEXT_ONLY = [/^openspec\//, /^\.changeset\//]
const lines = (text) => text.split('\n').filter((line) => line !== '')

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
/** Writes a gate record as the gate record file of its change, through a temporary file and a rename. */
export const writeRecord = (record, file = gateRecordFile(record.change)) => {
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.tmp-${process.pid}`
  writeFileSync(temp, `${JSON.stringify(record, null, 2)}\n`)
  renameSync(temp, file)
}

/** Returns the size in bytes of a regular file, or undefined when the path is not a regular file. */
export const fileSize = (path) => {
  const stat = statSync(path, { throwIfNoEntry: false })
  return stat?.isFile() ? stat.size : undefined
}

const defaults = () => ({
  now: () => new Date().toISOString(),
  worktree: () => process.cwd(),
  record: writeRecord,
  changes: () =>
    existsSync('openspec/changes') ?
      readdirSync('openspec/changes', { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    : [],
  read: (path) => (existsSync(path) ? readFileSync(path, 'utf8') : undefined),
  size: fileSize,
  head: () => git('rev-parse', 'HEAD').trim(),
  status: () => git('status', '--porcelain'),
  changed: () => lines(git('diff', '--name-only', 'origin/main...HEAD')),
  added: () => lines(git('diff', '--name-only', '--diff-filter=A', 'origin/main...HEAD', '--', '.changeset')),
  changedSince: (commit) => lines(git('diff', '--name-only', commit, 'HEAD')),
  isAncestor: (commit) => spawnSync('git', ['merge-base', '--is-ancestor', commit, 'HEAD']).status === 0,
  packages: () => discoverPackages(process.cwd()),
  verify: (receipt, need) => {
    const result = spawnSync(
      process.execPath,
      [join(import.meta.dirname, 'check-change.mjs'), 'verify', receipt, '--need', need],
      { encoding: 'utf8' },
    )
    return { code: result.status ?? 1, out: `${result.stdout ?? ''}${result.stderr ?? ''}`.trim() }
  },
})

const checkTasks = (io, change) => {
  const path = `openspec/changes/${change}/tasks.md`
  const text = io.read(path)
  if (text === undefined) return `no ${path}`
  const open = text.split('\n').filter((line) => /^\s*- \[ \]/.test(line))
  if (open.length === 0) return undefined
  const first = open[0].replace(/^\s*- \[ \]\s*/, '').slice(0, 80)
  return `${open.length} ${open.length === 1 ? 'box' : 'boxes'} not checked, first: ${first}`
}

/** Returns the package names in the front matter of a changeset. */
const namesOf = (text) => {
  const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? ''
  return lines(front)
    .map((line) => /^\s*['"]?([^'":\s]+)['"]?\s*:/.exec(line)?.[1])
    .filter((name) => name !== undefined)
}

const checkChangesets = (io) => {
  const packages = io.packages()
  const touched = changedPackages(
    packages,
    io.changed().filter((file) => !file.endsWith('.md')),
  )
  const docs = changedPackages(packages, io.changed()).filter((name) => !touched.includes(name))
  const known = new Set([...packages.values()].map((pkg) => pkg.name))
  const named = new Set()
  const unknown = []
  const sets = io.added().filter((entry) => entry.endsWith('.md') && !entry.endsWith('README.md'))
  for (const file of sets) {
    const names = namesOf(io.read(file) ?? '')
    for (const name of names) named.add(name)
    const bad = names.filter((name) => !known.has(name))
    if (bad.length > 0) unknown.push(`${file} names ${bad.join(', ')}, not in the workspace`)
  }
  const missing = withDependents(packages, touched)
    .filter((name) => !named.has(name))
    .map((name) => `${name} (${touched.includes(name) ? 'touched' : 'dependent'})`)
  const problems = [
    ...unknown,
    ...(missing.length === 0 ? [] : [`no changeset names ${missing.join(', ')}`]),
    ...(docs.length > 0 && sets.length === 0 ? [`no changeset for ${docs.join(', ')} (.md only)`] : []),
  ]
  return problems.length === 0 ? undefined : problems.join('; ')
}

const checkReceipt = (io, receipt) => {
  const { code, out } = io.verify(receipt, NEED)
  if (code === 3) return { note: 'not needed' }
  const narrowed = lines(out).find((line) => line.startsWith('NARROWED') && /--packages|--base/.test(line))
  if (code !== 0 || narrowed)
    return { problem: narrowed ?? lines(out)[0] ?? `check-change verify gave exit code ${code}` }
  return {}
}

/** Returns the numbers of the numbered steps of the section "The test guide". */
const guideSteps = (design) => {
  const all = design.split('\n')
  const start = all.findIndex((line) => /^#{1,6}\s+The test guide\s*$/i.test(line))
  if (start === -1) return []
  const level = /^#+/.exec(all[start])[0].length
  const steps = []
  for (const line of all.slice(start + 1)) {
    const heading = /^(#+)\s/.exec(line)
    if (heading && heading[1].length <= level) break
    const step = /^(\d+)\.\s/.exec(line)?.[1]
    if (step !== undefined && !steps.includes(Number(step))) steps.push(Number(step))
  }
  return steps
}

const checkGuide = (io, change, path) => {
  const steps = guideSteps(io.read(`openspec/changes/${change}/design.md`) ?? '')
  if (steps.length === 0) return { skip: 'design.md has no numbered step in "The test guide"' }
  const text = io.read(path)
  if (text === undefined) return { problem: `no ${path}` }
  const commit = /^Commit:\s*([0-9a-f]{40})\s*$/m.exec(text)?.[1]
  if (commit === undefined) return { problem: 'no line "Commit: <sha>"' }
  if (commit !== io.head()) {
    const short = commit.slice(0, 8)
    if (!io.isAncestor(commit)) return { problem: `the run is of ${short}, which is not an ancestor of HEAD` }
    const code = io.changedSince(commit).filter((file) => !TEXT_ONLY.some((pattern) => pattern.test(file)))
    if (code.length > 0) return { problem: `the run is of ${short}, and ${code[0]} changed after it` }
  }
  const results = new Map()
  for (const line of text.split('\n')) {
    const found = /^Step (\d+):\s*(pass|changed|fail)\b\s*(.*)$/.exec(line)
    if (!found) continue
    const fields = found[3].split('|').map((field) => field.trim())
    const proof = fields
      .find((field) => field.startsWith('proof:'))
      ?.slice('proof:'.length)
      .trim()
    results.set(Number(found[1]), { result: found[2], note: found[3], proof })
  }
  for (const step of steps) {
    const entry = results.get(step)
    if (entry === undefined) return { problem: `no result line for step ${step}` }
    if (entry.result === 'fail') return { problem: `step ${step} failed ${entry.note}`.trim() }
    if (!entry.proof) return { problem: `step ${step} has no proof` }
    const size = io.size(entry.proof)
    if (size === undefined) return { problem: `step ${step} proof ${entry.proof} does not exist` }
    if (size === 0) return { problem: `step ${step} proof ${entry.proof} is empty` }
  }
  const changed = steps.filter((step) => results.get(step).result === 'changed').length
  return { note: `${steps.length} steps, ${changed} changed` }
}

/** Returns `{ output, code }`. The overrides replace the file reads, git, the packages, the verify call, and the gate record. */
export const gate = (argv, overrides = {}) => {
  const [change, ...args] = argv
  const fast = args.includes('--fast')
  const rest = fast ? args.toSpliced(args.indexOf('--fast'), 1) : args
  const option = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined)
  const receipt = option('--receipt')
  const names = fast ? ['--guide'] : ['--receipt', '--guide']
  const known = rest.every((arg, index) => names.includes(index % 2 === 0 ? arg : rest[index - 1]))
  if (!change || change.startsWith('--') || (!fast && !receipt) || !known || rest.length % 2 !== 0)
    return { output: USAGE, code: 2 }
  const io = { ...defaults(), ...overrides }
  const out = []
  let failed = 0
  const report = (name, { problem, skip, note } = {}) => {
    if (problem !== undefined) {
      failed += 1
      out.push(`FAIL ${name}: ${problem}`)
    } else if (skip !== undefined) out.push(`SKIP ${name}: ${skip}`)
    else out.push(note === undefined ? `PASS ${name}` : `PASS ${name}: ${note}`)
  }
  const folders = io.changes()
  const issue = /^(\d+)(?:-|$)/.exec(change)?.[1]
  const isFix = /^\d+-fix$/.test(change)
  const sibling = issue === undefined ? undefined : folders.find((name) => name.startsWith(`${issue}-`))
  if (folders.includes(change)) report('tasks', { problem: checkTasks(io, change) })
  else if (isFix && sibling === undefined) report('tasks', { skip: 'no OpenSpec change' })
  else if (
    sibling === undefined &&
    issue !== undefined &&
    !io.changed().some((path) => path.startsWith('openspec/changes/'))
  )
    report('tasks', { skip: 'no OpenSpec change' })
  else
    report('tasks', {
      problem:
        sibling === undefined ?
          `no folder openspec/changes/${change}`
        : `no folder openspec/changes/${change}; the change is ${sibling}`,
    })
  report('changesets', { problem: checkChangesets(io) })
  if (!fast) report('receipt', checkReceipt(io, receipt))
  report('guide', checkGuide(io, change, option('--guide') ?? DEFAULT_GUIDE))
  const dirty = lines(io.status())
  report('git status', { problem: dirty.length === 0 ? undefined : `${dirty.length} files not committed` })
  const verdict = (word) => {
    out.push(failed === 0 ? `${word} pass` : `${word} fail: ${failed} ${failed === 1 ? 'check' : 'checks'}`)
    return { output: out.join('\n'), code: failed === 0 ? 0 : 1 }
  }
  if (fast) return verdict('FAST')
  try {
    io.record({
      change,
      commit: io.head(),
      result: failed === 0 ? 'pass' : 'fail',
      failed,
      at: io.now(),
      worktree: io.worktree(),
    })
  } catch (error) {
    const why = (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, ' ')
    out.push(`NOTE gate record not written: ${why}`)
  }
  return verdict('GATE')
}

if (isMain(import.meta.url)) {
  const { output, code } = gate(process.argv.slice(2))
  console[code === 2 ? 'error' : 'log'](output)
  process.exit(code)
}
