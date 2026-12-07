import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { findGreenBase } from './affected-base.mjs'

const run = (id, sha) => ({ id, head_sha: sha })
const jobs = (...pairs) => ({ jobs: pairs.map(([name, conclusion]) => ({ name, conclusion })) })
const GREEN = jobs(['lint-build-test', 'success'], ['ui-tests', 'success'], ['deploy / production', 'failure'])

const make = (runs, jobsById) => {
  const api = async (path) => {
    if (path.includes('/workflows/')) return { workflow_runs: runs }
    const id = path.match(/runs\/(\d+)\/jobs/)[1]
    return jobsById[id] ?? jobs()
  }
  return { api }
}
const base = { repo: 'o/r', workflow: 'ci.yaml', currentRunId: 100, isAncestor: () => true }

describe('findGreenBase', () => {
  it('skips cancelled and failed runs and returns the newest green commit', async () => {
    const { api } = make([run(3, 'c'), run(2, 'b'), run(1, 'a')], {
      3: jobs(['lint-build-test', 'cancelled']),
      2: jobs(['lint-build-test', 'success'], ['ui-tests', 'failure']),
      1: GREEN,
    })
    assert.equal(await findGreenBase({ ...base, api }), 'a')
  })

  it('accepts a run whose deploy failed when the test jobs passed', async () => {
    const { api } = make([run(2, 'b')], { 2: GREEN })
    assert.equal(await findGreenBase({ ...base, api }), 'b')
  })

  it('ignores the current run', async () => {
    const { api } = make([run(100, 'now'), run(2, 'b')], { 100: GREEN, 2: GREEN })
    assert.equal(await findGreenBase({ ...base, api }), 'b')
  })

  it('ignores a run whose commit is not in the history', async () => {
    const { api } = make([run(2, 'x'), run(1, 'a')], { 2: GREEN, 1: GREEN })
    assert.equal(await findGreenBase({ ...base, api, isAncestor: (sha) => sha !== 'x' }), 'a')
  })

  it('returns undefined when no run qualifies', async () => {
    const { api } = make([run(2, 'b')], { 2: jobs(['lint-build-test', 'failure']) })
    assert.equal(await findGreenBase({ ...base, api }), undefined)
  })
})
