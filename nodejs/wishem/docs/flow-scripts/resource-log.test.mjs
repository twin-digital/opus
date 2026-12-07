// Usage: node --test resource-log.test.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

const script = join(import.meta.dirname, 'resource-log.mjs')
const base = mkdtempSync(join(tmpdir(), 'resource-log-test-'))
const started = []
after(() => {
  for (const child of started) child.kill('SIGKILL')
  rmSync(base, { recursive: true, force: true })
})

const OLD_HEADER =
  'time,mem_mb,mem_max_mb,mem_pct,anon_mb,file_mb,swap_mb,cpu_cores_used,cpu_quota_cores,cpu_pct,throttled_pct,mem_psi_some10,cpu_psi_some10,mem_max_events,oom_kills,heavy_lock_held,heavy_procs,node_procs'
const ADDED = ['cpu_psi_some60', 'cpu_psi_full60', 'mem_psi_some60', 'mem_psi_full60']
const OLD_ROW = '2026-11-28T03:33:02.646Z,10234,10240,99.9,8209,944,0,7.27,8.0,90.9,49.0,0.00,4.28,420,0,1,10,36'

/** Runs the logger until its first sample, and gives the lines of the log. */
const firstSample = async (before) => {
  const state = mkdtempSync(join(base, 'state-'))
  const log = join(state, 'resources.csv')
  if (before !== undefined) writeFileSync(log, before)
  const child = spawn(process.execPath, [script], {
    env: { ...process.env, WISHEM_STATE_DIR: state },
    stdio: 'inherit',
  })
  started.push(child)
  const count = before === undefined ? 2 : before.trim().split('\n').length + 1
  const end = Date.now() + 20_000
  let lines = []
  while (lines.length < count && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, 200))
    try {
      lines = readFileSync(log, 'utf8').trim().split('\n')
    } catch {
      // The logger has not written the file.
    }
  }
  child.kill('SIGKILL')
  assert.equal(lines.length, count)
  return lines
}

test('a new log has the four avg60 columns at its end, with a value in each', async () => {
  const [header, row] = await firstSample()
  assert.equal(header, `${OLD_HEADER},${ADDED.join(',')}`)
  const cells = row.split(',')
  assert.equal(cells.length, header.split(',').length)
  for (const cell of cells.slice(-ADDED.length)) assert.match(cell, /^\d+\.\d+$/)
})

test('a log with the header that has no avg60 columns gets them, and keeps its rows', async () => {
  const [header, old, added] = await firstSample(`${OLD_HEADER}\n${OLD_ROW}\n`)
  assert.equal(header, `${OLD_HEADER},${ADDED.join(',')}`)
  assert.equal(old, `${OLD_ROW},,,,`)
  assert.equal(added.split(',').length, header.split(',').length)
})
