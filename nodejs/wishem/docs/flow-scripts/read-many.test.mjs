// Usage: node --test read-many.test.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { readMany } from './read-many.mjs'

const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})
const temp = () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'read-many-test-')))
  temps.push(dir)
  return dir
}
const makeRepo = (files) => {
  const repo = temp()
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo })
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(repo, name, '..'), { recursive: true })
    writeFileSync(join(repo, name), text)
  }
  return repo
}
const run = (repo, argv, extra = {}) => readMany(argv, { cwd: repo, ...extra })
const bytes = (text) => Buffer.byteLength(text)

test('prints a file with a header and line numbers', () => {
  const repo = makeRepo({ 'a.txt': 'one\ntwo\nthree\n' })
  const { output, code } = run(repo, ['a.txt'])
  assert.equal(code, 0)
  assert.equal(output, '==> a.txt:1-3 <==\n1  one\n2  two\n3  three')
})
test('prints a range and pads the line numbers', () => {
  const lines = Array.from({ length: 120 }, (_, i) => `l${i + 1}`)
  const repo = makeRepo({ 'a.txt': `${lines.join('\n')}\n` })
  const { output } = run(repo, ['a.txt:98-100'])
  assert.equal(output, '==> a.txt:98-100 <==\n 98  l98\n 99  l99\n100  l100')
})
test('prints several files in the order of the arguments', () => {
  const repo = makeRepo({ 'a.txt': 'A\n', 'b.txt': 'B\n' })
  const { output } = run(repo, ['b.txt', 'a.txt:1-1'])
  assert.ok(output.indexOf('b.txt') < output.indexOf('a.txt'))
  assert.match(output, /1  B/)
  assert.match(output, /1  A/)
})
test('reads a range of a file twice when the arguments name it twice', () => {
  const repo = makeRepo({ 'a.txt': 'A\nB\n' })
  const { output } = run(repo, ['a.txt:1-1', 'a.txt:2-2'])
  assert.match(output, /a\.txt:1-1 <==\n1  A\n==> a\.txt:2-2 <==\n2  B/)
})
test('a missing file is one line, exit 1 at the end, and the other files print', () => {
  const repo = makeRepo({ 'a.txt': 'A\n' })
  const { output, code } = run(repo, ['nope.txt', 'a.txt'])
  assert.equal(code, 1)
  assert.match(output, /^NOT FOUND: nope\.txt$/m)
  assert.match(output, /1  A/)
  assert.ok(output.indexOf('1  A') < output.indexOf('NOT FOUND'))
})
test('a folder is reported as not a file', () => {
  const repo = makeRepo({ 'd/a.txt': 'A\n' })
  const { output, code } = run(repo, ['d'])
  assert.equal(code, 1)
  assert.match(output, /^NOT A FILE: d$/m)
})
test('a range past the end of the file is reported, and a range that ends past it is clamped', () => {
  const repo = makeRepo({ 'a.txt': 'A\nB\n' })
  const past = run(repo, ['a.txt:5-9'])
  assert.equal(past.code, 1)
  assert.match(past.output, /^NOT FOUND: a\.txt:5-9 is past the end \(the file has 2 lines\)$/m)
  const clamp = run(repo, ['a.txt:2-9'])
  assert.equal(clamp.code, 0)
  assert.match(clamp.output, /^==> a\.txt:2-2 \(the file has 2 lines\) <==$/m)
})
test('a bad range is reported and exits 1', () => {
  const repo = makeRepo({ 'a.txt': 'A\nB\n' })
  for (const arg of ['a.txt:0-2', 'a.txt:3-2']) {
    const { output, code } = run(repo, [arg])
    assert.equal(code, 1)
    assert.match(output, /^BAD RANGE: /m)
  }
})
test('a path outside the repository root is refused', () => {
  const outside = temp()
  writeFileSync(join(outside, 'secret.txt'), 'S\n')
  const repo = makeRepo({ 'a.txt': 'A\n' })
  symlinkSync(join(outside, 'secret.txt'), join(repo, 'link.txt'))
  for (const arg of [join(outside, 'secret.txt'), `..${join(outside, 'secret.txt')}`, 'link.txt', '../x']) {
    const { output, code } = run(repo, [arg])
    assert.equal(code, 1, arg)
    assert.match(output, /^REFUSED: /m, arg)
    assert.doesNotMatch(output, /S$/m, arg)
  }
})
test('a path of an allowed folder is read, and a folder with the same prefix is refused', () => {
  const allowed = temp()
  const sibling = `${allowed}-other`
  mkdirSync(sibling)
  temps.push(sibling)
  writeFileSync(join(allowed, 'r.txt'), 'R\n')
  writeFileSync(join(sibling, 'r.txt'), 'X\n')
  const repo = makeRepo({ 'a.txt': 'A\n' })
  const ok = run(repo, [join(allowed, 'r.txt')], { allowed: [allowed] })
  assert.equal(ok.code, 0)
  assert.match(ok.output, /1  R/)
  const refused = run(repo, [join(sibling, 'r.txt')], { allowed: [allowed] })
  assert.equal(refused.code, 1)
  assert.match(refused.output, /^REFUSED: /m)
})
test('the default allowed folder is /workspace/.agent/wishem/ only', () => {
  const repo = makeRepo({ 'a.txt': 'A\n' })
  const refused = run(repo, ['/workspace/.agent/wishem-other/x.txt'])
  assert.match(refused.output, /^REFUSED: /m)
  const allowed = run(repo, ['/workspace/.agent/wishem/no-such-file-for-the-test.txt'])
  assert.match(allowed.output, /^NOT FOUND: /m)
})
test('a file inside the repository by an absolute path is read', () => {
  const repo = makeRepo({ 'a.txt': 'A\n' })
  const { output, code } = run(repo, [join(repo, 'a.txt')])
  assert.equal(code, 0)
  assert.match(output, /1  A/)
})
test('the total is at most 40 KB: cut at a whole line, the rest by argument, exit 3', () => {
  const line = 'x'.repeat(99)
  const text = `${Array.from({ length: 500 }, () => line).join('\n')}\n`
  const repo = makeRepo({ 'big.txt': text, 'next.txt': text, 'last.txt': 'L\n' })
  const { output, code } = run(repo, ['big.txt', 'next.txt', 'last.txt'])
  assert.equal(code, 3)
  assert.ok(bytes(output) <= 40 * 1024, String(bytes(output)))
  const shown = output.split('\n').filter((l) => /^ *\d+  x{99}$/.test(l)).length
  assert.ok(shown > 250 && shown < 500)
  assert.match(output, new RegExp(`^CUT: big\\.txt:1-500 after line \\d+; rest: big\\.txt:\\d+-500$`, 'm'))
  assert.match(output, /^NOT PRINTED: next\.txt:1-500; read: next\.txt:1-500$/m)
  assert.match(output, /^READ THE REST: node \S*read-many\.mjs big\.txt:\d+-500 next\.txt:1-500$/m)
  assert.match(output, /1  L$/m)
})
test('the total counts bytes, not characters', () => {
  const text = `${Array.from({ length: 500 }, () => '€'.repeat(60)).join('\n')}\n`
  const repo = makeRepo({ 'wide.txt': text })
  const { output, code } = run(repo, ['wide.txt'])
  assert.equal(code, 3)
  assert.ok(bytes(output) <= 40 * 1024, String(bytes(output)))
})
test('a line over the limit prints cut, and the byte argument reads the rest', () => {
  const long = 'é'.repeat(12_000)
  const repo = makeRepo({ 'long.txt': `first\n${long}\nlast\n` })
  const cut = run(repo, ['long.txt'])
  const marker = /\[bytes 0-(\d+) of 24000; rest: long\.txt:2@(\d+)-(\d+)\]/.exec(cut.output)
  assert.ok(marker)
  assert.match(cut.output, /3  last$/m)
  const rest = run(repo, [`long.txt:2@${marker[2]}-${marker[3]}`])
  assert.equal(rest.code, 0)
  assert.match(rest.output, new RegExp(`^==> long\\.txt:2@${marker[2]}-${marker[3]} <==$`, 'm'))
  const inside = run(repo, ['long.txt:2@1-2'])
  assert.match(inside.output, /^==> long\.txt:2@0-2 <==\n2  é$/m)
  const euro = makeRepo({ 'e.txt': '€€\n' })
  const bad = run(euro, ['e.txt:1@1-2'])
  assert.equal(bad.code, 1)
  assert.match(bad.output, /^BAD RANGE: /m)
})
test('the byte ranges of a line print every character once', () => {
  const long = 'aé€'.repeat(5000)
  const repo = makeRepo({ 'long.txt': `${long}\n` })
  let from = 0
  let text = ''
  for (let guard = 0; from < Buffer.byteLength(long) && guard < 20; guard += 1) {
    const { output } = run(repo, [`long.txt:1@${from}-${from + 7000}`])
    const [, header, body] = /^==> (.*) <==\n1  (.*)$/s.exec(output)
    const [, start, end] = /@(\d+)-(\d+)$/.exec(header)
    assert.equal(Number(start) <= from, true)
    text += body
    from = Number(end)
  }
  assert.equal(text, long)
})
test('a byte range that ends at or before its start is a bad range', () => {
  const repo = makeRepo({ 'a.txt': 'abcdefghij\n' })
  for (const arg of ['a.txt:1@5-5', 'a.txt:1@5-3']) {
    const { output, code } = run(repo, [arg])
    assert.equal(code, 1)
    assert.equal(output, `BAD RANGE: ${arg}`)
  }
})
test('a chain of the hints of a 30,000-byte line gives each byte', () => {
  const long = Array.from({ length: 3000 }, (_, i) => `${String(i).padStart(4, '0')}éabcd`).join('')
  const repo = makeRepo({ 'long.txt': `${long}\n` })
  let arg = 'long.txt:1'
  let text = ''
  for (let guard = 0; arg !== undefined && guard < 10; guard += 1) {
    const { output } = run(repo, [arg])
    const [, body, marker] = /^==> .* <==\n1  (.*?)(?: \[bytes \d+-\d+ of \d+; rest: (\S+)\])?$/s.exec(output)
    text += body
    arg = marker
  }
  assert.ok(bytes(long) >= 30_000)
  assert.equal(text, long)
})
test('the argument of a marker is quoted when the path has a space', () => {
  const repo = makeRepo({ 'a b.txt': `${'x'.repeat(20_000)}\n` })
  const { output } = run(repo, ['a b.txt'])
  assert.match(output, /rest: 'a b\.txt:1@8192-20000'\]/)
})
test('an empty file prints EMPTY with exit 0, and a line argument is that one line', () => {
  const repo = makeRepo({ 'empty.txt': '', 'a.txt': 'A\nB\nC\n' })
  const empty = run(repo, ['empty.txt'])
  assert.equal(empty.code, 0)
  assert.match(empty.output, /^EMPTY: empty\.txt$/m)
  const line = run(repo, ['a.txt:2'])
  assert.equal(line.output, '==> a.txt:2-2 <==\n2  B')
})
test('a relative path starts at the repository root and the label is repository-relative', () => {
  const repo = makeRepo({ 'd/a.txt': 'A\n' })
  const { output, code } = run(join(repo, 'd'), ['d/a.txt'])
  assert.equal(code, 0)
  assert.match(output, /^==> d\/a\.txt:1-1 <==$/m)
})
test('a cut prints no part of a line', () => {
  const text = `${Array.from({ length: 2000 }, (_, i) => `row${i + 1} ${'y'.repeat(37 + (i % 7))}`).join('\n')}\n`
  const repo = makeRepo({ 'big.txt': text })
  const { output } = run(repo, ['big.txt'])
  for (const l of output.split('\n').filter((x) => /^ *\d+  row/.test(x))) assert.match(l, /y+$/)
  assert.ok(bytes(output) <= 40 * 1024)
})
test('a missing file and a cut together exit 1 and print both lines', () => {
  const repo = makeRepo({ 'big.txt': `${'z'.repeat(99)}\n`.repeat(600) })
  const { output, code } = run(repo, ['big.txt', 'nope.txt'])
  assert.equal(code, 1)
  assert.match(output, /^CUT: /m)
  assert.match(output, /^NOT FOUND: nope\.txt$/m)
})
test('a total under the limit prints whole with exit 0', () => {
  const repo = makeRepo({ 'a.txt': `${'q'.repeat(98)}\n`.repeat(300) })
  const { code, output } = run(repo, ['a.txt'])
  assert.equal(code, 0)
  assert.ok(bytes(output) < 40 * 1024)
  assert.doesNotMatch(output, /CUT:/)
})
test('no argument prints the usage and exits 2', () => {
  const repo = makeRepo({})
  const { output, code } = run(repo, [])
  assert.equal(code, 2)
  assert.match(output, /^usage: /)
})
test('the command line works', () => {
  const repo = makeRepo({ 'a.txt': 'A\n' })
  const script = new URL('./read-many.mjs', import.meta.url).pathname
  const out = execFileSync('node', [script, 'a.txt'], { cwd: repo, encoding: 'utf8' })
  assert.match(out, /1  A/)
})
