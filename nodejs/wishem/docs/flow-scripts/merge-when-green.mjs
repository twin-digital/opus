// Usage: node merge-when-green.mjs <pull request number>
// Turns on the auto-merge of GitHub (squash) and waits until the pull request is merged.
// The auto-merge has no REST call, so this is one GraphQL call. When GraphQL refuses it, the script
// merges through REST when the checks pass. Each poll is REST, one each 60 seconds.
// A failed check of GitHub Actions gets one rerun of its failed jobs. When a check fails again, the script
// prints the failed checks, turns the auto-merge off, and stops. Each rerun adds one line to
// /workspace/.agent/wishem/flakes.csv (time, pull request, run, checks, result) for the CI Stability triage.
// A branch that is behind `main` gets an update in the lock `/tmp/wishem-merge.lock`, at most 3 times.
// Last line: `<number> merged=<true|false>`. Exit code: 0 when merged, 1 when not merged.
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkState, mergeArguments, rerunTargets } from './check-runs.mjs'
import { withMergeLock } from './merge-lock.mjs'
import { STATE_DIR } from './state-dir.mjs'

const REPO = 'repos/twin-digital/opus'
const POLL_MS = 60_000
const ENABLE =
  'mutation($id: ID!) { enablePullRequestAutoMerge(input: { pullRequestId: $id, mergeMethod: SQUASH }) { clientMutationId } }'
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
  withLock: withMergeLock,
  flake: ({ pr, run, checks, result }) => {
    const file = join(STATE_DIR, 'flakes.csv')
    if (!existsSync(file)) appendFileSync(file, 'time,pr,run,checks,result\n')
    appendFileSync(file, `${new Date().toISOString()},${pr},${run},${checks.replaceAll(',', ' ')},${result}\n`)
  },
  maxPolls: 90,
  reruns: 1,
  updates: 3,
})

/** Returns true when the pull request is merged. The overrides replace gh, the sleep, the log, the lock, and the limits. */
export const mergeWhenGreen = async (pr, overrides = {}) => {
  const deps = { ...defaults(), ...overrides }
  const { gh, sleep, log } = deps
  const graphql = (query, id) => gh(['api', 'graphql', '-f', `query=${query}`, '-f', `id=${id}`])
  const readPull = () => {
    try {
      return JSON.parse(gh(['api', `${REPO}/pulls/${pr}`]).out)
    } catch {
      return undefined
    }
  }
  const readChecks = (sha) => {
    try {
      const answer = JSON.parse(gh(['api', `${REPO}/commits/${sha}/check-runs?per_page=100`]).out)
      return { runs: answer.check_runs, ...checkState(answer.check_runs, answer.total_count) }
    } catch {
      return { runs: [], ...checkState([]) }
    }
  }

  let pull = readPull()
  if (pull === undefined) {
    log(`pull request ${pr} is not readable`)
    return false
  }
  if (pull.merged === true) return true
  if (pull.auto_merge === null || pull.auto_merge === undefined) {
    const enabled = graphql(ENABLE, pull.node_id)
    log(enabled.ok ? 'auto-merge on' : `auto-merge not set (${oneLine(enabled.out)}); merge through REST`)
  }

  let polls = 0
  let reruns = deps.reruns
  const rerunsDone = []
  // Returns `merged`, `failed`, or `behind`.
  const settle = async () => {
    for (; polls < deps.maxPolls; polls += 1) {
      pull = readPull() ?? pull
      if (pull.merged === true) return 'merged'
      if (pull.state === 'closed') {
        log(`pull request ${pr} is closed and not merged`)
        return 'failed'
      }
      const checks = readChecks(pull.head.sha)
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
          const rerun = gh(['api', '--method', 'POST', `${REPO}/actions/runs/${id}/rerun-failed-jobs`])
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
      // The auto-merge can merge between the two reads.
      pull = readPull() ?? pull
      if (pull.merged === true) return 'merged'
      const merge = gh(mergeArguments(REPO, pr, checks.headSha))
      await sleep(4000)
      pull = readPull() ?? pull
      if (pull.merged === true) return 'merged'
      if (pull.mergeable_state === 'behind') return 'behind'
      log(`not merged: ${oneLine(merge.out)}`)
      await sleep(POLL_MS)
    }
    log(`checks still pending after ${deps.maxPolls} polls`)
    return 'failed'
  }

  let result = await settle()
  for (let update = 1; result === 'behind' && update <= deps.updates; update += 1) {
    result = await deps.withLock(async () => {
      const updated = gh(['api', '--method', 'PUT', `${REPO}/pulls/${pr}/update-branch`, '--jq', '.message'])
      log(`update ${update} of the branch: ${oneLine(updated.out)}`)
      await sleep(40_000)
      return settle()
    })
  }
  pull = readPull() ?? pull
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
    const disabled = graphql(DISABLE, pull.node_id)
    log(disabled.ok ? 'auto-merge off' : `auto-merge is STILL ON (${oneLine(disabled.out)})`)
  }
  return false
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pr = process.argv[2]
  if (!/^\d+$/.test(pr ?? '')) {
    console.error('usage: node merge-when-green.mjs <pull request number>')
    process.exit(2)
  }
  const done = await mergeWhenGreen(pr)
  console.log(`${pr} merged=${done}`)
  process.exit(done ? 0 : 1)
}
