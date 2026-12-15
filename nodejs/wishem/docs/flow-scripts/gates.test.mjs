// Usage: node --test gates.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh } from './control-fixture.mjs'

// gates.mjs reads the state folder at its import, so the test sets it first.
const dir = fresh()
process.env.WISHEM_STATE_DIR = dir
const gates = await import('./gates.mjs')
const report = (change, name, text) => {
  mkdirSync(join(dir, 'reports', change), { recursive: true })
  writeFileSync(join(dir, 'reports', change, name), text)
}

test('the change of a description is its first #<number>', () => {
  assert.equal(gates.changeNumber('#1556 final review'), '1556')
  assert.equal(gates.changeNumber('fixer of #897 T3, see #12'), '897')
  assert.equal(gates.changeNumber('1556 final review'), undefined)
  assert.equal(gates.changeNumber(undefined), undefined)
})
test('the report folder of a change has the number of the change as its name', () => {
  assert.equal(gates.reportFolder('1556-draw-between-ticks'), join(dir, 'reports/1556'))
  assert.equal(gates.reportFolder('1556'), join(dir, 'reports/1556'))
  assert.equal(gates.reportFolder('flow-x'), join(dir, 'reports/flow-x'))
  assert.equal(gates.gateRecordFile('9-x'), join(dir, 'reports/9/gate.json'))
})
test('a rulings file has the name <change>-<step>-rulings.txt and a line that starts with "Ruling "', () => {
  assert.deepEqual(gates.rulingsFiles('40'), [])
  report('40', '40-final-rulings.txt', 'Ruling R1: fix it\nReason: x\n')
  report('40', '40-close-rulings.txt', 'Reason: x\nRuling R1: close\n')
  report('40', '40-plan-rulings.txt', 'The Ruling R1 waits.\n')
  report('40', '40--rulings.txt', 'Ruling R1: x\n')
  report('40', '40-rulings.txt', 'Ruling R1: x\n')
  report('40', 'rulings.txt', 'Ruling R1: x\n')
  report('40', '41-final-rulings.txt', 'Ruling R1: x\n')
  report('40', '40-final-rulings.txt.bak', 'Ruling R1: x\n')
  assert.deepEqual(gates.rulingsFiles('40').sort(), ['40-close-rulings.txt', '40-final-rulings.txt'])
  assert.deepEqual(gates.rulingsFiles('40-name', 'close'), ['40-close-rulings.txt'])
  assert.deepEqual(gates.rulingsFiles('40', 'apply'), [])
})
test('the skip counts are the rows of ruling-skips.csv of the lead and of the subagents', () => {
  assert.deepEqual(gates.skipCounts(), { total: 0, lead: 0, subagent: 0 })
  const line = () => gates.gateLines().find((entry) => entry.startsWith('G2 '))
  assert.match(line(), /; old skips 0 \(lead 0, subagent 0\); /)
  writeFileSync(
    gates.SKIPS_FILE,
    `${gates.SKIPS_HEADER}\na,1,lead,I1,x\n\nb,2,subagent,I1,"the lead, see ""R1"""\nc,2,lead,I2,y\n`,
  )
  assert.deepEqual(gates.skipCounts(), { total: 3, lead: 2, subagent: 1 })
  assert.match(line(), /; old skips 3 \(lead 2, subagent 1\); /)
})
test('the line of G4 names each tool that the gate refuses', () => {
  const line = gates.gateLines().find((entry) => entry.startsWith('G4 '))
  assert.match(line, /refuses an Edit, a Write, a MultiEdit, or a NotebookEdit in the control folder/)
})

test('the line of the held milestones reads released and paused from control/milestones.json', () => {
  const line = () => gates.gateLines().find((entry) => entry.startsWith('held-milestone '))
  assert.match(line(), /control\/milestones\.json/)
  assert.doesNotMatch(line(), /autonomous:ready/)
  assert.match(line(), /released: none/)
  writeFileSync(
    join(dir, 'control/milestones.json'),
    JSON.stringify({ released: [45, 23], order: [45], paused: { 23: { since: 'x', by: 'owner' } } }),
  )
  assert.match(line(), /released: 23, 45; paused: 23\b/)
  writeFileSync(join(dir, 'control/milestones.json'), '{')
  assert.match(line(), /FAULT milestones\.json: not JSON/)
})

test('the line hook-check gives the switch gates.hookCheck', () => {
  const line = () => gates.gateLines().find((entry) => entry.startsWith('hook-check '))
  assert.match(line(), /^hook-check \(flow-hook\.mjs\): .*dispatch-check\.mjs.*; switch gates\.hookCheck: on$/)
  mkdirSync(join(dir, 'control'), { recursive: true })
  writeFileSync(join(dir, 'control/limits.json'), JSON.stringify({ gates: { hookCheck: false } }))
  assert.match(line(), /; switch gates\.hookCheck: OFF$/)
})
