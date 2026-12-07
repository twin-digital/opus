// Usage: import { checkState, mergeArguments } from './check-runs.mjs'
// Gives the state of the check runs of one commit, from the REST list `commits/<ref>/check-runs`.

// The checks that the ruleset of `main` requires (`GET repos/twin-digital/opus/rules/branches/main`).
// Keep this list equal to the ruleset.
export const REQUIRED_CHECKS = [
  'lint-build-test',
  'ui-tests',
  'merge-checks',
  'renovate-changeset-present',
  'Socket Security: Pull Request Alerts',
]
const FAILED = new Set(['failure', 'timed_out', 'cancelled', 'action_required', 'startup_failure', 'stale'])

/**
 * Returns `pending` while a required check is missing, a run is not complete, or the list has fewer
 * runs than `total` (`total_count` of the REST answer), `fail` when a complete run failed, else `pass`.
 * `failed` holds one `<name>\t<conclusion>` line for each failed run. `headSha` is the commit of the runs.
 */
export const checkState = (runs, total = runs.length) => {
  const failed = runs
    .filter((run) => run.status === 'completed' && FAILED.has(run.conclusion))
    .map((run) => `${run.name}\t${run.conclusion}`)
  const headSha = runs[0]?.head_sha ?? null
  const done =
    total <= runs.length &&
    REQUIRED_CHECKS.every((name) => runs.some((run) => run.name.includes(name))) &&
    runs.every((run) => run.status === 'completed')
  if (!done) return { state: 'pending', failed, headSha }
  return { state: failed.length > 0 ? 'fail' : 'pass', failed, headSha }
}

/** Gives the ids of the GitHub Actions runs that hold a failed check, each one time. */
export const rerunTargets = (runs) => [
  ...new Set(
    runs
      .filter((run) => run.status === 'completed' && FAILED.has(run.conclusion))
      .map((run) => /\/actions\/runs\/(\d+)/.exec(run.details_url ?? '')?.[1])
      .filter((id) => id !== undefined),
  ),
]

/** Gives the `gh` arguments of the squash merge. GitHub answers 409 when the head is not `headSha`. */
export const mergeArguments = (repo, pr, headSha) => [
  'api',
  '--method',
  'PUT',
  `${repo}/pulls/${pr}/merge`,
  '-f',
  'merge_method=squash',
  '-f',
  `sha=${headSha}`,
]
