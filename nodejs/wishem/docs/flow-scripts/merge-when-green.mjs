// Usage: node merge-when-green.mjs <pull request number>
// Waits for the checks, merges with a squash, and updates the branch and waits again when main moved.
// The step "merge, or update the branch and wait for the checks" holds the lock `/tmp/wishem-merge.lock`,
// so that one pull request at a time is in that step. The wait for the first checks is outside the lock.
// Each GitHub call uses REST and one poll is one call each 60 seconds, so many runs keep the GraphQL limit free.
// Exit code: 0 when merged, 1 when not merged.
import { execFileSync } from 'node:child_process'
import { checkState, mergeArguments } from './check-runs.mjs'
import { withMergeLock } from './merge-lock.mjs'

const pr = process.argv[2]
const repo = 'repos/twin-digital/opus'
const env = { ...process.env, GH_ORG: 'twin-digital' }
const gh = (...args) => {
  try {
    return execFileSync('gh', args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  } catch (error) {
    return `${error.stdout ?? ''}${error.stderr ?? ''}`.trim()
  }
}
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const merged = () => gh('api', `${repo}/pulls/${pr}`, '--jq', '.merged') === 'true'
const branch = encodeURIComponent(gh('api', `${repo}/pulls/${pr}`, '--jq', '.head.ref'))
const state = () => {
  try {
    const answer = JSON.parse(gh('api', `${repo}/commits/${branch}/check-runs?per_page=100`, '--jq', '.'))
    return checkState(answer.check_runs, answer.total_count)
  } catch {
    return checkState([])
  }
}
let headSha = null

// Waits until the checks end. Returns false, and prints the failed checks, when one check fails.
const waitForChecks = async () => {
  let result = state()
  for (let i = 0; i < 40 && result.state === 'pending'; i += 1) {
    await sleep(60000)
    result = state()
  }
  if (result.state === 'pass') {
    headSha = result.headSha
    return true
  }
  console.log(result.state === 'fail' ? result.failed.join('\n') : 'checks still pending after 40 minutes')
  return false
}

const mergeOrUpdate = (round) =>
  withMergeLock(async () => {
    gh(...mergeArguments(repo, pr, headSha))
    await sleep(4000)
    if (merged()) return 'merged'
    console.log(
      `round ${round}: not merged, update of the branch: ${gh('api', '--method', 'PUT', `${repo}/pulls/${pr}/update-branch`, '--jq', '.message')}`,
    )
    await sleep(40000)
    return (await waitForChecks()) ? 'updated' : 'failed'
  })

for (let round = 1; round <= 4 && !merged(); round += 1) {
  if (round === 1) await sleep(40000)
  if (!(await waitForChecks())) break
  if ((await mergeOrUpdate(round)) !== 'updated') break
}
const done = merged()
console.log(`${pr} merged=${done}`)
process.exit(done ? 0 : 1)
