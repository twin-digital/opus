// Usage: node --test read-limit.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fit, isError, LIMIT, sliceBytes } from './read-limit.mjs'

const block = (path, count, from = 1, text = (i) => `text ${i} ${'x'.repeat(30 + (i % 5))}`) => ({
  label: `${path}:${from}-${from + count - 1}`,
  first: from,
  path,
  from,
  to: from + count - 1,
  lines: Array.from({ length: count }, (_, i) => text(from + i)),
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
test('the tail block is last, after the notes', () => {
  const { text } = fit([block('a.md', 2)], ['NOTE: n'], {
    tail: { label: 't', first: 1, plain: true, lines: ['stat'] },
  })
  assert.match(text, /NOTE: n\n==> t <==\nstat$/)
})
test('the total counts bytes: a text of multi-byte characters stays at the limit', () => {
  const wide = (i) => `${i} ${'é€'.repeat(40)}`
  for (const max of [3000, 4096, 9000]) {
    const { text, truncated } = fit([block('a.md', 400, 1, wide), block('b.md', 50, 1, wide)], ['NOTE: é'], { max })
    assert.equal(truncated, true)
    assert.ok(bytes(text) <= max, `${bytes(text)} > ${max}`)
  }
})
test('a cut output has whole lines, the notes, and the arguments for the rest', () => {
  for (const max of [3000, 3500, 4096, 5000, 12000]) {
    const { text, truncated } = fit([block('a.md', 600), block('b.md', 400)], ['NOTE: kept'], { max })
    assert.equal(truncated, true)
    assert.ok(bytes(text) <= max, `${bytes(text)} > ${max}`)
    for (const line of text.split('\n').filter((l) => /^ *\d+  /.test(l))) assert.match(line, /x$/)
    assert.match(text, /^NOTE: kept$/m)
    const cut = /^CUT: a\.md:1-600 after line (\d+); rest: a\.md:(\d+)-600$/m.exec(text)
    assert.ok(cut, text)
    assert.equal(Number(cut[2]), Number(cut[1]) + 1)
    assert.match(text, /^NOT PRINTED: b\.md:1-400; read: b\.md:1-400$/m)
    assert.match(text, /^READ THE REST: node \S*read-many\.mjs a\.md:\d+-600 b\.md:1-400$/m)
  }
})
test('a part that fits prints after a part that does not', () => {
  const { text } = fit([block('a.md', 10), block('big.md', 2000), block('c.md', 3)], [], { max: 5000 })
  assert.match(text, /^==> a\.md:1-10 <==$/m)
  assert.match(text, /^==> c\.md:1-3 <==$/m)
  assert.match(text, /^(CUT|NOT PRINTED): big\.md:1-2000/m)
})
test('a path in the footer stays whole', () => {
  const path = `${'dir/'.repeat(60)}file.md`
  const { text } = fit([block('a.md', 300), block(path, 300)], [], { max: 3000 })
  assert.ok(text.includes(`read: ${path}:1-300`))
})
test('the footer lists at most 20 parts, counts the rest, and keeps the command with all arguments', () => {
  const blocks = Array.from({ length: 40 }, (_, i) => block(`f${i}.md`, 20))
  const { text } = fit(blocks, [], { max: 6000 })
  assert.ok(bytes(text) <= 6000)
  assert.match(text, /^and \d+ more$/m)
  const command = text.split('\n').find((l) => l.startsWith('READ THE REST'))
  for (let i = 0; i < 40; i += 1) {
    if (!text.includes(`==> f${i}.md:`)) assert.ok(command.includes(`f${i}.md:1-20`), `f${i}`)
  }
})
test('a note list that is too long ends with a count and sets overflow', () => {
  const notes = Array.from({ length: 200 }, (_, i) => `NOT FOUND: note number ${i} ${'n'.repeat(80)}`)
  const { text, overflow } = fit([block('a.md', 3)], notes)
  assert.equal(overflow, true)
  assert.ok(bytes(text) <= LIMIT)
  assert.match(text, /^and \d+ more$/m)
})
test('a line over 8 KB prints cut with its byte range and the argument for the rest', () => {
  const { text } = fit([block('a.md', 1, 7, () => 'é'.repeat(10_000))])
  const marker = /\[bytes 0-(\d+) of 20000; rest: a\.md:7@(\d+)-(\d+)\]$/m.exec(text)
  assert.ok(marker, text.slice(-200))
  assert.equal(marker[1], marker[2])
  assert.equal(Number(marker[1]) % 2, 0)
  assert.equal(Number(marker[3]), Number(marker[2]) + 8192)
})
test('sliceBytes moves both ends down to whole characters', () => {
  assert.deepEqual(sliceBytes('aé€b', 0, 2), { text: 'a', from: 0, to: 1, total: 7 })
  assert.deepEqual(sliceBytes('aé€b', 1, 6), { text: 'é€', from: 1, to: 6, total: 7 })
})
test('EMPTY, SKIPPED, and WHOLE are no errors', () => {
  assert.equal(isError('EMPTY: a'), false)
  assert.equal(isError('SKIPPED: a'), false)
  assert.equal(isError('WHOLE: a'), false)
  assert.equal(isError('NOT FOUND: a'), true)
  assert.equal(isError('NOTE: a'), true)
})
test('a path with a space is quoted in the command', () => {
  const { text } = fit([block('a b.md', 300), block('c d.md', 300)], [], { max: 3000 })
  assert.match(text, /^READ THE REST: .* 'a b\.md:\d+-300' 'c d\.md:1-300'$/m)
})
