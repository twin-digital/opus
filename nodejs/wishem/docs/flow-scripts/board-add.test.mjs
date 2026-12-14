// Usage: node --test board-add.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

mkdirSync('.superpowers', { recursive: true })
const base = resolve(mkdtempSync(join('.superpowers', 'board-add-test-')))

// Runs the script with a fake `gh` that records its arguments and its GH_ORG.
const boardAdd = (args, fail) => {
  const bin = mkdtempSync(join(base, 'bin-'))
  const log = join(bin, 'calls')
  writeFileSync(
    join(bin, 'gh'),
    `#!/usr/bin/env node
import { appendFileSync } from 'node:fs'
appendFileSync(${JSON.stringify(log)}, JSON.stringify([process.env.GH_ORG, ...process.argv.slice(2)]) + '\\n')
if (${JSON.stringify(fail ?? '')}) { process.stderr.write(${JSON.stringify(fail ?? '')}); process.exit(1) }
console.log('PVTI_abc')
`,
  )
  chmodSync(join(bin, 'gh'), 0o755)
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_ORG: 'other' }
  const result = spawnSync(process.execPath, [join(import.meta.dirname, 'board-add.mjs'), ...args], {
    encoding: 'utf8',
    env,
    timeout: 30_000,
  })
  const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse) : []
  return { ...result, calls }
}

test('adds the issue to the project with one REST call and prints the ID of the item', () => {
  const { status, stdout, stderr, calls } = boardAdd(['2110'])
  assert.equal(status, 0, stderr)
  assert.equal(stdout, 'PVTI_abc\n')
  assert.deepEqual(calls, [
    [
      'twin-digital',
      'api',
      '--method',
      'POST',
      'orgs/twin-digital/projectsV2/6/items',
      '-f',
      'type=Issue',
      '-f',
      'owner=twin-digital',
      '-f',
      'repo=opus',
      '-F',
      'number=2110',
      '--jq',
      '.node_id',
    ],
  ])
})

test('makes no call and exits 2 for an argument that is not one issue number', () => {
  for (const args of [[], ['https://github.com/twin-digital/opus/issues/1'], ['1', '2']]) {
    const { status, stderr, calls } = boardAdd(args)
    assert.equal(status, 2, args.join(' '))
    assert.match(stderr, /^usage: node board-add\.mjs <issue number>$/m)
    assert.deepEqual(calls, [])
  }
})

test('exits 1 with the error of gh when the call fails', () => {
  const { status, stdout, stderr } = boardAdd(['2110'], 'gh: Not Found (HTTP 404)')
  assert.equal(status, 1)
  assert.equal(stdout, '')
  assert.equal(stderr, 'board-add: gh: Not Found (HTTP 404)\n')
})
