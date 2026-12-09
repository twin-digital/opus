// Usage: node --test control-ui.test.mjs
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { test } from 'node:test'
import { ENV, fresh } from './control-fixture.mjs'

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
