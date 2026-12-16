// Usage: node --test control-fixture.test.mjs
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { test } from 'node:test'
import { fresh, run } from './control-fixture.mjs'

test('run kills a script that passes the time limit and names it', { timeout: 30_000 }, () => {
  const dir = fresh()
  const script = join(dir, 'slow.mjs')
  // It ends by itself, so a run with no limit leaves no process.
  writeFileSync(script, 'setTimeout(() => {}, 10_000)\n')
  assert.throws(() => run(dir, relative(import.meta.dirname, script), [], undefined, {}, 500), /slow\.mjs.*500 ms/)
})
