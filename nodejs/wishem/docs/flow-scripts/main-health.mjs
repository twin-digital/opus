// Usage: node main-health.mjs [--slots <n>]
// Prints the state of `main` and the slot split of the owner rule of 2026-12-07:
//   `MAIN <stable|unstable|broken>: <f> of the last <n> runs failed; CI Stability slots: <text>; feature slots: <text>`
// It reads the finished push runs of ci.yaml on `main` (REST) that were created at or after CLEAN_SLATE.
// Only `success` and `failure` count. A failure counts only when a check job failed: a job whose name does not start with `publish` or `deploy`.
// A run with a rerun counts by the jobs of its attempt 1.
// stable: 0 to 2 of the newest 10 failed. unstable: 3 to 5. broken: 6 or more, or the same test failed in the newest 3 runs.
// Exit code: 0 stable, 1 unstable or broken, 2 when a read fails.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { stripAnsi } from './failure-lines.mjs'

/** The time of the owner decision. Runs that were created before it do not count. */
export const CLEAN_SLATE = '2026-12-07T15:21:25Z'
export const WINDOW = 10
const ROW = 3
const REPO = 'repos/twin-digital/opus'
const NOT_A_CHECK = /^(publish|deploy)\b/i
const VITEST_FAIL = /\bFAIL\s+(\S+\.(?:test|spec)\.[cm]?[jt]sx?\s+>\s+.+)$/
// The numbered failure header of the Playwright list reporter: `  1) [chromium] › <file>:<line>:<column> › <title> ───`.
const PLAYWRIGHT_FAIL = /^\s*\d+\)\s+\[[^\]]+\]\s+›\s+(\S+\.spec\.[cm]?[jt]sx?):\d+:\d+\s+›\s+(.+?)[\s─-]*$/
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z\s?/

const isFailedCheck = (job) => job.conclusion === 'failure' && !NOT_A_CHECK.test(job.name)

/** Returns the failed tests that a job log names: `<file> > <title>` for vitest, `<file> › <title>` for Playwright. */
export const failedTests = (log) => {
  const found = new Set()
  for (const raw of stripAnsi(log).split('\n')) {
    const line = raw.replace(TIMESTAMP, '').trimEnd()
    const vitest = VITEST_FAIL.exec(line)
    if (vitest) found.add(vitest[1].replaceAll(/\s+/g, ' ').trim())
    const playwright = PLAYWRIGHT_FAIL.exec(line)
    if (playwright) found.add(`${playwright[1]} › ${playwright[2].trim()}`)
  }
  return found
}

// A run with a rerun counts by the check jobs of its attempt 1, so a rerun that passes does not hide a flake.
const failedFirst = (run, jobsOf) =>
  (run.run_attempt ?? 1) > 1 ?
    jobsOf(run.id, 1).some(isFailedCheck)
  : run.conclusion === 'failure' && jobsOf(run.id).some(isFailedCheck)

/**
 * Returns `{ state, failed, total, sameTest }`. `runs` is newest first. `jobsOf(run id, attempt)` gives the jobs of a run,
 * of attempt 1 when `attempt` is 1, else of the last attempt.
 * `logsOf(run id)` gives the logs of its failed check jobs. It is called only when the newest 3 runs failed.
 */
export const mainHealth = (runs, jobsOf, logsOf) => {
  const counted = runs
    .filter((run) => Date.parse(run.created_at) >= Date.parse(CLEAN_SLATE))
    .filter((run) => run.conclusion === 'success' || run.conclusion === 'failure')
    .slice(0, WINDOW)
    .map((run) => ({ id: run.id, failed: failedFirst(run, jobsOf) }))
  const failed = counted.filter((run) => run.failed).length
  let sameTest
  const newest = counted.slice(0, ROW)
  if (newest.length === ROW && newest.every((run) => run.failed)) {
    const [first, ...rest] = newest.map((run) => failedTests(logsOf(run.id)))
    sameTest = [...first].find((name) => rest.every((tests) => tests.has(name)))
  }
  const state =
    failed >= 6 || sameTest !== undefined ? 'broken'
    : failed >= 3 ? 'unstable'
    : 'stable'
  return { state, failed, total: counted.length, sameTest }
}

/** Returns the slots that a state reserves for CI Stability work, of `slots` implementation slots, and the text of the split. */
export const slotRule = (state, slots) =>
  state === 'broken' ? { reserved: slots, stability: 'all', features: 'none new' }
  : state === 'unstable' ? { reserved: Math.min(2, slots), stability: 'at least 2', features: 'at most 2' }
  : { reserved: Math.min(1, slots), stability: 'at least 1', features: 'the rest' }

export const healthLine = (health, slots) => {
  const rule = slotRule(health.state, slots)
  const same = health.sameTest === undefined ? '' : `; the same test failed in 3 runs in a row: ${health.sameTest}`
  return `MAIN ${health.state}: ${health.failed} of the last ${health.total} runs failed${same}; CI Stability slots: ${rule.stability}; feature slots: ${rule.features}`
}

const realGh = (path) =>
  execFileSync('gh', ['api', path], {
    env: { ...process.env, GH_ORG: 'twin-digital' },
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

/** Reads the state of `main` through REST. `gh(path)` returns the text of one GET. It throws when a read fails. */
export const readMainHealth = (gh = realGh) => {
  const query = `branch=main&event=push&status=completed&per_page=100&created=${encodeURIComponent(`>=${CLEAN_SLATE}`)}`
  const runs = JSON.parse(gh(`${REPO}/actions/workflows/ci.yaml/runs?${query}`)).workflow_runs
  const jobs = new Map()
  const jobsOf = (id, attempt) => {
    const path = attempt === 1 ? `attempts/1/jobs` : 'jobs'
    if (!jobs.has(id)) jobs.set(id, JSON.parse(gh(`${REPO}/actions/runs/${id}/${path}?per_page=100`)).jobs)
    return jobs.get(id)
  }
  const logsOf = (id) =>
    jobsOf(id)
      .filter(isFailedCheck)
      .map((job) => gh(`${REPO}/actions/jobs/${job.id}/logs`))
      .join('\n')
  return mainHealth(runs, jobsOf, logsOf)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  const slots = args[0] === '--slots' ? Number(args[1]) : 4
  if ((args.length !== 0 && args.length !== 2) || !Number.isInteger(slots) || slots < 1) {
    console.error('usage: node main-health.mjs [--slots <n>]')
    process.exit(2)
  }
  try {
    const health = readMainHealth()
    console.log(healthLine(health, slots))
    process.exit(health.state === 'stable' ? 0 : 1)
  } catch (error) {
    console.error(`main-health: ${String(error.stderr ?? error.message).trim()}`)
    process.exit(2)
  }
}
