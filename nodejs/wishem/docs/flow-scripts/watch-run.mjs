// Usage: import { watchRun } from './watch-run.mjs'
// Waits until a CI run ends. For a run that failed, it saves the log of each failed job, as ci-log.mjs does.
// Imported by land.mjs for the run of `main` after a merge.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { failureLines, isFailedJob } from './failure-lines.mjs'
import { execGh } from './rate-limit.mjs'
import { STATE_DIR } from './state-dir.mjs'

const REPO = 'twin-digital/opus'
const POLL_MS = 60_000
const POLLS = 90
const MAX_LINES = 30

const defaults = () => ({
  gh: (args) =>
    execGh(args, {
      env: { ...process.env, GH_ORG: 'twin-digital' },
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
  write: (dir, name, text) => {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, name), text)
  },
  dir: (run) => join(STATE_DIR, 'land', 'ci', String(run)),
  polls: POLLS,
})

/**
 * Returns `{ state, jobs, lines }`. `state` is `green`, `cancelled`, `failed`, or `not finished` (the poll limit).
 * For `failed`, `jobs` holds the names of the failed jobs, or the conclusion of the run when no job failed.
 * `dir` is the folder of the saved logs, and `lines` holds the failure lines of each log.
 * The overrides replace gh, the sleep, the file write, the folder, and the poll limit.
 */
export const watchRun = async (run, overrides = {}) => {
  const deps = { ...defaults(), ...overrides }
  let info
  for (let poll = 1; poll <= deps.polls; poll += 1) {
    try {
      info = JSON.parse(deps.gh(['api', `repos/${REPO}/actions/runs/${run}`]))
    } catch {
      info = undefined
    }
    if (info?.status === 'completed') break
    if (poll < deps.polls) await deps.sleep(POLL_MS)
  }
  if (info?.status !== 'completed') return { state: 'not finished', jobs: [], lines: [] }
  if (info.conclusion === 'success') return { state: 'green', jobs: [], lines: [] }
  if (info.conclusion === 'cancelled') return { state: 'cancelled', jobs: [], lines: [] }
  const { jobs } = JSON.parse(deps.gh(['api', `repos/${REPO}/actions/runs/${run}/jobs?per_page=100`]))
  const failed = jobs.filter(isFailedJob)
  if (failed.length === 0) return { state: 'failed', jobs: [String(info.conclusion)], lines: [] }
  const dir = deps.dir(run)
  const lines = []
  for (const job of failed) {
    let log
    try {
      log = deps.gh(['run', 'view', String(run), '--job', String(job.id), '--log-failed', '-R', REPO])
    } catch (error) {
      log = `${error.stdout ?? ''}${error.stderr ?? ''}`
    }
    const name = `${job.name.replaceAll(/[^\w.-]+/g, '_')}.log`
    deps.write(dir, name, log)
    const found = failureLines(log, MAX_LINES)
    lines.push(`--- ${job.name} (${join(dir, name)})`, ...(found.length === 0 ? ['no failure lines'] : found))
  }
  return { state: 'failed', jobs: failed.map((job) => job.name), dir, lines }
}
