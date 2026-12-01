// Usage: node --test read-limit.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fit } from './read-limit.mjs'

const block = (label, count, first = 1) => ({
  label,
  first,
  lines: Array.from({ length: count }, (_, i) => `text ${first + i} ${'x'.repeat(30 + (i % 5))}`),
})
const bytes = (text) => Buffer.byteLength(text)

test('a total under the limit prints whole and is not truncated', () => {
  const { text, truncated } = fit([{ label: 'a', first: 1, lines: ['one', 'two'] }], ['NOTE: n'])
  assert.equal(truncated, false)
  assert.equal(text, '==> a <==\n1  one\n2  two\nNOTE: n')
})
test('a plain block prints no line numbers', () => {
  const { text } = fit([{ label: 'p', first: 1, plain: true, lines: ['one', 'two'] }])
  assert.equal(text, '==> p <==\none\ntwo')
})
test('a cut output is at most the limit and has whole lines only', () => {
  for (const max of [3000, 3500, 4096, 5000, 12000]) {
    const { text, truncated } = fit([block('a', 600), block('b', 50)], ['NOTE: kept'], max)
    assert.equal(truncated, true)
    assert.ok(bytes(text) <= max, `${bytes(text)} > ${max}`)
    for (const line of text.split('\n').filter((l) => /^ *\d+  /.test(l))) assert.match(line, /x$/)
    assert.match(text, /NOTE: kept$/)
    const content = text.split('\n').filter((l) => !/^(CUT|NOT PRINTED|NOTE)/.test(l))
    assert.ok(bytes(content.join('\n')) <= max - 2048, 'the printed lines fit the budget')
  }
})
test('the footer has at most 12 entries and counts the rest', () => {
  const blocks = Array.from({ length: 40 }, (_, i) => block(`b${i}`, 20))
  const { text } = fit(blocks, [], 3000)
  const footer = text.split('\n').filter((l) => /^(CUT|NOT PRINTED|\.\.\.)/.test(l))
  assert.equal(footer.length, 13)
  assert.match(footer.at(-1), /^\.\.\. \d+ more ranges not printed$/)
})
test('a long label is shortened at its start, so that its end stays', () => {
  const label = `${'p/'.repeat(80)}file.md:1-20 (D1)`
  const { text } = fit([block('a', 300), block(label, 3)], [], 3000)
  assert.match(text, /^NOT PRINTED: \.\.\.p\/.*file\.md:1-20 \(D1\); continue from line 1$/m)
})
