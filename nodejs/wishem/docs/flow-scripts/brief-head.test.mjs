// Usage: node --test brief-head.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { briefHead, checkLine } from './brief-head.mjs'
import { argvFaults } from './dispatch-check.mjs'
import { DELEGATION_ROLES, ROLE_MODELS } from './role.mjs'

const IMPLEMENTATION = 'Check: --stability-running <n> --stability-ready <n> --row "<row>"'

test('briefHead() gives the three lines of the default brief head', () => {
  assert.equal(briefHead(), `Role: <role>\nIssue: #<n>\n${IMPLEMENTATION}`)
  assert.equal(briefHead('implementer', 1956), `Role: implementer\nIssue: #1956\n${IMPLEMENTATION}`)
  assert.equal(briefHead('re-review', 1956), 'Role: re-review\nIssue: #1956\nCheck: --delegation --row "<row>"')
})

test('checkLine gives the form of the role', () => {
  assert.equal(checkLine(), IMPLEMENTATION)
  assert.equal(checkLine('implementer'), IMPLEMENTATION)
  assert.equal(checkLine('task-review'), IMPLEMENTATION)
  assert.equal(checkLine('ruling'), 'Check: --delegation --row "<row>"')
  assert.equal(checkLine('fable-slot'), 'Check: --row "<row>"')
})

test('DELEGATION_ROLES are roles that the flow documents with --delegation', () => {
  assert.deepEqual(DELEGATION_ROLES, [
    'ruling',
    'break-test',
    'plan-review',
    'flow-review',
    'final-review',
    'ci-fix-review',
    're-review',
    'test-review',
    'gate-runner',
    'audit',
    'diagnosis',
    'scout',
  ])
  for (const role of DELEGATION_ROLES) assert.ok(Object.hasOwn(ROLE_MODELS, role), role)
})

test('each role of ROLE_MODELS gets a Check line that has no fault, and only DELEGATION_ROLES get --delegation', () => {
  for (const role of Object.keys(ROLE_MODELS)) {
    const line = checkLine(role)
    assert.equal(line.includes('--delegation'), DELEGATION_ROLES.includes(role), role)
    const words = line
      .replace(/^Check: /, '')
      .replace('<row>', 'a row')
      .replaceAll('<n>', '1')
      .match(/"[^"]*"|\S+/g)
      .map((word) => word.replace(/^"|"$/g, ''))
    // The options that the hook gives: the role, the model, the issue, and the counts of the running agents.
    const counts = ['--implementers', '0', '--total', '0', '--fable-running', '0', '--milestone-slot', '0']
    const argv = [
      ...words,
      ...counts,
      ...['--role', role, '--model', ROLE_MODELS[role][0], '--issue-number', '1', '--issue', '1'],
    ]
    assert.deepEqual(argvFaults(argv), [], role)
  }
})
