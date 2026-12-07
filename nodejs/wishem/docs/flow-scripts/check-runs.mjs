// Usage: import { checkState } from './check-runs.mjs'
// Gives the state of the check runs of one commit, from the REST list `commits/<ref>/check-runs`.

export const REQUIRED_CHECK = 'lint-build-test'
const FAILED = new Set(['failure', 'timed_out', 'cancelled', 'action_required', 'startup_failure', 'stale'])

/**
 * Returns `pending` while the required check is missing or a run is not complete, `fail` when a
 * complete run failed, else `pass`. `failed` holds one `<name>\t<conclusion>` line for each failed run.
 */
export const checkState = (runs) => {
  const failed = runs
    .filter((run) => run.status === 'completed' && FAILED.has(run.conclusion))
    .map((run) => `${run.name}\t${run.conclusion}`)
  const done = runs.some((run) => run.name.includes(REQUIRED_CHECK)) && runs.every((run) => run.status === 'completed')
  if (!done) return { state: 'pending', failed }
  return { state: failed.length > 0 ? 'fail' : 'pass', failed }
}
