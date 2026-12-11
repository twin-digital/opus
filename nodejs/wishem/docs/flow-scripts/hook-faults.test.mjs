import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh } from './control-fixture.mjs'
import { appendFault, FAULTS_FILE, FAULTS_HEADER, faultRow } from './hook-faults.mjs'

const NOW = new Date('2026-12-10T01:02:03.456Z')
const row = (reason, extra = {}) => ({ hook: 'flow-hook', kind: 'usage', reason, now: NOW, ...extra })
const csv = (dir) => join(dir, FAULTS_FILE)
const errorLog = (dir) => join(dir, 'control/hook-errors.log')

test('the constants name the file and the header', () => {
  assert.equal(FAULTS_FILE, 'hook-faults.csv')
  assert.equal(FAULTS_HEADER, 'time,hook,class,reason')
})

test('faultRow gives one line with the ISO time, the hook, the class, and the quoted reason', () => {
  assert.equal(faultRow(row('bad option')), '2026-12-10T01:02:03.456Z,flow-hook,usage,"bad option"')
  assert.equal(
    faultRow(row('stop', { hook: 'lead-slot-hook', kind: 'stop' })),
    '2026-12-10T01:02:03.456Z,lead-slot-hook,stop,"stop"',
  )
})

test('faultRow without now uses the current time', () => {
  assert.match(
    faultRow({ hook: 'flow-hook', kind: 'gate', reason: 'x' }),
    /^\d{4}-\d\d-\d\dT[\d:.]+Z,flow-hook,gate,"x"$/,
  )
})

test('faultRow doubles each quote', () => {
  assert.equal(faultRow(row('say "hi"')).split(',usage,')[1], '"say ""hi"""')
})

test('faultRow makes each run of white space one space and trims', () => {
  const line = faultRow(row('  one\n two\t\tthree\r\n  '))
  assert.equal(line.split(',usage,')[1], '"one two three"')
  assert.ok(!line.includes('\n'))
})

test('faultRow cuts a reason of 300 characters to 160 before it doubles the quotes', () => {
  const reason = `"Role: <name>" ${'x'.repeat(300)}`
  const cell = faultRow(row(reason)).split(',usage,')[1]
  assert.ok(cell.startsWith('"') && cell.endsWith('"'))
  assert.ok(cell.includes('""Role: <name>""'))
  const inner = cell.slice(1, -1).replaceAll('""', '"')
  assert.equal(inner.length, 160)
  assert.equal(inner, reason.slice(0, 160))
})

test('appendFault writes the header and the row to a new file', () => {
  const dir = fresh()
  appendFault(dir, row('first'))
  assert.equal(readFileSync(csv(dir), 'utf8'), `${FAULTS_HEADER}\n${faultRow(row('first'))}\n`)
})

test('appendFault writes the header to an empty file', () => {
  const dir = fresh()
  writeFileSync(csv(dir), '')
  appendFault(dir, row('first'))
  assert.equal(readFileSync(csv(dir), 'utf8'), `${FAULTS_HEADER}\n${faultRow(row('first'))}\n`)
})

test('appendFault adds no second header to a file with rows', () => {
  const dir = fresh()
  appendFault(dir, row('first'))
  appendFault(dir, row('second', { kind: 'gate' }))
  const lines = readFileSync(csv(dir), 'utf8').split('\n')
  assert.deepEqual(lines, [FAULTS_HEADER, faultRow(row('first')), faultRow(row('second', { kind: 'gate' })), ''])
})

test('appendFault adds no header to a file with rows and no header', () => {
  const dir = fresh()
  writeFileSync(csv(dir), 'old row\n')
  appendFault(dir, row('first'))
  assert.equal(readFileSync(csv(dir), 'utf8'), `old row\n${faultRow(row('first'))}\n`)
})

test('a folder in the place of the CSV gives one line in hook-errors.log and no throw', () => {
  const dir = fresh()
  mkdirSync(csv(dir))
  assert.doesNotThrow(() => appendFault(dir, row('first', { hook: 'lead-slot-hook' })))
  const lines = readFileSync(errorLog(dir), 'utf8').trim().split('\n')
  assert.equal(lines.length, 1)
  assert.match(lines[0], /^\d{4}-\d\d-\d\dT[\d:.]+Z lead-slot-hook: hook-faults: \S/)
})

test('a fault of the error log does not throw', () => {
  const dir = fresh()
  mkdirSync(csv(dir))
  mkdirSync(errorLog(dir))
  assert.doesNotThrow(() => appendFault(dir, row('first')))
  assert.ok(existsSync(errorLog(dir)))
})
