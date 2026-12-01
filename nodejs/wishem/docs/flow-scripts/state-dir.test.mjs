// Usage: node --test state-dir.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const dir = import.meta.dirname
mkdirSync('.superpowers', { recursive: true })
const base = mkdtempSync(join('.superpowers', 'state-dir-test-'))
const missing = join(base, 'missing')
const run = (script, args, env) => {
  const clean = { ...process.env }
  delete clean.WISHEM_LEAD_SHEET
  delete clean.WISHEM_UTILIZATION_FILE
  return spawnSync(process.execPath, [join(dir, script), ...args], { encoding: 'utf8', env: { ...clean, ...env } })
}

for (const [script, args] of [
  ['state.mjs', []],
  ['sheet.mjs', ['drop', 'x']],
  ['usage-report.mjs', ['status']],
]) {
  test(`${script} fails with one line when the state folder is missing`, () => {
    const result = run(script, args, { WISHEM_STATE_DIR: missing })
    assert.equal(result.status, 1)
    assert.equal(result.stderr.trim(), `${script.replace('.mjs', '')}: the state folder ${missing} does not exist`)
  })
}

test('sheet.mjs reads lead.md of WISHEM_STATE_DIR', () => {
  const state = join(base, 'state')
  mkdirSync(state)
  writeFileSync(join(state, 'lead.md'), '| a |\n|---|\n| row1 |\n')
  const result = run('sheet.mjs', ['drop', 'row1'], { WISHEM_STATE_DIR: state })
  assert.equal(result.status, 0)
})

test('heavy.mjs runs a command when the state folder is missing', () => {
  const locks = join(base, 'locks')
  mkdirSync(locks)
  const result = run('heavy.mjs', ['true'], { WISHEM_STATE_DIR: missing, WISHEM_LOCK_DIR: locks })
  assert.equal(result.status, 0)
  assert.deepEqual(readdirSync(locks), ['wishem-heavy.lock'])
})
