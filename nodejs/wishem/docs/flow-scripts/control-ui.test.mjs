// Usage: node --test control-ui.test.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ENV, fresh } from './control-fixture.mjs'

// The metrics scan reads transcripts under HOME: a test gives it an empty home.
process.env.HOME = mkdtempSync(join(tmpdir(), 'ui-home-'))
// The release action builds a snapshot: it reads this folder, not the real repository.
process.env.WISHEM_REPO_DIR = mkdtempSync(join(tmpdir(), 'ui-repo-'))

test('the page reads with no token, and it writes only with the token and the right host', async () => {
  Object.assign(process.env, ENV, { WISHEM_STATE_DIR: fresh() })
  const { makeServer } = await import('./control-ui.mjs')
  const probe = makeServer('secret', 0)
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const { port } = probe.address()
  await new Promise((resolve) => probe.close(resolve))
  const server = makeServer('secret', port)
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${port}`
  const call = (name, body, token) =>
    fetch(`${base}/api/${name}`, { method: 'POST', headers: { 'x-token': token ?? '' }, body: JSON.stringify(body) })
  const state = async () => (await fetch(`${base}/api/state`)).json()
  try {
    assert.match(await (await fetch(base)).text(), /Wishem control/)
    assert.equal((await state()).limits.caps.total, 9)
    assert.equal((await call('limit', { path: 'caps.total', value: '8' })).status, 403)
    assert.equal((await state()).limits.caps.total, 9)
    assert.equal((await call('limit', { path: 'caps.total', value: '8' }, 'secret')).status, 200)
    const rule = { title: 'a test rule', to: 'both', roles: 'all', body: 'Do the test.' }
    assert.equal((await call('rule', rule, 'secret')).status, 200)
    assert.equal((await call('rule', { title: 'bad', to: 'nobody', body: 'x' }, 'secret')).status, 400)
    assert.equal((await call('due', { id: 'check', every: '2h', on: true, body: 'Check.' }, 'secret')).status, 200)
    const mail = { kind: 'request', priority: 'next', body: 'From the page.' }
    assert.equal((await call('mail-send', mail, 'secret')).status, 200)
    writeFileSync(
      join(process.env.WISHEM_STATE_DIR, 'control/due/once.md'),
      '---\nid: once\nat: 2020-01-01T00:00Z\non: true\n---\nOnce.\n',
    )
    assert.equal((await call('due-done', { id: 'once' }, 'secret')).status, 200)
    assert.equal(existsSync(join(process.env.WISHEM_STATE_DIR, 'control/due/once.md')), false)
    assert.equal(existsSync(join(process.env.WISHEM_STATE_DIR, 'control/due/done/once.md')), true)
    assert.equal((await call('nothing', {}, 'secret')).status, 404)
    const after = await state()
    assert.equal(after.limits.caps.total, 8)
    assert.equal(after.rules[0].meta.source, 'owner (page)')
    assert.equal(after.due[0].id, 'check')
    assert.equal(after.mail.lead[0].meta.from, 'owner')
    assert.match(after.changes.join('\n'), /owner \(page\): limit caps\.total: 9 -> 8/)
    const options = { port, host: '127.0.0.1', path: '/api/state', headers: { host: 'other.example' } }
    const other = await new Promise((resolve) => request(options, resolve).end())
    assert.equal(other.statusCode, 403)
  } finally {
    server.close()
  }
})

test('the page gives the work snapshot at /api/work and the metrics at /api/metrics', async () => {
  const state = process.env.WISHEM_STATE_DIR
  mkdirSync(join(state, 'work'), { recursive: true })
  writeFileSync(join(state, 'work/state.json'), JSON.stringify({ at: 5, current: [{ number: 77 }], leftovers: [] }))
  const { makeServer } = await import('./control-ui.mjs')
  const server = makeServer('secret', 0)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  server.close()
  const live = makeServer('secret', port)
  await new Promise((resolve) => live.listen(port, '127.0.0.1', resolve))
  try {
    const work = await (await fetch(`http://127.0.0.1:${port}/api/work`)).json()
    assert.deepEqual([work.current[0].number, work.loading, work.localAt], [77, false, 5])
    const metrics = await (await fetch(`http://127.0.0.1:${port}/api/metrics`)).json()
    assert.equal(metrics.days, 14)
    assert.ok(Array.isArray(metrics.github.closed))
    assert.equal(metrics.error, null)
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/work`, { method: 'POST' })).status, 404)
  } finally {
    live.close()
  }
})

test(
  'page: pause, order, and release of a milestone write the file, mail the lead, and call gh once',
  { timeout: 60_000 },
  async () => {
    const dir = process.env.WISHEM_STATE_DIR
    const { makeServer } = await import('./control-ui.mjs')
    const { readControl } = await import('./milestone-control.mjs')
    mkdirSync(join(dir, 'work'), { recursive: true })
    const milestones = [
      { number: 41, title: 'Released', released: true, state: 'todo', marker: 1500 },
      { number: 39, title: 'Held', released: false, state: 'held', marker: 1451 },
      { number: 38, title: 'No marker', released: false, state: 'held', marker: null },
    ]
    writeFileSync(
      join(dir, 'work/state.json'),
      JSON.stringify({ at: Date.now(), milestones, current: [], closed: [], leftovers: [] }),
    )
    const cachedAt = Date.now() - 5_000
    writeFileSync(join(dir, 'work/github.json'), JSON.stringify({ at: cachedAt, data: {} }))
    const bin = mkdtempSync(join(tmpdir(), 'wishem-gh-'))
    writeFileSync(join(bin, 'gh'), `#!/bin/sh\necho "$@" >> ${join(bin, 'calls')}\n`, { mode: 0o755 })
    const path = process.env.PATH
    process.env.PATH = `${bin}:${path}`
    process.env.WISHEM_ORDER_QUIET_MS = '50'
    const server = makeServer('secret', 0)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address()
    server.close()
    const real = makeServer('secret', port)
    await new Promise((resolve) => real.listen(port, '127.0.0.1', resolve))
    const call = async (name, body) =>
      (
        await fetch(`http://127.0.0.1:${port}/api/${name}`, {
          method: 'POST',
          headers: { 'x-token': 'secret' },
          body: JSON.stringify(body),
        })
      ).json()
    try {
      assert.match((await call('milestone-pause', { number: 41, paused: true })).ok, /milestone 41 paused; mail /)
      assert.ok(readControl().paused['41'])
      assert.match((await call('milestone-order', { order: [41, 39] })).ok, /order saved/)
      assert.deepEqual(readControl().order, [41, 39])
      assert.match((await call('milestone-order', { order: [39, 41] })).ok, /order saved/)
      assert.match((await call('milestone-order', { order: [41, 41] })).error, /twice/)
      await new Promise((resolve) => setTimeout(resolve, 200))
      assert.equal(readFileSync(join(dir, 'control/changes.log'), 'utf8').match(/milestone order/g).length, 1)
      const work = await (await fetch(`http://127.0.0.1:${port}/api/work`)).json()
      assert.deepEqual(
        work.milestones.map((m) => [m.number, m.priority, m.paused]),
        [
          [41, 1, true],
          [39, null, false],
          [38, null, false],
        ],
      )
      assert.match((await call('milestone-release', { number: 41 })).error, /already released/)
      assert.match((await call('milestone-release', { number: 38 })).error, /no marker/)
      assert.match((await call('milestone-release', { number: 39 })).ok, /autonomous:ready on #1451/)
      // The release makes the next build read GitHub again: the cache gets a new time.
      const refetched = async () => JSON.parse(readFileSync(join(dir, 'work/github.json'), 'utf8')).at > cachedAt
      for (let waited = 0; waited < 10_000 && !(await refetched()); waited += 50)
        await new Promise((resolve) => setTimeout(resolve, 50))
      assert.equal(await refetched(), true)
      assert.equal(
        readFileSync(join(bin, 'calls'), 'utf8'),
        'api -X POST repos/twin-digital/opus/issues/1451/labels -f labels[]=autonomous:ready\n',
      )
      const { waiting } = await import('./mail-lib.mjs')
      const bodies = waiting('lead')
        .map((item) => item.body)
        .join('\n')
      assert.match(bodies, /milestone 41 paused \(Released\)\. Start no new task/)
      assert.match(bodies, /Milestone order: M41 Released \(paused: M41\)/)
      assert.match(bodies, /released milestone 39 \(Held\)/)
    } finally {
      real.close()
      process.env.PATH = path
      rmSync(bin, { recursive: true, force: true })
    }
  },
)

test('the switch gates.hookCheck has a hint that names the two states', async () => {
  const { LIMIT_HINTS } = await import('./control-ui.mjs')
  assert.match(LIMIT_HINTS['gates.hookCheck'], /^true: the hook runs dispatch-check\.mjs .* false: the lead runs /)
})
