// Usage: node --test logger-check.test.mjs
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { run } from './control-fixture.mjs'
import { ensureLogger } from './logger-check.mjs'
import { fresh } from './control-fixture.mjs'

const base = mkdtempSync(join(tmpdir(), 'logger-check-test-'))
after(() => rmSync(base, { recursive: true, force: true }))
const folder = (csv = true) => {
  const dir = mkdtempSync(join(base, 'state-'))
  if (csv) writeFileSync(join(dir, 'resources.csv'), 'time\n')
  return dir
}

test('it starts the logger and gives a note when no logger process runs', () => {
  const dir = folder()
  const started = []
  const line = ensureLogger({ stateDir: dir, running: () => false, start: (out) => started.push(out) })
  assert.deepEqual(started, [join(dir, 'resource-log.out')])
  assert.match(line, /^RESOURCE LOG started again: no logger ran/)
  assert.match(readFileSync(join(dir, 'resource-log.out'), 'utf8'), /^\S+ resource-log started again by the hook$/m)
})

test('it does nothing when a logger runs, or when the folder has no resources.csv', () => {
  const start = () => assert.fail('started')
  assert.equal(ensureLogger({ stateDir: folder(), running: () => true, start }), '')
  assert.equal(ensureLogger({ stateDir: folder(false), running: () => false, start }), '')
})

test('the dispatch hook of the lead starts the logger again with the script of WISHEM_LOGGER_SCRIPT, and a subagent does not', () => {
  const dir = fresh()
  writeFileSync(join(dir, 'resources.csv'), 'time\n')
  const bin = mkdtempSync(join(base, 'bin-'))
  writeFileSync(join(bin, 'pgrep'), '#!/bin/sh\nexit 1\n')
  chmodSync(join(bin, 'pgrep'), 0o755)
  const marker = join(dir, 'logger-started')
  const script = join(bin, 'logger.mjs')
  writeFileSync(script, `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(marker)}, 'x')\n`)
  writeFileSync(join(dir, 'control/limits.json'), JSON.stringify({ gates: { hookCheck: false }, caps: { total: 9 } }))
  const extra = { PATH: `${bin}:${process.env.PATH}`, WISHEM_LOGGER_SCRIPT: script }
  const call = JSON.stringify({ tool_name: 'Agent', tool_input: { subagent_type: 'fixer', prompt: 'Fix it.' } })
  const sub = JSON.stringify({
    tool_name: 'Agent',
    agent_id: 'a1',
    tool_input: { subagent_type: 'fixer', prompt: 'x' },
  })
  run(dir, 'flow-hook.mjs', [], sub, extra)
  assert.ok(!existsSync(marker))
  const result = run(dir, 'flow-hook.mjs', [], call, extra)
  assert.match(JSON.parse(result.out).hookSpecificOutput.additionalContext, /^RESOURCE LOG started again/m)
  const end = Date.now() + 15_000
  while (!existsSync(marker) && Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
  assert.ok(existsSync(marker))
})
