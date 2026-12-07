// Usage: node --test sheet.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const script = join(import.meta.dirname, 'sheet.mjs')
const sheet = '# Lead\nUpdated: 2026-01-01 00:00 UTC.\n\n| Agent id | Status |\n|---|---|\n| a1 | run |\n| b2 | run |\n'
const run = (...args) => {
  mkdirSync('.superpowers', { recursive: true })
  const file = join(mkdtempSync(join('.superpowers', 'sheet-test-')), 'lead.md')
  writeFileSync(file, sheet)
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, WISHEM_LEAD_SHEET: file },
  })
  return { status: result.status, text: readFileSync(file, 'utf8'), stderr: result.stderr }
}

test('row does not match the header row', () => assert.equal(run('row', 'Agent id', 'x').status, 1))
test('drop does not match the header row', () => assert.equal(run('drop', 'Status').status, 1))
test('row changes a body row', () => assert.match(run('row', 'a1', 'a1 | done').text, /\| a1 \| done \|/))
test('drop removes a body row', () => assert.doesNotMatch(run('drop', 'b2').text, /b2/))
test('warns when the sheet is above 6000 bytes', () => {
  assert.equal(run('add', 'c3 | run').stderr, '')
  assert.match(
    run('add', `c3 | ${'x'.repeat(6000)}`).stderr,
    /^sheet: 6\d\d\d bytes \(target 5000\): move the done rows to the archive/,
  )
})
