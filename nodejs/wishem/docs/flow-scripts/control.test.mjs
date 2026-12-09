// Usage: node --test control.test.mjs
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, run } from './control-fixture.mjs'

const control = (dir, ...args) => run(dir, 'control.mjs', args)
const RULE_HEAD = ['rule-add', '--title', 'ports of the owner', '--to', 'brief', '--roles', 'fixer, implementer']
const RULE = [...RULE_HEAD, '--source', 'owner', '--by', 'concierge', 'Use no port from 4771 to 4773.']
const limits = (dir) => JSON.parse(readFileSync(join(dir, 'control/limits.json'), 'utf8'))

test('a rule goes to its roles only, and the change is logged with a note that waits', () => {
  const dir = fresh()
  const add = control(dir, ...RULE)
  assert.match(add.out, /^R-001 written: .*R-001-ports-of-the-owner\.md; note queued$/)
  assert.match(
    control(dir, 'rules', '--role', 'fixer').out,
    /R-001 ports of the owner: Use no port from 4771 to 4773\./,
  )
  assert.equal(control(dir, 'rules', '--role', 'ruling').out, 'no rule for the role ruling')
  assert.match(control(dir, 'rules').out, /^R-001 \[brief; fixer,implementer; until none\] ports of the owner$/)
  assert.match(
    control(dir, 'rule', 'R-001').out,
    /title: ports of the owner[\s\S]*\n\nUse no port from 4771 to 4773\.$/,
  )
  assert.match(
    readFileSync(join(dir, 'control/changes.log'), 'utf8'),
    /concierge: rule R-001 added: ports of the owner/,
  )
  assert.equal(readdirSync(join(dir, 'control/pending-notes')).length, 1)
})

test('a rule past its until time does not apply, and an expired rule keeps its id reserved', () => {
  const dir = fresh()
  control(dir, ...RULE.slice(0, -1), '--until', '2020-01-01T00:00Z', 'Old text.')
  assert.equal(control(dir, 'rules', '--role', 'fixer').out, 'no rule for the role fixer')
  assert.equal(control(dir, 'rule-expire', 'R-001', '--by', 'concierge').code, 0)
  assert.ok(existsSync(join(dir, 'control/rules/expired/R-001-ports-of-the-owner.md')))
  assert.match(control(dir, ...RULE).out, /^R-002 written/)
})

test('a rule for the lead is in the block of the lead and in no brief', () => {
  const dir = fresh()
  control(
    dir,
    'rule-add',
    '--title',
    'the pace',
    '--to',
    'lead',
    '--source',
    'owner',
    '--by',
    'owner',
    'Keep the pace.',
  )
  assert.equal(control(dir, 'rules', '--lead').out, '- R-001 the pace: Keep the pace.')
  assert.equal(control(dir, 'rules', '--role', 'fixer').out, 'no rule for the role fixer')
})

test('check finds a file that does not parse, a bad value, and an id in two files', () => {
  const dir = fresh()
  assert.equal(control(dir, 'check').out, 'CONTROL ok')
  control(dir, ...RULE)
  const rule = readFileSync(join(dir, 'control/rules/R-001-ports-of-the-owner.md'), 'utf8')
  writeFileSync(join(dir, 'control/rules/R-001-copy.md'), rule.replace('to: brief', 'to: nobody'))
  writeFileSync(join(dir, 'control/due/broken.md'), 'no frontmatter')
  const check = control(dir, 'check')
  assert.equal(check.code, 1)
  assert.match(check.out, /to is not one of/)
  assert.match(check.out, /the id R-001 is also in/)
  assert.match(check.out, /broken\.md: no frontmatter/)
})

test('a limit keeps its type, and a value that is not a number is refused', () => {
  const dir = fresh()
  assert.match(control(dir, 'limit', 'caps.total', '8', '--by', 'owner').out, /^caps\.total: 9 -> 8; note queued$/)
  assert.equal(limits(dir).caps.total, 8)
  assert.equal(control(dir, 'limit', 'caps.total', 'many', '--by', 'owner').code, 1)
  assert.equal(control(dir, 'limit', 'caps.none', '1', '--by', 'owner').code, 1)
  assert.equal(limits(dir).caps.total, 8)
})

test('a write with no --by changes nothing', () => {
  const dir = fresh()
  assert.equal(control(dir, 'limit', 'caps.total', '7').code, 1)
  assert.equal(limits(dir).caps.total, 9)
  assert.equal(control(dir, ...RULE_HEAD, '--source', 'owner', 'A text.').code, 1)
  assert.deepEqual(readdirSync(join(dir, 'control/rules')), [])
  assert.equal(control(dir, 'switch', 'hold', 'on').code, 1)
  assert.ok(!existsSync(join(dir, 'control/hold')))
  assert.ok(!existsSync(join(dir, 'control/changes.log')))
})

test('a switch is a file, and each change of it is logged', () => {
  const dir = fresh()
  assert.equal(control(dir, 'switch', 'hold', 'on', '--by', 'concierge').out, 'hold on; note queued')
  assert.ok(existsSync(join(dir, 'control/hold')))
  assert.equal(control(dir, 'switch', 'hold', 'off', '--by', 'concierge').out, 'hold off; note queued')
  assert.ok(!existsSync(join(dir, 'control/hold')))
  assert.equal(control(dir, 'switch', 'other', 'on', '--by', 'concierge').code, 1)
  assert.equal(control(dir, 'switch', 'hold', 'maybe', '--by', 'concierge').code, 1)
  assert.match(readFileSync(join(dir, 'control/changes.log'), 'utf8'), /switch hold on\n.*switch hold off\n$/)
})

test('a note with a local path, an address, or a key is refused', () => {
  const dir = fresh()
  const key = `ghp_${'a1b2'.repeat(4)}`
  for (const text of ['see /workspace/x/y', 'the address 192.0.2.12 is down', `token ${key}`]) {
    const result = control(dir, 'note', text)
    assert.equal(result.code, 1, text)
    assert.match(result.out, /^note refused: the note holds /)
  }
  const fit = 'Owner rule: cap 8 (see nodejs/wishem/docs/flow-scripts/dispatch-check.mjs).'
  assert.equal(control(dir, 'note', fit).out, 'note queued')
  assert.equal(control(dir, 'notes-flush').out, 'notes posted 0, left 1')
})

test('commit records a change that was made by hand, and refuses a folder with a fault', () => {
  const dir = fresh()
  assert.equal(control(dir, 'commit', '--by', 'concierge', 'due item pace: every 4h').out, 'note queued')
  writeFileSync(join(dir, 'control/due/broken.md'), 'no frontmatter')
  const bad = control(dir, 'commit', '--by', 'concierge', 'a second change')
  assert.equal(bad.code, 1)
  assert.match(bad.err, /the control folder has faults/)
  assert.doesNotMatch(readFileSync(join(dir, 'control/changes.log'), 'utf8'), /a second change/)
})

test('a command that does not exist prints the usage', () => {
  const result = control(fresh(), 'nothing')
  assert.equal(result.code, 1)
  assert.match(result.err, /^control\.mjs: usage: /)
})

test('rules --role gives the role as role.mjs gives it for the hook', () => {
  const dir = fresh()
  control(dir, ...RULE)
  assert.match(control(dir, 'rules', '--role', 'implementer').out, /R-001 ports of the owner/)
  assert.equal(control(dir, 'rules', '--role', 'diagnosis').out, 'no rule for the role diagnosis')
})
