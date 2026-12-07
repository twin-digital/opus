// Usage: node main-health.mjs
// Prints `MAIN stable: <f> of the last <n> runs failed` (exit 0) or `MAIN not stable: ...` (exit 1).
// It reads the complete push runs of the workflow CI/CD on `main` (REST). Exit 2 when the read fails.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

export const WINDOW = 10
export const MAX_FAILED = 2
const WORKFLOW = 'CI/CD'
const PASSED = 'success'
const FAILED = new Set(['failure', 'timed_out', 'startup_failure'])

/** Counts the failed runs in the newest 10 runs that passed or failed. `runs` is newest first. */
export const mainHealth = (runs) => {
  const counted = runs
    .filter((run) => run.name === WORKFLOW && (run.conclusion === PASSED || FAILED.has(run.conclusion)))
    .slice(0, WINDOW)
  const failed = counted.filter((run) => run.conclusion !== PASSED).length
  return { stable: failed <= MAX_FAILED, failed, total: counted.length }
}

/** Reads the newest 100 complete push runs of `main`. */
export const readMainRuns = () =>
  JSON.parse(
    execFileSync(
      'gh',
      ['api', 'repos/twin-digital/opus/actions/runs?branch=main&event=push&status=completed&per_page=100'],
      {
        env: { ...process.env, GH_ORG: 'twin-digital' },
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    ),
  ).workflow_runs

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { stable, failed, total } = mainHealth(readMainRuns())
    console.log(`MAIN ${stable ? 'stable' : 'not stable'}: ${failed} of the last ${total} runs failed`)
    process.exit(stable ? 0 : 1)
  } catch (error) {
    console.error(`main-health: ${String(error.stderr ?? error.message).trim()}`)
    process.exit(2)
  }
}
