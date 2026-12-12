// Usage: node ci-watch.mjs <pull request number>
// Waits until the required checks of the head of a pull request end (REST, one poll each 60 seconds).
// Run it in the background after a push or a rerun: the exit of the command wakes the lead agent.
// A failed job whose failed tests are all in `flow/ci-flakes.md` (spec file and line) gets one rerun of
// its failed jobs, and the script waits again. Each other failure ends the watch and names the failed jobs.
// Test locations come from the `ui-part (...)` jobs only. A failed `ui-tests` is the aggregate of them.
// Each rerun adds one line to `<state>/flakes.csv`, as merge-when-green.mjs does.
// A refused call prints one wait line for each watch. Last line (the result): `CI <number> green; head <sha>[; rerun 1: <checks> (<spots>)]` (exit 0),
// `CI <number> FAILED: <checks>[; rerun 1 spent]`, `CI <number> closed ...`, `CI <number> not finished ...`,
// or `CI <number> watch failed: <error>` (exit 1).
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkState, rerunTargets } from './check-runs.mjs'
import { stripAnsi } from './failure-lines.mjs'
import { isMain } from './main-guard.mjs'
import { describeRefusal, isRefused } from './rate-limit.mjs'
import { STATE_DIR } from './state-dir.mjs'

const REPO = 'repos/twin-digital/opus'
const POLL_MS = 60_000
const RESET_MARGIN_MS = 5000
const FLAKE_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'flow', 'ci-flakes.md')
const oneLine = (text) => text.replaceAll(/\s+/g, ' ').trim().slice(0, 200)

const defaults = () => ({
  gh: (args) => {
    try {
      const out = execFileSync('gh', args, {
        env: { ...process.env, GH_ORG: 'twin-digital' },
        encoding: 'utf8',
        maxBuffer: 256 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      return { ok: true, out: out.trim() }
    } catch (error) {
      return { ok: false, out: `${error.stdout ?? ''}${error.stderr ?? ''}`.trim() }
    }
  },
  sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
  log: (line) => console.log(line),
  now: () => Date.now(),
  flakeList: () => readFileSync(FLAKE_FILE, 'utf8'),
  record: ({ pr, run, checks, result }) => {
    const file = join(STATE_DIR, 'flakes.csv')
    if (!existsSync(file)) appendFileSync(file, 'time,pr,run,checks,result\n')
    appendFileSync(file, `${new Date().toISOString()},${pr},${run},${checks.replaceAll(',', ' ')},${result}\n`)
  },
  maxPolls: 120,
  maxStale: 5,
  maxWaits: 5,
})

/** Returns the `{ file, line }` of each list item (`- ...`) with `name.spec.ts:<line>` in backticks. */
export const parseFlakes = (text) =>
  text
    .split('\n')
    .filter((row) => row.startsWith('- '))
    .flatMap((row) => [...row.matchAll(/`([^`:\s/]+):(\d+)`/g)])
    .map((found) => ({ file: found[1], line: Number(found[2]) }))

/** Returns the `{ file, line }` of each numbered failure line of a Playwright list reporter log (`N) [project] › path:line:column › title`). */
export const failureSpots = (log) => {
  const spots = new Map()
  for (const found of stripAnsi(log).matchAll(/\s\d+\) \[[^\]\n]+\] › (\S+?):(\d+):\d+ ›/g)) {
    const file = found[1].split('/').at(-1)
    spots.set(`${file}:${found[2]}`, { file, line: Number(found[2]) })
  }
  return [...spots.values()]
}

/** Waits until the checks of the pull request end. Returns the exit code. The overrides replace gh, the sleep, the log, and the limits. */
export const ciWatch = async (pr, overrides = {}) => {
  const deps = { ...defaults(), ...overrides }
  const { sleep, log } = deps
  let waitSaid = false
  const sayWait = (line) => {
    if (waitSaid) return
    waitSaid = true
    log(line)
  }
  const gh = async (args) => {
    let answer = deps.gh(args)
    for (let wait = 0; wait < deps.maxWaits && !answer.ok && isRefused(answer.out); wait += 1) {
      let until = deps.now() + POLL_MS
      try {
        const { line, resetAt } = describeRefusal(args, answer.out, (_command, limitArgs) => {
          const limit = deps.gh(limitArgs)
          if (!limit.ok) throw new Error(limit.out)
          return limit.out
        })
        sayWait(`waits until the reset: ${line}`)
        until = Math.max(until, (resetAt ?? 0) + RESET_MARGIN_MS)
      } catch {
        sayWait('waits one poll: GitHub refused the call')
      }
      await sleep(until - deps.now())
      answer = deps.gh(args)
    }
    return answer
  }
  const read = async (args) => {
    const answer = await gh(args)
    if (!answer.ok) throw new Error(oneLine(answer.out))
    return JSON.parse(answer.out)
  }

  const known = parseFlakes(deps.flakeList())
  const isKnown = (spot) => known.some((entry) => entry.file === spot.file && entry.line === spot.line)
  let rerun
  let stale = 0
  try {
    for (let poll = 1; poll <= deps.maxPolls; poll += 1) {
      const pull = await read(['api', `${REPO}/pulls/${pr}`])
      if (pull.merged === true || pull.state === 'closed') {
        log(`CI ${pr} closed${pull.merged === true ? ' (merged)' : ''}: no watch`)
        return 1
      }
      const answer = await read(['api', `${REPO}/commits/${pull.head.sha}/check-runs?per_page=100`])
      const checks = checkState(answer.check_runs, answer.total_count)
      if (checks.state === 'pending') {
        await sleep(POLL_MS)
        continue
      }
      const head = (checks.headSha ?? pull.head.sha).slice(0, 7)
      if (checks.state === 'pass') {
        const note = rerun === undefined ? '' : `; rerun 1: ${rerun.checks} (${rerun.spots})`
        if (rerun !== undefined) deps.record({ pr, run: rerun.run, checks: rerun.checks, result: 'green' })
        log(`CI ${pr} green; head ${head}${note}`)
        return 0
      }
      const failedRuns = answer.check_runs.filter((run) =>
        checks.failed.some((line) => line.startsWith(`${run.name}\t`)),
      )
      const names = [...new Set(failedRuns.map((run) => run.name))].join(', ')
      if (rerun !== undefined && failedRuns.every((run) => rerun.ids.has(run.id)) && stale < deps.maxStale) {
        // The list can still show the failed jobs of the attempt that the rerun replaced.
        stale += 1
        await sleep(POLL_MS)
        continue
      }
      if (rerun !== undefined) {
        deps.record({ pr, run: rerun.run, checks: rerun.checks, result: 'failed again' })
        log(`CI ${pr} FAILED: ${names}; rerun 1 spent`)
        return 1
      }
      const spots = []
      const parts = failedRuns.filter((run) => run.name.startsWith('ui-part ('))
      for (const run of failedRuns) {
        if (run.name === 'ui-tests' && parts.length > 0) continue
        const job = /\/job\/(\d+)/.exec(run.details_url ?? '')?.[1]
        const found =
          job === undefined || !parts.includes(run) ?
            { ok: false, out: '' }
          : await gh(['api', `${REPO}/actions/jobs/${job}/logs`])
        const here = found.ok ? failureSpots(found.out) : []
        if (here.length === 0) spots.push(undefined)
        spots.push(...here)
      }
      const targets = rerunTargets(failedRuns)
      if (spots.length === 0 || !spots.every((spot) => spot !== undefined && isKnown(spot)) || targets.length === 0) {
        log(`CI ${pr} FAILED: ${names}`)
        return 1
      }
      for (const id of targets) {
        const done = await gh(['api', '--method', 'POST', `${REPO}/actions/runs/${id}/rerun-failed-jobs`])
        if (!done.ok) {
          log(`CI ${pr} FAILED: ${names}; rerun of run ${id} refused: ${oneLine(done.out)}`)
          return 1
        }
      }
      rerun = {
        run: targets.join(' '),
        checks: names,
        spots: spots.map((spot) => `${spot.file}:${spot.line}`).join(', '),
        ids: new Set(failedRuns.map((run) => run.id)),
      }
      await sleep(POLL_MS)
    }
    log(`CI ${pr} not finished after ${deps.maxPolls} polls`)
    return 1
  } catch (error) {
    log(`CI ${pr} watch failed: ${oneLine(String(error.message))}`)
    return 1
  }
}

if (isMain(import.meta.url)) {
  const pr = process.argv[2]
  if (!/^\d+$/.test(pr ?? '')) {
    console.error('usage: node ci-watch.mjs <pull request number>')
    process.exit(2)
  }
  process.exit(await ciWatch(pr))
}
