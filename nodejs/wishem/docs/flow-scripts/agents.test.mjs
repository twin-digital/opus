// Usage: node --test agents.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { readAgents } from './agents.mjs'
import { AGENT_ROLES, ROLE_MODELS } from './role.mjs'

const script = join(import.meta.dirname, 'agents.mjs')
const cli = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' })
const folder = (files) => {
  mkdirSync('.superpowers', { recursive: true })
  const dir = resolve(mkdtempSync(join('.superpowers', 'agents-test-')))
  mkdirSync(join(dir, 'shared'))
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
  return dir
}
const agent = (meta, body = 'The role text.') =>
  `---\n${Object.entries({ description: 'One agent.', model: 'sonnet', tools: 'Read, Bash', ...meta })
    .map(([key, value]) => `${key}: ${value}`)
    .join('\n')}\n---\n${body}\n`

test('the folder of the repository has one valid agent for each role of AGENT_ROLES', () => {
  const { agents, faults } = readAgents()
  assert.deepEqual(faults, [])
  assert.deepEqual(Object.keys(agents).sort(), [...AGENT_ROLES].sort())
  for (const [name, item] of Object.entries(agents)) {
    assert.ok(ROLE_MODELS[name].includes(item.model), name)
    assert.equal(item.tools.includes('Agent'), name === 'sublead', name)
    assert.ok(item.prompt.length > 200 && item.description.length > 10, name)
  }
  for (const name of ['ruling', ...AGENT_ROLES.filter((role) => role.endsWith('-review'))]) {
    assert.ok(!agents[name].tools.includes('Edit') && !agents[name].tools.includes('Write'), name)
  }
  for (const name of ['gate-runner', 'implementer', 'fixer', 'sublead', 'finisher']) {
    assert.ok(agents[name].tools.includes('Edit') && agents[name].tools.includes('Write'), name)
  }
  assert.match(agents['task-review'].prompt, /Rules for each review:/)
  assert.doesNotMatch(agents.ruling.prompt, /Rules for each review:/)
})
test('the finisher runs the checks in the foreground, and again on an unfinished run', () => {
  const { finisher } = readAgents().agents
  assert.ok(finisher, 'no finisher agent')
  assert.match(finisher.prompt, /foreground[^\n]*600000 ms/)
  assert.match(finisher.prompt, /exit code 7[^\n]*again/)
  assert.match(finisher.prompt, /check-change\.mjs run[^\n]*exit code 3[^\n]*again/)
  assert.match(finisher.prompt, /Start no background shell and no monitor/)
  assert.equal(finisher.prompt.match(/system can move the call to the background/g)?.length, 2)
  assert.match(finisher.prompt, /80 tool calls/)
})
test('the command prints the JSON of the agents', () => {
  const result = cli()
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout), readAgents().agents)
  assert.equal(result.stdout.trim().split('\n').length, 1)
})
test('the text of a shared file goes at the end of the role text', () => {
  const dir = folder({ 'fixer.md': agent({ name: 'fixer', shared: 'common' }), 'shared/common.md': 'Shared text.\n' })
  const { agents } = readAgents(dir)
  assert.deepEqual(agents.fixer, {
    description: 'One agent.',
    prompt: 'The role text.\n\nShared text.',
    tools: ['Read', 'Bash'],
    model: 'sonnet',
  })
})
test('it reports each fault of a file, and the command then prints no JSON', () => {
  const dir = folder({
    'fixer.md': agent({ name: 'implementer' }),
    'sublead.md': agent({ name: 'sublead', model: 'opus' }),
    'implementer.md': agent({ name: 'implementer', tools: 'Read, Agent' }),
    'ruling.md': agent({ name: 'ruling', model: 'opus', tools: 'Read, Write' }),
    'task-review.md': agent({ name: 'task-review', tools: 'Read, Edit', shared: 'none' }),
    're-review.md': agent({ name: 're-review', tools: '' }, ''),
    'diagnosis.md': agent({ name: 'diagnosis' }),
    'gate-runner.md': 'no frontmatter',
  })
  const { faults } = readAgents(dir)
  for (const pattern of [
    /^fixer\.md: name is not the name of the file$/,
    /^sublead\.md: the role does not permit the model opus \(permitted: sonnet\)$/,
    /^implementer\.md: only the sublead has the tool Agent$/,
    /^ruling\.md: a read-only role has none of the tools Edit, Write/,
    /^task-review\.md: a read-only role has none of the tools/,
    /^task-review\.md: no shared file shared\/none\.md$/,
    /^re-review\.md: no tools$/,
    /^re-review\.md: no role text in the body$/,
    /^diagnosis\.md: name is not in AGENT_ROLES/,
    /^gate-runner\.md: no frontmatter block/,
    /^final-review\.md: the file of this role does not exist$/,
  ]) {
    assert.ok(
      faults.some((fault) => pattern.test(fault)),
      `${pattern} in\n${faults.join('\n')}`,
    )
  }
  const result = cli(dir)
  assert.equal(result.status, 1)
  assert.equal(result.stdout, '')
  assert.match(result.stderr, /^agents\.mjs: /)
})

test('the command line prints the JSON when it runs through a symlink', () => {
  mkdirSync('.superpowers', { recursive: true })
  const link = join(resolve(mkdtempSync(join('.superpowers', 'agents-link-'))), 'agents.mjs')
  symlinkSync(script, link)
  const result = spawnSync(process.execPath, [link], { encoding: 'utf8' })
  assert.equal(result.status, 0)
  assert.ok(Object.keys(JSON.parse(result.stdout)).length > 0)
})
