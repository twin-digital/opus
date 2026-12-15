// Usage: node --test husky-probe.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { test } from 'node:test'

const docs = join(dirname(fileURLToPath(import.meta.url)), '..')
const script = join(docs, 'flow-scripts', 'husky-probe.mjs')

// Top level, in a child: an import that runs the probe calls process.exit, which drops the tests of this file.
const imported = spawnSync(
  process.execPath,
  ['--input-type=module', '-e', `await import(${JSON.stringify(pathToFileURL(script).href)}); console.log('imported')`],
  { env: { ...process.env, HUSKY: '0' }, encoding: 'utf8', timeout: 60_000 },
)
assert.equal(imported.stdout, 'imported\n', 'an import of husky-probe.mjs must not run the probe')
const { probe } = await import('./husky-probe.mjs')
const read = (rel) => readFileSync(join(docs, rel), 'utf8')

test('without HUSKY=0 the pre-commit and pre-push hooks run', () => {
  assert.deepEqual(probe({ HUSKY: undefined }), { preCommit: true, prePush: true })
})

test('with HUSKY=0 `git commit` and `git push` start no hook', () => {
  assert.deepEqual(probe({ HUSKY: '0' }), { preCommit: false, prePush: false })
})

test('each hook result comes from its own marker', () => {
  assert.deepEqual(probe({ HUSKY: undefined }, ['pre-commit']), { preCommit: true, prePush: false })
  assert.deepEqual(probe({ HUSKY: undefined }, ['pre-push']), { preCommit: false, prePush: true })
})

test('git variables of the caller do not move the probe to another repository', () => {
  assert.deepEqual(probe({ HUSKY: '0', GIT_DIR: '/nonexistent/.git' }), { preCommit: false, prePush: false })
})

const cli = (huskyValue, extraEnv = {}) => {
  const env = { ...process.env, ...extraEnv }
  if (huskyValue === undefined) delete env.HUSKY
  else env.HUSKY = huskyValue
  return spawnSync(process.execPath, [script], {
    env,
    encoding: 'utf8',
    timeout: 60_000,
  })
}

test('the command prints one line and exits 1 in a session with no HUSKY=0, and 0 with HUSKY=0', () => {
  const off = cli(undefined)
  assert.equal(off.status, 1)
  assert.equal(off.stdout, 'HUSKY=: pre-commit RAN, pre-push RAN\n')
  const on = cli('0')
  assert.equal(on.status, 0)
  assert.equal(on.stdout, 'HUSKY=0: pre-commit not run, pre-push not run\n')
})

test('the command exits 2 with one line on stderr when the probe fails', () => {
  const r = cli('0', { PATH: '/nonexistent' })
  assert.equal(r.status, 2)
  assert.equal(r.stdout, '')
  assert.match(r.stderr, /^husky-probe failed: .+\n$/)
})

test('the flow documents name HUSKY=0 as the means of the rule "do not run the hooks"', () => {
  assert.match(read('autonomous-flow.md'), /HUSKY=0/)
  assert.match(read('flow/lead-card.md'), /HUSKY=0/)
  assert.match(read('flow/starting-the-lead.md'), /HUSKY=0/)
  assert.match(read('flow/scripts.md'), /husky-probe\.mjs/)
})
