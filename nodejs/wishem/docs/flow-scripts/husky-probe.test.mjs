// Usage: node --test husky-probe.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { probe } from './husky-probe.mjs'

const docs = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(join(docs, rel), 'utf8')

test('without HUSKY=0 the pre-commit and pre-push hooks run', () => {
  assert.deepEqual(probe({ HUSKY: undefined }), { preCommit: true, prePush: true })
})

test('with HUSKY=0 `git commit` and `git push` start no hook', () => {
  assert.deepEqual(probe({ HUSKY: '0' }), { preCommit: false, prePush: false })
})

test('the flow documents name HUSKY=0 as the means of the rule "do not run the hooks"', () => {
  assert.match(read('autonomous-flow.md'), /HUSKY=0/)
  assert.match(read('flow/lead-card.md'), /HUSKY=0/)
  assert.match(read('flow/starting-the-lead.md'), /HUSKY=0/)
  assert.match(read('flow/scripts.md'), /husky-probe\.mjs/)
})
