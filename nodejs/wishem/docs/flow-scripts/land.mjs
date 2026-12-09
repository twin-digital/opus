// Usage: node land.mjs <pr> (--issue <number>... | --no-issue) [--worktree <path> [--reports-copied]] [--row <match>]
// Run it in the background, one time for each pull request that is ready. It does `merge-when-green.mjs <pr>`,
// then `after-merge.mjs` with the same arguments (board, run of `main`, sheet row, worktree, break-test issues).
// Then it waits until the run of `main` ends.
// It prints one line: `LAND <pr> merged[; rerun <n>: <checks>]; after-merge ok; run <id> <green|cancelled>; log <path>` (exit 0), or a line
// with `NOT merged`, `after-merge FAILED`, `run <id> FAILED: <jobs>; ci log <folder>`, `run <id> not finished`, or
// `run <id> watch failed: <error>`, or `FAILED: <error>` for an unexpected error (exit 1).
// Each give-up path ends with exit code 1 and this one line. The full output is in /workspace/.agent/wishem/land/<pr>.log.
// The folder /workspace/.agent/wishem/land/ci/<run>/ holds the log of each failed job of the run of `main`.
// --no-issue: the pull request has no issue with a board item. Only the merge runs.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterMerge } from './after-merge.mjs'
import { mergeWhenGreen } from './merge-when-green.mjs'
import { STATE_DIR } from './state-dir.mjs'
import { watchRun } from './watch-run.mjs'

const USAGE =
  'usage: node land.mjs <pr> (--issue <number>... | --no-issue) [--worktree <path> [--reports-copied]] [--row <match>]'
const FAILED_STEP =
  /^(no board item|row not dropped|worktree kept|worktree removed; branch|after-merge failed|after-merge:|break-test step failed|no run of main)/
const oneLine = (text) => text.replaceAll(/\s+/g, ' ').trim()

const defaults = () => ({
  merge: mergeWhenGreen,
  after: afterMerge,
  watch: watchRun,
  logPath: (pr) => join(STATE_DIR, 'land', `${pr}.log`),
  writeLog: (pr, text) => {
    mkdirSync(join(STATE_DIR, 'land'), { recursive: true })
    writeFileSync(join(STATE_DIR, 'land', `${pr}.log`), text)
  },
})

// Returns `{ text, ok }` for the run of `main`: the part of the output line, and false when the run is a failure.
const watchMain = async (run, deps, log) => {
  let result
  try {
    result = await deps.watch(run)
  } catch (error) {
    result = { state: 'watch failed', jobs: [oneLine(String(error?.stderr ?? error?.message ?? error))], lines: [] }
  }
  log.push(`run ${run} ${result.state}`, ...(Array.isArray(result.lines) ? result.lines : []))
  if (result.state === 'green' || result.state === 'cancelled')
    return { text: `; run ${run} ${result.state}`, ok: true }
  if (result.state === 'not finished') return { text: `; run ${run} not finished`, ok: false }
  const jobs = Array.isArray(result.jobs) ? result.jobs : []
  const where = result.dir === undefined ? '' : `; ci log ${result.dir}`
  const state = result.state === 'failed' ? 'FAILED' : result.state
  return { text: `; run ${run} ${state}${jobs.length > 0 ? `: ${jobs.join(', ')}` : ''}${where}`, ok: false }
}

/**
 * Returns `{ output, code }` with one output line.
 * The overrides replace the merge, the steps after it, the watch of the run of `main`, and the log.
 */
export const land = async (argv, overrides = {}) => {
  try {
    return await landSteps(argv, overrides)
  } catch (error) {
    const pr = argv[0] ?? '?'
    return { output: `LAND ${pr} FAILED: ${oneLine(String(error?.stderr ?? error?.message ?? error))}`, code: 1 }
  }
}

const landSteps = async (argv, overrides) => {
  const deps = { ...defaults(), ...overrides }
  const [pr, ...rest] = argv
  const noIssue = rest.length === 1 && rest[0] === '--no-issue'
  if (!/^\d+$/.test(pr ?? '') || (!noIssue && !/^\d+$/.test(rest[rest.indexOf('--issue') + 1] ?? ''))) {
    return { output: USAGE, code: 2 }
  }
  if (!noIssue && rest.indexOf('--issue') === -1) return { output: USAGE, code: 2 }
  const log = []
  const finish = (text, code) => {
    deps.writeLog(pr, `${log.join('\n')}\n`)
    return { output: `LAND ${pr} ${text}; log ${deps.logPath(pr)}`, code }
  }
  let merged = false
  try {
    merged = await deps.merge(pr, { log: (line) => log.push(line) })
  } catch (error) {
    log.push(`merge-when-green failed: ${oneLine(String(error?.stderr ?? error?.message ?? error))}`)
  }
  log.push(`${pr} merged=${merged}`)
  const reruns = log.filter((line) => line.startsWith('rerun of the failed jobs of run '))
  const names = reruns.map((line) => line.replace(/^rerun of the failed jobs of run \d+: /, '')).join(', ')
  const rerun = reruns.length === 0 ? '' : `; rerun ${reruns.length}: ${names}`
  if (!merged) return finish(`NOT merged${rerun}: ${log.slice(-3, -1).map(oneLine).join(' | ')}`, 1)
  if (noIssue) return finish(`merged${rerun}; no issue: after-merge not run`, 0)
  let after
  try {
    after = await deps.after(argv)
  } catch (error) {
    after = { output: `after-merge: ${oneLine(String(error?.stderr ?? error?.message ?? error))}`, code: 1 }
  }
  const lines = after.output.split('\n').filter((line) => line !== '')
  log.push(...lines)
  const run = lines.find((line) => /^run \d+$/.test(line))?.slice(4)
  const main = run === undefined ? { text: '', ok: true } : await watchMain(run, deps, log)
  const tail = main.text
  if (after.code === 0) return finish(`merged${rerun}; after-merge ok${tail}`, main.ok ? 0 : 1)
  const failed = lines.filter((line) => FAILED_STEP.test(line)).map((line) => line.replace(/^after-merge: /, ''))
  const why = failed.length > 0 ? failed.join(' | ') : `exit code ${after.code}`
  return finish(`merged${rerun}; after-merge FAILED: ${why}${tail}`, 1)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output, code } = await land(process.argv.slice(2))
  console[code === 2 ? 'error' : 'log'](output)
  process.exit(code)
}
