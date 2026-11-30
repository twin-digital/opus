// Usage: node --test finish-check.test.mjs
// Run from the root of a worktree.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

const script = join(import.meta.dirname, 'finish-check.mjs')

// A fake pnpm: every command passes, except `openspec validate` in the mode that the test sets.
const fakePnpm = `#!${process.execPath}
const args = process.argv.slice(2).join(' ')
if (!args.startsWith('exec openspec validate')) process.exit(0)
const mode = process.env.FAKE_OPENSPEC
if (mode === 'kill') process.kill(process.pid, 'SIGKILL')
if (mode === 'changes-fail' && !args.includes('--specs')) process.exit(1)
process.exit(0)
`

const openspecLines = (mode) => {
  mkdirSync('.superpowers', { recursive: true })
  const bin = mkdtempSync(join('.superpowers', 'finish-check-test-'))
  writeFileSync(join(bin, 'pnpm'), fakePnpm)
  chmodSync(join(bin, 'pnpm'), 0o755)
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${resolve(bin)}:${process.env.PATH}`, FAKE_OPENSPEC: mode },
  })
  return result.stdout.split('\n').filter((line) => line.includes('openspec validate'))
}

test('passes when specs and changes validate', () => assert.deepEqual(openspecLines('ok'), ['PASS openspec validate']))
test('fails when a change does not validate', () =>
  assert.match(openspecLines('changes-fail').join('\n'), /^FAIL openspec validate/))
test('fails when the command is killed', () =>
  assert.match(openspecLines('kill').join('\n'), /^FAIL openspec validate/))
