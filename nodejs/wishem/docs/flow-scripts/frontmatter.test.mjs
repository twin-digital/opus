// Usage: node --test frontmatter.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { format, list, parse } from './frontmatter.mjs'

test('a comment, a quoted value, and a value with a number sign', () => {
  const { meta, body } = parse(
    '---\nto: brief   # brief | lead | both\nsource: owner (#521 note)\nref: #1705\nowner-said: "stop # now"\n---\nThe text.\n',
  )
  assert.deepEqual(meta, { to: 'brief', source: 'owner (#521 note)', ref: '#1705', 'owner-said': 'stop # now' })
  assert.equal(body, 'The text.')
})

test('format and parse give the same values', () => {
  const meta = { id: 'R-001', said: 'a # b', ref: '#12', empty: '' }
  assert.deepEqual(parse(format(meta, 'Body\nline 2')), { meta, body: 'Body\nline 2' })
  assert.deepEqual(list('a, b ,c'), ['a', 'b', 'c'])
})

test('refuses a file with no block, a bad line, and a key two times', () => {
  assert.throws(() => parse('no block'), /no frontmatter/)
  assert.throws(() => parse('---\nnot a pair\n---\n'), /line 2/)
  assert.throws(() => parse('---\na: 1\na: 2\n---\n'), /two times/)
})
