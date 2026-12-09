// Usage: node --test role.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AGENT_ROLES,
  ROLE_MODELS,
  briefOwnerRule,
  briefRole,
  dispatchRole,
  modelFault,
  roleFault,
  slotKind,
} from './role.mjs'

test('the role is the name of the agent when that name is a role', () => {
  assert.equal(dispatchRole({ agent: 'fixer', brief: 'Fix T3-I1.' }), 'fixer')
  assert.equal(dispatchRole({ agent: 'fixer', brief: 'Role: implementer' }), 'fixer')
  assert.equal(dispatchRole({ agent: 'planner', brief: '' }), 'planner')
})
test('with no such agent, the role is the Role line of the brief', () => {
  assert.equal(dispatchRole({ agent: 'general-purpose', brief: 'Role: diagnosis\nFind the cause.' }), 'diagnosis')
  assert.equal(dispatchRole({ brief: '\n  Role:  planner  \nMore.' }), 'planner')
  assert.equal(dispatchRole({ agent: 'Explore', brief: 'Role: scout' }), 'scout')
})
test('with no agent of a role and no Role line, the role is other', () => {
  assert.equal(dispatchRole({ agent: 'general-purpose', brief: 'Find the cause.' }), 'other')
  assert.equal(dispatchRole({ brief: 'The Role: fixer is in the middle of a line.' }), 'other')
  assert.equal(dispatchRole({}), 'other')
  assert.equal(dispatchRole(), 'other')
  assert.equal(dispatchRole({ agent: 'toString' }), 'other')
})
test('only the first line of the brief can be the Role line, and it has one name', () => {
  assert.equal(briefRole('Role: fixer\nRole: planner'), 'fixer')
  assert.equal(briefRole('Role: fixer\r\nFix it.'), 'fixer')
  assert.equal(briefRole('Review this brief:\nRole: fixer'), undefined)
  assert.equal(dispatchRole({ brief: 'Review this brief:\nRole: fixer' }), 'other')
  assert.equal(roleFault({ agent: 'flow-review', brief: 'Review this brief:\nRole: fixer' }), null)
  assert.equal(briefRole('Role: two words'), undefined)
  assert.equal(briefRole(undefined), undefined)
  assert.equal(briefOwnerRule('Role: diagnosis\nOwner-rule: 2026-12-07'), '2026-12-07')
  assert.equal(briefOwnerRule('Role: diagnosis'), undefined)
})

test('an agent and a Role line that disagree are a fault', () => {
  assert.equal(
    roleFault({ agent: 'fixer', brief: 'Role: implementer' }),
    'the agent fixer and the line "Role: implementer" disagree',
  )
  assert.equal(roleFault({ agent: 'fixer', brief: 'Role: fixer' }), null)
  assert.equal(roleFault({ agent: 'fixer', brief: 'Fix it.' }), null)
})
test('a general-purpose dispatch with a role that has a custom agent is a fault', () => {
  for (const agent of [undefined, 'general-purpose', 'Explore']) {
    assert.match(roleFault({ agent, brief: 'Role: sublead' }), /^the role sublead has a custom agent: start the agent/)
  }
  assert.equal(roleFault({ agent: 'general-purpose', brief: 'Role: diagnosis' }), null)
  assert.equal(roleFault({ brief: 'Role: planner' }), null)
  assert.equal(roleFault({ brief: 'No role line.' }), null)
  assert.equal(roleFault(), null)
})
test('a first line that starts with Role: and has other text is a fault', () => {
  assert.equal(
    roleFault({ brief: 'Role: fixer (sonnet)\nFix it.' }),
    'the first line "Role: fixer (sonnet)" is not "Role: <name>" with one name and no other text',
  )
  assert.match(roleFault({ agent: 'fixer', brief: 'Role:\nFix it.' }), /^the first line "Role:" is not/)
  assert.equal(roleFault({ brief: 'Roles: none' }), null)
})
test('a Role line that names no role is a fault', () => {
  assert.match(
    roleFault({ brief: 'Role: implementor' }),
    /^the line "Role: implementor" names no role \(roles: planner, /,
  )
  assert.match(roleFault({ agent: 'fixer', brief: 'Role: toString' }), /names no role/)
})

test('each role with a custom agent is a role with models', () => {
  for (const role of AGENT_ROLES) assert.ok(Object.hasOwn(ROLE_MODELS, role), role)
  assert.ok(!AGENT_ROLES.includes('diagnosis') && !AGENT_ROLES.includes('other'))
})

test('the model must be one that the role permits, as a short name or a full name', () => {
  assert.equal(modelFault('sublead', 'sonnet'), null)
  assert.equal(modelFault('sublead', 'claude-sonnet-5-5'), null)
  assert.equal(modelFault('plan-fix', 'opus'), null)
  assert.equal(modelFault('sublead', 'opus'), 'model opus is not permitted for the role sublead (permitted: sonnet)')
  assert.match(modelFault('other', 'gpt'), /^model gpt is not permitted for the role other/)
})
test('an owner rule permits only its roles and its models', () => {
  assert.equal(modelFault('diagnosis', 'fable', '2026-12-07'), null)
  assert.match(modelFault('diagnosis', 'fable'), /^model fable is not permitted/)
  assert.match(modelFault('diagnosis', 'fable', '2020-01-01'), /^model fable is not permitted/)
  assert.equal(
    modelFault('sublead', 'opus', '2026-12-07'),
    'the owner rule 2026-12-07 does not permit the model opus for the role sublead (roles: diagnosis, audit, other; models: fable)',
  )
  assert.match(modelFault('diagnosis', 'opus', '2026-12-07'), /does not permit the model opus/)
})

test('slotKind: a plain role takes an implementation slot', () => {
  for (const role of ['implementer', 'planner', 'final-review', 'gate-runner', 'sublead', 'scout'])
    assert.equal(slotKind({ role }), 'implementation')
})
test('slotKind: the role fable-slot takes a fable slot', () => {
  assert.equal(slotKind({ role: 'fable-slot' }), 'fable')
})
test('slotKind: the Token use mode takes the milestone slot', () => {
  assert.equal(slotKind({ role: 'implementer', forTokenUse: true }), 'milestone')
})
test('slotKind: a delegation takes no slot', () => {
  assert.equal(slotKind({ role: 'final-review', delegation: true }), 'none')
})
test('slotKind: a child of a sublead takes no slot, whatever the role and the mode', () => {
  assert.equal(slotKind({ role: 'implementer', parent: 'a1b2c3' }), 'none')
  assert.equal(slotKind({ role: 'fable-slot', parent: 'a1b2c3' }), 'none')
  assert.equal(slotKind({ role: 'implementer', parent: 'a1b2c3', forTokenUse: true }), 'none')
  assert.equal(slotKind({ role: 'implementer', parent: null }), 'implementation')
})
