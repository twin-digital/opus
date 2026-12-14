// Usage: node --test board.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { after, test } from 'node:test'

mkdirSync('.superpowers', { recursive: true })
const base = resolve(mkdtempSync(join('.superpowers', 'board-test-')))
after(() => rmSync(base, { recursive: true, force: true }))

// Runs the script with a fake `gh`. It records its GH_ORG, its arguments, and its input.
const board = (pairs, fail) => {
  const bin = mkdtempSync(join(base, 'bin-'))
  const log = join(bin, 'calls')
  writeFileSync(
    join(bin, 'gh'),
    `#!/usr/bin/env node
import { appendFileSync, readFileSync } from 'node:fs'
const args = process.argv.slice(2)
const input = args.includes('--input') ? readFileSync(0, 'utf8') : ''
appendFileSync(${JSON.stringify(log)}, JSON.stringify({ org: process.env.GH_ORG, args, input }) + '\\n')
if (${JSON.stringify(fail ?? '')}) { process.stderr.write(${JSON.stringify(fail ?? '')}); process.exit(1) }
if (args.includes('--paginate') && args.at(-1).includes('"PVTI_known"')) console.log('321')
`,
  )
  chmodSync(join(bin, 'gh'), 0o755)
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_ORG: 'other' }
  const result = spawnSync(process.execPath, [join(import.meta.dirname, 'board.mjs'), ...pairs], {
    encoding: 'utf8',
    env,
    timeout: 20_000,
  })
  const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse) : []
  return { ...result, calls }
}

const patch = (id, option) => ({
  org: 'twin-digital',
  args: ['api', '--method', 'PATCH', `orgs/twin-digital/projectsV2/6/items/${id}`, '--input', '-'],
  input: JSON.stringify({ fields: [{ id: 451429469, value: option }] }),
})

test('sets each status of a number ID with one REST update', { timeout: 120_000 }, () => {
  const { status, stdout, stderr, calls } = board(['1=todo', '2=progress', '3=blocked', '4=done'])
  assert.equal(status, 0, stderr)
  assert.equal(stdout, '1 todo\n2 progress\n3 blocked\n4 done\n')
  assert.deepEqual(calls, [patch(1, 'd9fe5c0f'), patch(2, 'f04b0216'), patch(3, '6e1cb228'), patch(4, 'f27ade21')])
})

test('finds the number of a node ID with a REST read and then updates the item', { timeout: 60_000 }, () => {
  const { status, stdout, stderr, calls } = board(['PVTI_known=done'])
  assert.equal(status, 0, stderr)
  assert.equal(stdout, 'PVTI_known done\n')
  assert.deepEqual(calls, [
    {
      org: 'twin-digital',
      args: [
        'api',
        '--paginate',
        '-X',
        'GET',
        'orgs/twin-digital/projectsV2/6/items?per_page=100',
        '--jq',
        '.[] | select(.node_id == "PVTI_known") | .id',
      ],
      input: '',
    },
    patch(321, 'f27ade21'),
  ])
})

test('makes no update for a node ID that the project does not have', { timeout: 60_000 }, () => {
  const { status, stdout, stderr, calls } = board(['PVTI_gone=done'])
  assert.equal(status, 1)
  assert.equal(stdout, '')
  assert.match(stderr, /the project has no item PVTI_gone/)
  assert.equal(calls.length, 1)
})

test('makes no call for a wrong status or a wrong ID', { timeout: 120_000 }, () => {
  for (const [pair, message] of [
    ['1=finished', /unknown status: finished/],
    ['1=toString', /unknown status: toString/],
    ['1', /unknown status: undefined/],
    ['abc=done', /not an item ID: abc/],
    ['PVTI_a"b=done', /not an item ID: PVTI_a"b/],
  ]) {
    const { status, stderr, calls } = board([pair])
    assert.equal(status, 1, pair)
    assert.match(stderr, message)
    assert.deepEqual(calls, [], pair)
  }
})

test('exits 1 with the error of gh when the update fails', { timeout: 60_000 }, () => {
  const { status, stdout, stderr } = board(['1=done'], 'gh: Not Found (HTTP 404)')
  assert.equal(status, 1)
  assert.equal(stdout, '')
  assert.match(stderr, /gh: Not Found \(HTTP 404\)/)
})
