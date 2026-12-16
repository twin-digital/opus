// Usage: import { releaseHold } from './release-run.mjs'
// Says whether a merge to `main` must wait for the run of `main` of a release merge.

export const RELEASE_BRANCH = 'changeset-release/main'

const REPO = 'repos/twin-digital/opus'
const RUNS = `${REPO}/actions/workflows/ci.yaml/runs?branch=main&event=push&per_page=50`
const isSha = (value) => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value)

/** The `name@version` of each package in the body of a release pull request. */
export const releasePackages = (body) => [...String(body ?? '').matchAll(/^## (\S+@\d\S*)/gm)].map((match) => match[1])

/**
 * Returns the reason that the merge waits, or `undefined` when no release merge holds it.
 * A read that fails or is not clear gives a reason. `gh` returns `{ ok, out }`.
 */
export const releaseHold = async (gh) => {
  const read = async (path) => {
    const answer = await gh(['api', path])
    if (!answer.ok) throw new Error(`${path}: ${answer.out}`)
    return JSON.parse(answer.out)
  }
  const isRelease = async (sha) => {
    const pulls = await read(`${REPO}/commits/${sha}/pulls`)
    // Each commit of `main` comes from a pull request, so an empty list is not an answer.
    if (!Array.isArray(pulls) || pulls.length === 0) throw new Error(`no pull request for commit ${sha}`)
    return pulls.some((pull) => pull.merge_commit_sha === sha && pull.head.ref === RELEASE_BRANCH)
  }
  try {
    const { workflow_runs: runs } = await read(RUNS)
    if (!Array.isArray(runs) || runs.length === 0) throw new Error('no list of the runs of main')
    const { sha: head } = await read(`${REPO}/commits/main`)
    if (!isSha(head)) throw new Error('no head of main')
    const open = runs.filter((run) => run.status !== 'completed')
    for (const run of open) {
      if (await isRelease(run.head_sha))
        return `the run of main of the release merge ${run.head_sha.slice(0, 8)} is ${run.status}`
    }
    // GitHub makes the run a short time after the merge.
    if (!runs.some((run) => run.head_sha === head) && (await isRelease(head)))
      return `the release merge ${head.slice(0, 8)} has no run yet`
    return undefined
  } catch (error) {
    return `the run of main is not clear (${String(error.message).replaceAll(/\s+/g, ' ').slice(0, 200)})`
  }
}
