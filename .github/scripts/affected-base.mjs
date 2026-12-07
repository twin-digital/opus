// Selects the base commit for `turbo --affected` on a push to main.
// The base is the head commit of the newest run on main whose test jobs passed.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const REQUIRED_JOBS = ['lint-build-test', 'ui-tests']
const MAX_RUNS_CHECKED = 15

/**
 * Finds the newest earlier run of the workflow on main whose required jobs all passed.
 *
 * @param {object} options
 * @param {(path: string) => Promise<any>} options.api - GET request to the API.
 * @param {string} options.repo - `owner/name`.
 * @param {string} options.workflow - Workflow file name.
 * @param {number|string} options.currentRunId - The run in progress; never a base.
 * @param {(sha: string) => boolean} options.isAncestor - True when the commit is in the history of HEAD.
 * @returns {Promise<string|undefined>} The commit SHA, or undefined when no run qualifies.
 */
export const findGreenBase = async ({ api, repo, workflow, currentRunId, isAncestor }) => {
  const list = await api(
    `/repos/${repo}/actions/workflows/${workflow}/runs?branch=main&event=push&status=completed&per_page=${MAX_RUNS_CHECKED * 2}`,
  )
  const runs = list.workflow_runs.filter((run) => String(run.id) !== String(currentRunId)).slice(0, MAX_RUNS_CHECKED)
  for (const run of runs) {
    if (!isAncestor(run.head_sha)) continue
    const { jobs } = await api(`/repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`)
    const passed = REQUIRED_JOBS.every((name) => jobs.some((job) => job.name === name && job.conclusion === 'success'))
    if (passed) return run.head_sha
  }
  return undefined
}

const main = async () => {
  const env = process.env
  if (env.GITHUB_EVENT_NAME !== 'push' || env.GITHUB_REF !== 'refs/heads/main') {
    console.log('Not a push to main: TURBO_SCM_BASE stays as set.')
    return
  }
  const api = async (path) => {
    const response = await fetch(`https://api.github.com${path}`, {
      headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
    })
    if (!response.ok) throw new Error(`GET ${path}: HTTP ${response.status}`)
    return response.json()
  }
  const isAncestor = (sha) => {
    try {
      execFileSync('git', ['merge-base', '--is-ancestor', sha, 'HEAD'], { stdio: 'ignore' })
      return true
    } catch {
      return false
    }
  }
  let base
  try {
    base = await findGreenBase({
      api,
      repo: env.GITHUB_REPOSITORY,
      workflow: 'ci.yaml',
      currentRunId: env.GITHUB_RUN_ID,
      isAncestor,
    })
  } catch (error) {
    console.log(`::warning::Last green run not found (${error.message}).`)
  }
  base ??= env.FALLBACK_BASE
  console.log(`TURBO_SCM_BASE=${base ?? ''}`)
  if (base && env.GITHUB_ENV) appendFileSync(env.GITHUB_ENV, `TURBO_SCM_BASE=${base}\n`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
