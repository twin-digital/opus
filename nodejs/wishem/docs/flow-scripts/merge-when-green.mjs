// Usage: node merge-when-green.mjs <pull request number> [--release]
// Waits until the checks pass, merges through REST (squash), and waits until the pull request is merged.
// Each poll is REST, one each 60 seconds. The script turns off an auto-merge that is on (one GraphQL call):
// GitHub would merge with no read of the run of `main`. When the auto-merge stays on, it ends with merged=false.
// Release hold (release-run.mjs): in the merge lock, it reads the runs of `main` before the merge. It does not
// merge while the run of a release merge is not completed, or when the read fails or is not clear.
// A pull request of the branch `changeset-release/main` needs `--release`. Without it, the script prints the
// packages of the release and ends with merged=false.
// A call that a rate limit refuses waits until the reset, at most 5 times, and uses no poll. The reads of the
// release hold and the merge in the lock are the exception: a refusal there ends that poll.
// A failed check of GitHub Actions gets one rerun of its failed jobs. When a check fails again, the script
// prints the failed checks, turns the auto-merge off, and stops. Each rerun adds one line to
// /workspace/.agent/wishem/flakes.csv (time, pull request, run, checks, result) for the CI Stability triage.
// A branch that is behind `main` gets an update in the lock `/tmp/wishem-merge.lock`, at most 3 times.
// A draft pull request gets no auto-merge and no poll: the script logs the reason and ends with merged=false.
// Last line: `<number> merged=<true|false>`. Exit code: 0 when merged, 1 when not merged.
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { isMain } from './main-guard.mjs'
import { checkState, mergeArguments, rerunTargets } from './check-runs.mjs'
import { withMergeLock } from './merge-lock.mjs'
import { describeRefusal, isRefused } from './rate-limit.mjs'
import { RELEASE_BRANCH, releaseHold, releasePackages } from './release-run.mjs'
import { STATE_DIR } from './state-dir.mjs'

const REPO = 'repos/twin-digital/opus'
const POLL_MS = 60_000
const RESET_MARGIN_MS = 5000
const DISABLE = 'mutation($id: ID!) { disablePullRequestAutoMerge(input: { pullRequestId: $id }) { clientMutationId } }'
const oneLine = (text) => text.replaceAll(/\s+/g, ' ').trim().slice(0, 200)

const defaults = () => ({
  gh: (args) => {
    try {
      const out = execFileSync('gh', args, {
        env: { ...process.env, GH_ORG: 'twin-digital' },
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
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
  withLock: withMergeLock,
  release: false,
  flake: ({ pr, run, checks, result }) => {
    const file = join(STATE_DIR, 'flakes.csv')
    if (!existsSync(file)) appendFileSync(file, 'time,pr,run,checks,result\n')
    appendFileSync(file, `${new Date().toISOString()},${pr},${run},${checks.replaceAll(',', ' ')},${result}\n`)
  },
  maxPolls: 90,
  reruns: 1,
  updates: 3,
  maxWaits: 5,
})

/**
 * Returns true when the pull request is merged. `release` permits the merge of a release pull request.
 * The other overrides replace gh, the sleep, the log, the clock, the lock, and the limits.
 */
export const mergeWhenGreen = async (pr, overrides = {}) => {
  const deps = { ...defaults(), ...overrides }
  const { sleep, log } = deps
  const refusal = (args, text) =>
    describeRefusal(args, text, (_command, limitArgs) => {
      const answer = deps.gh(limitArgs)
      if (!answer.ok) throw new Error(answer.out)
      return answer.out
    })
  // A refused call waits for the reset and runs again, so it uses no poll.
  const gh = async (args) => {
    let answer = deps.gh(args)
    for (let wait = 0; wait < deps.maxWaits && !answer.ok && isRefused(answer.out); wait += 1) {
      const { line, resetAt } = refusal(args, answer.out)
      log(`waits until the reset: ${line}`)
      await sleep(Math.max((resetAt ?? 0) - deps.now() + RESET_MARGIN_MS, POLL_MS))
      answer = deps.gh(args)
    }
    return answer
  }
  const mutation = (query, id) => ['api', 'graphql', '-f', `query=${query}`, '-f', `id=${id}`]
  const readPull = async () => {
    try {
      return JSON.parse((await gh(['api', `${REPO}/pulls/${pr}`])).out)
    } catch {
      return undefined
    }
  }
  const readChecks = async (sha) => {
    try {
      const answer = JSON.parse((await gh(['api', `${REPO}/commits/${sha}/check-runs?per_page=100`])).out)
      return { runs: answer.check_runs, ...checkState(answer.check_runs, answer.total_count) }
    } catch {
      return { runs: [], ...checkState([]) }
    }
  }

  let pull = await readPull()
  if (pull === undefined) {
    log(`pull request ${pr} is not readable`)
    return false
  }
  if (pull.merged === true) return true
  if (pull.draft === true) {
    log(`pull request ${pr} is a draft: no merge; run gh pr ready ${pr}`)
    return false
  }
  if (pull.auto_merge !== null && pull.auto_merge !== undefined) {
    const disabled = await gh(mutation(DISABLE, pull.node_id))
    log(disabled.ok ? 'auto-merge off' : `auto-merge is STILL ON (${oneLine(disabled.out)})`)
    if (!disabled.ok) return false
  }
  if (typeof pull.head?.ref !== 'string') {
    log(`the branch of pull request ${pr} is not readable`)
    return false
  }
  if (pull.head.ref === RELEASE_BRANCH && !deps.release) {
    const packages = releasePackages(pull.body).join(', ') || 'not listed in the pull request body'
    log(`pull request ${pr} is a release: no merge without --release; packages: ${packages}`)
    return false
  }

  // The lock is not re-entrant, and the update of a branch holds it.
  let locked = false
  const inLock = async (run) => {
    if (locked) return run()
    return deps.withLock(async () => {
      locked = true
      try {
        return await run()
      } finally {
        locked = false
      }
    })
  }

  let held
  let polls = 0
  let reruns = deps.reruns
  const rerunsDone = []
  // Returns `merged`, `failed`, or `behind`.
  const settle = async () => {
    for (; polls < deps.maxPolls; polls += 1) {
      pull = (await readPull()) ?? pull
      if (pull.merged === true) return 'merged'
      if (pull.state === 'closed') {
        log(`pull request ${pr} is closed and not merged`)
        return 'failed'
      }
      const checks = await readChecks(pull.head.sha)
      if (checks.state !== 'pass') held = undefined
      if (checks.state === 'pending') {
        await sleep(POLL_MS)
        continue
      }
      if (checks.state === 'fail') {
        const targets = rerunTargets(checks.runs)
        if (reruns === 0 || targets.length === 0) {
          log(checks.failed.join('\n'))
          return 'failed'
        }
        reruns -= 1
        for (const id of targets) {
          const rerun = await gh(['api', '--method', 'POST', `${REPO}/actions/runs/${id}/rerun-failed-jobs`])
          if (!rerun.ok) {
            log(`${checks.failed.join('\n')}\nrerun of run ${id} refused: ${oneLine(rerun.out)}`)
            return 'failed'
          }
          const names = checks.failed.map((line) => line.split('\t')[0]).join(', ')
          rerunsDone.push({ pr, run: id, checks: names })
          log(`rerun of the failed jobs of run ${id}: ${names}`)
        }
        await sleep(POLL_MS)
        continue
      }
      const { hold, merge } = await inLock(async () => {
        const reason = await releaseHold(async (args) => deps.gh(args))
        if (reason !== undefined) return { hold: reason }
        return { merge: await deps.gh(mergeArguments(REPO, pr, checks.headSha)) }
      })
      if (hold !== undefined) {
        if (hold !== held) log(`waits: ${hold}`)
        held = hold
        await sleep(POLL_MS)
        continue
      }
      held = undefined
      await sleep(4000)
      pull = (await readPull()) ?? pull
      if (pull.merged === true) return 'merged'
      if (pull.mergeable_state === 'behind') return 'behind'
      log(`not merged: ${oneLine(merge.out)}`)
      await sleep(POLL_MS)
    }
    log(
      held === undefined ?
        `checks still pending after ${deps.maxPolls} polls`
      : `no merge after ${deps.maxPolls} polls: ${held}`,
    )
    return 'failed'
  }

  let result = await settle()
  for (let update = 1; result === 'behind' && update <= deps.updates; update += 1) {
    result = await inLock(async () => {
      const updated = await gh(['api', '--method', 'PUT', `${REPO}/pulls/${pr}/update-branch`, '--jq', '.message'])
      log(`update ${update} of the branch: ${oneLine(updated.out)}`)
      await sleep(40_000)
      return settle()
    })
  }
  pull = (await readPull()) ?? pull
  const merged = result === 'merged' || pull.merged === true
  for (const entry of rerunsDone) {
    try {
      deps.flake({ ...entry, result: merged ? 'merged' : 'failed again' })
    } catch (error) {
      log(`flake not recorded: ${oneLine(String(error.message))}`)
    }
  }
  if (merged) return true
  if (pull.auto_merge !== null && pull.auto_merge !== undefined) {
    const disabled = await gh(mutation(DISABLE, pull.node_id))
    log(disabled.ok ? 'auto-merge off' : `auto-merge is STILL ON (${oneLine(disabled.out)})`)
  }
  return false
}

if (isMain(import.meta.url)) {
  const [pr, ...rest] = process.argv.slice(2)
  if (!/^\d+$/.test(pr ?? '') || rest.some((arg) => arg !== '--release')) {
    console.error('usage: node merge-when-green.mjs <pull request number> [--release]')
    process.exit(2)
  }
  const done = await mergeWhenGreen(pr, { release: rest.includes('--release') })
  console.log(`${pr} merged=${done}`)
  process.exit(done ? 0 : 1)
}
