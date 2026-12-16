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
  roleSource,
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
test('a first line with a role and other text gives the exact first line', () => {
  assert.equal(
    roleFault({ brief: 'Role: implementer. Issue: #1866. Read the brief.\nMore.' }),
    'write the first line as exactly "Role: implementer", with no other text. Put the other text on the next lines. The first line is "Role: implementer. Issue: #1866. Read the brief.".',
  )
  assert.equal(
    roleFault({ brief: 'Role: fixer (sonnet)\nFix it.' }),
    'write the first line as exactly "Role: fixer", with no other text. Put the other text on the next lines. The first line is "Role: fixer (sonnet)".',
  )
})
test('a first line with no role gives the form and the roles', () => {
  assert.match(
    roleFault({ agent: 'fixer', brief: 'Role:\nFix it.' }),
    /^write the first line as exactly "Role: <name>" with one role \(roles: planner, .*\)\. The first line is "Role:"\.$/,
  )
  assert.match(roleFault({ brief: 'Role: (fixer)' }), /^write the first line as exactly "Role: <name>" with one role/)
  assert.equal(roleFault({ brief: 'Roles: none' }), null)
})
test('a Role line that names no role gives the form and the roles', () => {
  assert.match(
    roleFault({ brief: 'Role: implementor' }),
    /^write the first line as exactly "Role: <name>" with one role \(roles: planner, .*\)\. The first line is "Role: implementor"\.$/,
  )
  assert.match(
    roleFault({ agent: 'fixer', brief: 'Role: toString' }),
    /^write the first line as exactly "Role: <name>"/,
  )
})

test('each role with a custom agent is a role with models', () => {
  for (const role of AGENT_ROLES) assert.ok(Object.hasOwn(ROLE_MODELS, role), role)
  assert.ok(!AGENT_ROLES.includes('diagnosis') && !AGENT_ROLES.includes('other'))
})

test('the model must be one that the role permits, as a short name or a full name', () => {
  assert.equal(modelFault('sublead', 'sonnet'), null)
  assert.equal(modelFault('sublead', 'claude-sonnet-5-5'), null)
  assert.equal(modelFault('plan-fix', 'opus'), null)
  assert.equal(
    modelFault('sublead', 'opus'),
    'the role sublead uses the model sonnet, not opus. Give model "sonnet" on the Agent call.',
  )
  assert.equal(
    modelFault('other', 'gpt'),
    'the role other uses the model sonnet or haiku, not gpt. Give model "sonnet" on the Agent call.',
  )
})
test('the model text names how the hook found the role', () => {
  assert.equal(
    modelFault('other', 'opus', undefined, 'the brief has no Role line, so the role is other'),
    'the role other (the brief has no Role line, so the role is other) uses the model sonnet or haiku, not opus. Give model "sonnet" on the Agent call.',
  )
  assert.equal(
    modelFault('task-review', 'opus', undefined, 'from the agent task-review'),
    'the role task-review (from the agent task-review) uses the model sonnet, not opus. Give model "sonnet" on the Agent call.',
  )
})
test('roleSource names the agent, the Role line, or no Role line', () => {
  assert.equal(roleSource({ agent: 'fixer', brief: 'Role: fixer' }), 'from the agent fixer')
  assert.equal(
    roleSource({ agent: 'general-purpose', brief: 'Role: diagnosis\nGo.' }),
    'from the line "Role: diagnosis"',
  )
  assert.equal(roleSource({ brief: 'Role: planner' }), 'from the line "Role: planner"')
  assert.equal(
    roleSource({ agent: 'general-purpose', brief: 'Find it.' }),
    'the brief has no Role line, so the role is other',
  )
  assert.equal(roleSource(), 'the brief has no Role line, so the role is other')
})
test('an owner rule permits only its roles and its models', () => {
  assert.equal(modelFault('diagnosis', 'fable', '2026-12-07'), null)
  assert.match(modelFault('diagnosis', 'fable'), /^the role diagnosis uses the model sonnet, not fable\./)
  assert.match(modelFault('diagnosis', 'fable', '2020-01-01'), /^the role diagnosis uses the model sonnet, not fable\./)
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

test('a general-purpose agent can take the role of a new agent, and no other custom agent role', () => {
  assert.equal(roleFault({ agent: 'general-purpose', brief: 'Role: finisher\n' }), null)
  assert.notEqual(roleFault({ agent: 'general-purpose', brief: 'Role: fixer\n' }), null)
})
