// Usage: node --test no-gh-project.test.mjs
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { test } from 'node:test'

const docs = join(import.meta.dirname, '..')

const filesIn = (folder) =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules') return []
    const path = join(folder, entry.name)
    return entry.isDirectory() ? filesIn(path) : [path]
  })

const isScript = (path) => path.endsWith('.mjs') && !path.endsWith('.test.mjs')

// Returns the numbers of the lines that use `gh project`.
const hits = (text, script) =>
  text.split('\n').flatMap((line, index) => {
    const used = /\bgh project\b/.test(line) || (script && /\[\s*['"]project['"]\s*,/.test(line))
    return used ? [index + 1] : []
  })

test('no flow script and no flow document uses gh project', () => {
  const scripts = filesIn(import.meta.dirname).filter(isScript)
  const documents = [
    join(docs, 'autonomous-flow.md'),
    ...[join(docs, 'flow'), import.meta.dirname].flatMap(filesIn).filter((path) => path.endsWith('.md')),
  ]
  assert.ok(scripts.length > 0 && documents.length > 1)
  const found = [...scripts, ...documents].flatMap((path) =>
    hits(readFileSync(path, 'utf8'), isScript(path)).map((line) => `${relative(docs, path)}:${line}`),
  )
  assert.deepEqual(found, [], found.join('\n'))
})

test('the match finds each form', () => {
  assert.deepEqual(hits('a\nrun `gh project item-add`', false), [2])
  assert.deepEqual(hits("gh(['project', 'item-add'])", true), [1])
  assert.deepEqual(hits('gh(["project" , "item-add"])', true), [1])
  assert.deepEqual(hits("gh(['project', 'item-add'])", false), [])
})
