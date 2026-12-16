// Usage: node --test rate-limit.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeRefusal, execGh, isRefused } from './rate-limit.mjs'

const RESET = '2026-12-08T00:43:23Z'
const GRAPHQL = JSON.stringify({ data: { rateLimit: { limit: 5000, remaining: 0, resetAt: RESET } } })
const CORE = JSON.stringify({ limit: 5000, remaining: 0, reset: Date.parse(RESET) / 1000 })
const failure = (stderr) => Object.assign(new Error(`Command failed: gh\n${stderr}`), { stderr, stdout: '' })

const fake = ({ stderr, graphql = GRAPHQL, core = CORE }) => {
  const calls = []
  const exec = (command, args) => {
    calls.push(args.join(' '))
    const isGraphql = args.some((arg) => arg.includes('rateLimit'))
    if (!isGraphql && args[1] !== 'rate_limit') throw failure(stderr)
    const answer = isGraphql ? graphql : core
    if (answer instanceof Error) throw answer
    return answer
  }
  return { exec, calls }
}
const thrown = (args, options) => {
  const { exec, calls } = fake(options)
  try {
    execGh(args, {}, exec)
  } catch (error) {
    return { error, calls }
  }
  throw new Error('no error')
}

test('isRefused knows the messages of a refused call', () => {
  for (const text of [
    'gh: API rate limit exceeded for installation ID 1. (HTTP 403)',
    'GraphQL: API rate limit already exceeded for user ID 1.',
    'You have exceeded a secondary rate limit.',
  ]) {
    assert.equal(isRefused(text), true, text)
  }
  assert.equal(isRefused('HTTP 404: Not Found'), false)
  assert.equal(isRefused('unknown owner type'), false)
})

test('a refused project call names the GraphQL limit and the time of the reset', () => {
  const stderr = 'gh: API rate limit exceeded (HTTP 403)'
  const { error, calls } = thrown(['project', 'item-add', '6'], { stderr })
  const line = 'GitHub GraphQL rate limit: 0 of 5000 left, reset at 2026-12-08T00:43:23.000Z'
  assert.equal(error.stderr, `${line}: ${stderr}`)
  assert.ok(error.message.startsWith(line))
  assert.match(calls[1], /^api graphql .*rateLimit/)
})

test('a refused REST call names the core limit', () => {
  const { error, calls } = thrown(['api', 'repos/o/r'], { stderr: 'gh: API rate limit exceeded (HTTP 403)' })
  assert.match(error.stderr, /^GitHub REST rate limit: 0 of 5000 left, reset at 2026-12-08T00:43:23\.000Z: /)
  assert.match(calls[1], /^api rate_limit/)
})

test('a GraphQL message of another command reads the GraphQL limit', () => {
  const { error } = thrown(['pr', 'ready', '1'], { stderr: 'GraphQL: API rate limit exceeded' })
  assert.match(error.stderr, /^GitHub GraphQL rate limit/)
})

test('the REST read of the limit is the fallback of the GraphQL query', () => {
  const core = JSON.stringify({ limit: 5000, remaining: 12, reset: 60 })
  const { exec, calls } = fake({ graphql: new Error('refused'), core })
  const found = describeRefusal(['api', 'graphql'], 'API rate limit exceeded', exec)
  assert.equal(found.resetAt, 60_000)
  assert.match(calls[1], /rate_limit --jq \.resources\.graphql/)
})

test('a limit that is not readable still gives a line', () => {
  const { exec } = fake({ core: new Error('no') })
  const found = describeRefusal(['api', 'x'], 'API rate limit exceeded', exec)
  assert.equal(found.resetAt, undefined)
  assert.equal(found.line, 'GitHub REST rate limit: the state is not readable')
})

test('an answer with no reset time is not readable', () => {
  const { exec } = fake({ graphql: '{}', core: '{}' })
  const found = describeRefusal(['api', 'graphql'], 'API rate limit exceeded', exec)
  assert.equal(found.line, 'GitHub GraphQL rate limit: the state is not readable')
})

test('a secondary limit has no reset time and needs no read', () => {
  const { exec, calls } = fake({})
  const found = describeRefusal(['api', 'x'], 'You have exceeded a secondary rate limit', exec)
  assert.equal(found.resetAt, undefined)
  assert.match(found.line, /secondary rate limit/)
  assert.deepEqual(calls, [])
})

test('another error stays as it is and reads no limit', () => {
  const { error, calls } = thrown(['api', 'x'], { stderr: 'HTTP 404' })
  assert.equal(error.stderr, 'HTTP 404')
  assert.equal(calls.length, 1)
})

test('a call that passes returns the output', () => {
  assert.equal(
    execGh(['api', 'x'], {}, () => 'out'),
    'out',
  )
})
