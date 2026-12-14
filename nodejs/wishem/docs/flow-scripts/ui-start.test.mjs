import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { uiStartCheck } from './ui-start.mjs'

const NOW = Date.parse('2026-12-14T08:00:00Z')
const HOST_HEADER = 'time,mem_total_mb,used_mb,mem_pct,source'
const hostCsv = (pct, ageMs = 0, now = NOW) =>
  `${HOST_HEADER}\n2026-12-01T00:00:00.000Z,3914,600,99.0,live\n${new Date(now - ageMs).toISOString()},3914,600,${pct},live\n`

/** A temporary state folder with `control/limits.json` and `docker-host.csv`. */
const stateFolder = (t, { csv, uiRuns } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'ui-start-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  if (uiRuns !== undefined) {
    mkdirSync(join(dir, 'control'))
    writeFileSync(join(dir, 'control', 'limits.json'), JSON.stringify({ caps: { uiRuns } }))
  }
  if (csv !== undefined) writeFileSync(join(dir, 'docker-host.csv'), csv)
  return dir
}

const check = (t, containers, options) => uiStartCheck({ stateDir: stateFolder(t, options), now: NOW, containers })

test('the start is refused when caps.uiRuns containers or more run', (t) => {
  const options = { uiRuns: 4, csv: hostCsv(20) }
  assert.deepEqual(check(t, 3, options), { ok: true })
  assert.deepEqual(check(t, 4, options), { ok: false, reason: '4 wishem-playwright containers run, uiRuns 4' })
  assert.equal(check(t, 5, options).ok, false)
})

test('the cap without limits.json is the default of limits.mjs', (t) => {
  assert.equal(check(t, 2, { csv: hostCsv(20) }).ok, true)
  assert.equal(check(t, 3, { csv: hostCsv(20) }).ok, false)
})

test('an unknown container count refuses the start', (t) => {
  assert.deepEqual(check(t, undefined, { csv: hostCsv(20) }), {
    ok: false,
    reason: 'docker gives no count of the wishem-playwright containers',
  })
})

test('the start is refused when mem_pct of the last row of docker-host.csv is above 75', (t) => {
  assert.deepEqual(check(t, 0, { csv: hostCsv('75.0') }), { ok: true })
  assert.deepEqual(check(t, 0, { csv: hostCsv('75.1') }), {
    ok: false,
    reason: 'the memory of the Docker host is 75.1 %, above 75 % (docker-host.csv)',
  })
})

test('no docker-host.csv, a stale row, or a row that is not valid gives a warning and no refusal', (t) => {
  for (const [csv, why] of [
    [undefined, 'no docker-host.csv'],
    [`${HOST_HEADER}\n`, 'docker-host.csv has no valid row'],
    [hostCsv(''), 'docker-host.csv has no valid row'],
    [hostCsv(90, 4 * 60_000), 'the last row of docker-host.csv is 4 min old'],
  ]) {
    const result = check(t, 0, { csv })
    assert.deepEqual(result, {
      ok: true,
      warning: `UI START warning: ${why}; the memory of the Docker host is not checked`,
    })
  }
})

test('the command exits 1 on a refusal and 0 else, with a fake docker', (t) => {
  const dir = stateFolder(t, { uiRuns: 2, csv: hostCsv(20, 0, Date.now()) })
  const run = (names) => {
    writeFileSync(join(dir, 'docker'), `#!/bin/sh\nprintf '${names}'\n`, { mode: 0o755 })
    return spawnSync(process.execPath, [join(import.meta.dirname, 'ui-start.mjs')], {
      encoding: 'utf8',
      timeout: 20_000,
      env: { ...process.env, PATH: `${dir}:${dirname(process.execPath)}`, WISHEM_STATE_DIR: dir },
    })
  }
  const free = run('wishem-playwright-aa\\n')
  assert.equal(free.status, 0)
  assert.equal(free.stdout, 'UI START yes\n')
  const full = run('wishem-playwright-aa\\nwishem-playwright-driver-bb\\n')
  assert.equal(full.status, 1)
  assert.equal(full.stdout, 'UI START refused: 2 wishem-playwright containers run, uiRuns 2\n')
})
