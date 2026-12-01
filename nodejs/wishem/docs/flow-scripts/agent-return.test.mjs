// Usage: node --test agent-return.test.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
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
  for (const [name, text] of Object.entries(files)) writeFileSync(join(tree, '.superpowers', name), text)
  return tree
}

test('copies the txt and mjs files and no other file', () => {
  const tree = makeTree({ 'a.txt': 'A', 'b.mjs': 'B', 'c.json': 'C', 'd.txt.bak': 'D' })
  const dest = temp()
  const result = agentReturn([tree, dest])
  assert.equal(result.code, 0)
  assert.deepEqual(readdirSync(dest).sort(), ['a.txt', 'b.mjs'])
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
