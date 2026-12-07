// Usage: node land.mjs <pr> (--issue <number>... | --no-issue) [--worktree <path> [--reports-copied]] [--row <match>]
// Run it in the background, one time for each pull request that is ready. It does `merge-when-green.mjs <pr>`,
// then `after-merge.mjs` with the same arguments (board, run of `main`, sheet row, worktree, break-test issues).
// It prints one line: `LAND <pr> merged[; rerun <n>: <checks>]; after-merge ok; run <id>; log <path>` (exit 0), or a line with
// `NOT merged` or `after-merge FAILED` (exit 1). The full output is in /workspace/.agent/wishem/land/<pr>.log.
// --no-issue: the pull request has no issue with a board item. Only the merge runs.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterMerge } from './after-merge.mjs'
import { mergeWhenGreen } from './merge-when-green.mjs'
import { STATE_DIR } from './state-dir.mjs'

const USAGE =
  'usage: node land.mjs <pr> (--issue <number>... | --no-issue) [--worktree <path> [--reports-copied]] [--row <match>]'
const FAILED_STEP =
  /^(no board item|row not dropped|worktree kept|worktree removed; branch|after-merge failed|after-merge:|break-test step failed|no run of main)/
const oneLine = (text) => text.replaceAll(/\s+/g, ' ').trim()

const defaults = () => ({
  merge: mergeWhenGreen,
  after: afterMerge,
  logPath: (pr) => join(STATE_DIR, 'land', `${pr}.log`),
  writeLog: (pr, text) => {
    mkdirSync(join(STATE_DIR, 'land'), { recursive: true })
    writeFileSync(join(STATE_DIR, 'land', `${pr}.log`), text)
  },
})

/** Returns `{ output, code }` with one output line. The overrides replace the merge, the steps after it, and the log. */
export const land = async (argv, overrides = {}) => {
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
    log.push(`merge-when-green failed: ${oneLine(String(error.stderr ?? error.message))}`)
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
    after = { output: `after-merge: ${oneLine(String(error.stderr ?? error.message))}`, code: 1 }
  }
  const lines = after.output.split('\n').filter((line) => line !== '')
  log.push(...lines)
  const run = lines.find((line) => /^run \d+$/.test(line))
  const tail = run === undefined ? '' : `; ${run}`
  if (after.code === 0) return finish(`merged${rerun}; after-merge ok${tail}`, 0)
  const failed = lines.filter((line) => FAILED_STEP.test(line)).map((line) => line.replace(/^after-merge: /, ''))
  const why = failed.length > 0 ? failed.join(' | ') : `exit code ${after.code}`
  return finish(`merged${rerun}; after-merge FAILED: ${why}${tail}`, 1)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output, code } = await land(process.argv.slice(2))
  console[code === 2 ? 'error' : 'log'](output)
  process.exit(code)
}
