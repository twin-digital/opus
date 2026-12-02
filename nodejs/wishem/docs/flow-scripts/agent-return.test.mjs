// Usage: node --test agent-return.test.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { agentReturn } from './agent-return.mjs'

const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})
const temp = () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'agent-return-test-')))
  temps.push(dir)
  return dir
}

// A worktree (a git repository) with files in .superpowers/.
const makeTree = (files) => {
  const tree = temp()
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: tree })
  mkdirSync(join(tree, '.superpowers'))
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(tree, '.superpowers', name, '..'), { recursive: true })
    writeFileSync(join(tree, '.superpowers', name), text)
  }
  return tree
}

test('copies the files of the top folder and not the folder ci', () => {
  const tree = makeTree({ 'a.txt': 'A', 'b.mjs': 'B', 'c.json': 'C', 'd.txt.bak': 'D', 'ci/e.txt': 'E' })
  const dest = temp()
  const result = agentReturn([tree, dest])
  assert.equal(result.code, 0)
  assert.deepEqual(readdirSync(dest).sort(), ['a.txt', 'b.mjs', 'c.json', 'd.txt.bak'])
  assert.match(result.output, new RegExp(join(dest, 'a.txt')))
})
test('creates the destination folder', () => {
  const tree = makeTree({ 'a.txt': 'A' })
  const dest = join(temp(), 'new', 'folder')
  assert.equal(agentReturn([tree, dest]).code, 0)
  assert.equal(readFileSync(join(dest, 'a.txt'), 'utf8'), 'A')
})
test('does not overwrite a file with different content and adds a suffix', () => {
  const tree = makeTree({ 'a.txt': 'new' })
  const dest = temp()
  writeFileSync(join(dest, 'a.txt'), 'old')
  const result = agentReturn([tree, dest])
  assert.equal(result.code, 0)
  assert.equal(readFileSync(join(dest, 'a.txt'), 'utf8'), 'old')
  const copies = readdirSync(dest).filter((name) => name !== 'a.txt')
  assert.equal(copies.length, 1)
  assert.match(copies[0], /^a-.+\.txt$/)
  assert.equal(readFileSync(join(dest, copies[0]), 'utf8'), 'new')
})
test('copies a file with the same content as an existing file only once', () => {
  const tree = makeTree({ 'a.txt': 'same' })
  const dest = temp()
  writeFileSync(join(dest, 'a.txt'), 'same')
  agentReturn([tree, dest])
  agentReturn([tree, dest])
  assert.deepEqual(readdirSync(dest), ['a.txt'])
})
test('repeats with different content without losing a copy', () => {
  const dest = temp()
  for (const text of ['one', 'two', 'three']) agentReturn([makeTree({ 'a.txt': text }), dest])
  assert.equal(readdirSync(dest).length, 3)
})
test('prints the git status and at most 10 lines', () => {
  const tree = makeTree({})
  for (let i = 0; i < 30; i += 1) writeFileSync(join(tree, `f${i}.txt`), 'x')
  for (let i = 0; i < 30; i += 1) writeFileSync(join(tree, '.superpowers', `r${i}.txt`), 'x')
  const result = agentReturn([tree, temp()])
  assert.ok(result.output.split('\n').length <= 10)
  assert.match(result.output, /\?\? /)
})
test('prints the status of the tree', () => {
  const tree = makeTree({ 'a.txt': 'A' })
  writeFileSync(join(tree, 'x.txt'), 'x')
  assert.match(agentReturn([tree, temp()]).output, /\?\? x\.txt/)
})
test('refuses a worktree that does not exist', () => {
  const result = agentReturn([join(temp(), 'missing'), temp()])
  assert.equal(result.code, 1)
  assert.match(result.output, /does not exist/)
  assert.match(result.output, /isolated agent with no tracked change loses its worktree/)
  assert.match(result.output, /transcript/)
  assert.equal(result.output.split('\n').length, 1)
})
test('refuses a worktree with no .superpowers folder', () => {
  const tree = temp()
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: tree })
  const result = agentReturn([tree, temp()])
  assert.equal(result.code, 1)
  assert.match(result.output, /no \.superpowers/)
})
test('refuses a destination inside the worktree', () => {
  const tree = makeTree({ 'a.txt': 'A' })
  const result = agentReturn([tree, join(tree, 'out')])
  assert.equal(result.code, 1)
  assert.match(result.output, /inside the worktree/)
})
test('needs two arguments', () => {
  assert.equal(agentReturn([temp()]).code, 2)
})

test('copies the files of subfolders and keeps the relative path', () => {
  const tree = makeTree({
    'top.txt': 'T',
    'sub/a.txt': 'A',
    'sub/deep/b.mjs': 'B',
    'sub/c.json': 'C',
    'sub/ci/skip.txt': 'S',
  })
  const dest = temp()
  const result = agentReturn([tree, dest])
  assert.equal(result.code, 0)
  assert.equal(readFileSync(join(dest, 'top.txt'), 'utf8'), 'T')
  assert.equal(readFileSync(join(dest, 'sub', 'a.txt'), 'utf8'), 'A')
  assert.equal(readFileSync(join(dest, 'sub', 'deep', 'b.mjs'), 'utf8'), 'B')
  assert.deepEqual(readdirSync(join(dest, 'sub')).sort(), ['a.txt', 'c.json', 'deep'])
})
test('files of the same name in different subfolders do not collide', () => {
  const tree = makeTree({ 'x/a.txt': 'X', 'y/a.txt': 'Y' })
  const dest = temp()
  agentReturn([tree, dest])
  assert.equal(readFileSync(join(dest, 'x', 'a.txt'), 'utf8'), 'X')
  assert.equal(readFileSync(join(dest, 'y', 'a.txt'), 'utf8'), 'Y')
})
test('refuses a destination that is a symbolic link into the worktree', () => {
  const tree = makeTree({ 'a.txt': 'A' })
  const link = join(temp(), 'link')
  symlinkSync(tree, link)
  const result = agentReturn([tree, join(link, 'out')])
  assert.equal(result.code, 1)
  assert.match(result.output, /inside the worktree/)
  assert.deepEqual(readdirSync(tree).sort(), ['.git', '.superpowers'])
})
test('copies a changed file with a suffix only once', () => {
  const tree = makeTree({ 'a.txt': 'new' })
  const dest = temp()
  writeFileSync(join(dest, 'a.txt'), 'old')
  agentReturn([tree, dest])
  const second = agentReturn([tree, dest])
  assert.equal(readdirSync(dest).length, 2)
  assert.match(second.output, /nothing new to copy/)
})
test('caps the copied lines at 5 and the output at 10 lines', () => {
  const files = {}
  for (let i = 0; i < 30; i += 1) files[`r${i}.txt`] = `x${i}`
  const tree = makeTree(files)
  for (let i = 0; i < 30; i += 1) writeFileSync(join(tree, `f${i}.txt`), 'x')
  const lines = agentReturn([tree, temp()]).output.split('\n')
  assert.equal(lines.length, 10)
  assert.equal(lines.filter((line) => line.startsWith('copied ')).length, 4)
  assert.equal(lines.filter((line) => /^\.\.\. \d+ more$/.test(line)).length, 2)
})

test('copies each kind of file of at most 1 MB', () => {
  const tree = makeTree({ 'a.ts': 'A', 'b.json': 'B', 'sub/c.sql': 'C' })
  const dest = temp()
  agentReturn([tree, dest])
  assert.deepEqual(readdirSync(dest).sort(), ['a.ts', 'b.json', 'sub'])
})
test('leaves out a file of more than 1 MB and prints the number', () => {
  const tree = makeTree({ 'small.txt': 'S' })
  writeFileSync(join(tree, '.superpowers', 'big.bin'), Buffer.alloc(1024 * 1024 + 1))
  writeFileSync(join(tree, '.superpowers', 'edge.bin'), Buffer.alloc(1024 * 1024))
  const dest = temp()
  const result = agentReturn([tree, dest])
  assert.deepEqual(readdirSync(dest).sort(), ['edge.bin', 'small.txt'])
  assert.match(result.output, /left out 1 file/)
})
test('leaves out triage-test-*, ci, quiet, and node_modules folders', () => {
  const tree = makeTree({
    'keep.txt': 'K',
    'triage-test-1/a.txt': 'A',
    'ci/b.txt': 'B',
    'quiet/c.txt': 'C',
    'node_modules/d.txt': 'D',
    'sub/ci/e.txt': 'E',
    'cite.txt': 'F',
  })
  const dest = temp()
  const result = agentReturn([tree, dest])
  assert.deepEqual(readdirSync(dest).sort(), ['cite.txt', 'keep.txt'])
  assert.match(result.output, /left out 5 file/)
})
test('follows no symbolic link and counts it as left out', () => {
  const tree = makeTree({ 'real.txt': 'R' })
  const outside = temp()
  writeFileSync(join(outside, 'secret.txt'), 'S')
  symlinkSync(join(outside, 'secret.txt'), join(tree, '.superpowers', 'link.txt'))
  symlinkSync(outside, join(tree, '.superpowers', 'linkdir'))
  const dest = temp()
  const result = agentReturn([tree, dest])
  assert.deepEqual(readdirSync(dest).sort(), ['real.txt'])
  assert.match(result.output, /left out 2 file/)
})
test('prints left out 0 when nothing is left out', () => {
  const tree = makeTree({ 'a.txt': 'A' })
  assert.match(agentReturn([tree, temp()]).output, /left out 0 file/)
})
test('copies a file named like a skipped folder', () => {
  const tree = makeTree({ 'triage-test-report.txt': 'T', ci: 'C', quiet: 'Q', node_modules: 'N' })
  const dest = temp()
  assert.equal(agentReturn([tree, dest]).code, 0)
  assert.deepEqual(readdirSync(dest).sort(), ['ci', 'node_modules', 'quiet', 'triage-test-report.txt'])
})
test('leaves out each file below a skipped folder, also in its subfolders', () => {
  const tree = makeTree({ 'triage-test-run/f.txt': 'F', 'ci/deep/g.txt': 'G', 'x/quiet/h/i.txt': 'H', 'keep.txt': 'K' })
  const dest = temp()
  assert.match(agentReturn([tree, dest]).output, /left out 3 file/)
  assert.deepEqual(readdirSync(dest).sort(), ['keep.txt'])
})
test('refuses a .superpowers that is a symbolic link', () => {
  const outside = temp()
  writeFileSync(join(outside, 'secret.txt'), 'S')
  const tree = temp()
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: tree })
  symlinkSync(outside, join(tree, '.superpowers'))
  const dest = temp()
  const result = agentReturn([tree, dest])
  assert.equal(result.code, 1)
  assert.match(result.output, /symbolic link/)
  assert.deepEqual(readdirSync(dest), [])
})

test('prints the number of copied files with the number of left out files', () => {
  const tree = makeTree({ 'a.txt': 'A', 'b.ts': 'B', 'triage-test-x/c.txt': 'C' })
  assert.match(agentReturn([tree, temp()]).output, /^left out 1 file\(s\), copied 2 file\(s\)$/m)
})
