// Usage: node --test work-background.test.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { fresh } from './control-fixture.mjs'

const until = async (check, limitMs) => {
  const end = Date.now() + limitMs
  while (Date.now() < end) {
    if (check()) return true
    await new Promise((done) => setTimeout(done, 50))
  }
  return check()
}

test(
  'work: a stale snapshot starts one build in the background, and a fresh one starts none',
  { timeout: 60_000 },
  async (t) => {
    const state = fresh()
    mkdirSync('.superpowers', { recursive: true })
    const repo = resolve(mkdtempSync(join('.superpowers', 'no-repo-')))
    t.after(() => {
      rmSync(repo, { recursive: true, force: true })
      delete process.env.WISHEM_NO_WORK_BUILD
    })
    Object.assign(process.env, { WISHEM_STATE_DIR: state, WISHEM_REPO_DIR: repo, WISHEM_NO_GITHUB: '1' })
    delete process.env.WISHEM_NO_WORK_BUILD
    const { refreshInBackground, WORK_DIR, readSnapshot } = await import('./work-lib.mjs')
    assert.equal(WORK_DIR, join(state, 'work'))
    assert.equal(refreshInBackground(), true)
    // The build ends and removes its lock: no process stays.
    assert.equal(
      await until(() => readSnapshot() && !existsSync(join(WORK_DIR, 'build.lock')), 30_000),
      true,
      'no snapshot from the background build',
    )
    assert.equal(refreshInBackground(), false)
    const snapshot = readSnapshot()
    writeFileSync(join(WORK_DIR, 'state.json'), JSON.stringify({ ...snapshot, at: Date.now() - 400_000 }))
    process.env.WISHEM_NO_WORK_BUILD = '1'
    assert.equal(refreshInBackground(), false)
  },
)
