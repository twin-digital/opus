// Usage: node --test lead-card.test.mjs
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const docs = join(dirname(fileURLToPath(import.meta.url)), '..')
const card = readFileSync(join(docs, 'flow', 'lead-card.md'), 'utf8')

const headings = (file) => {
  let fenced = false
  const found = new Set()
  for (const line of readFileSync(join(docs, file), 'utf8').split('\n')) {
    if (line.startsWith('```')) fenced = !fenced
    else if (!fenced && /^#{1,6} /.test(line)) found.add(line.replace(/^#+ /, '').trim())
  }
  return found
}

const lines = card.split('\n')
const start = lines.indexOf('## The index')
const end = lines.findIndex((line, i) => i > start && line.startsWith('## '))
const indexLines = lines
  .slice(start + 1, end === -1 ? undefined : end)
  .filter((line) => line.trim() !== '' && !line.startsWith('Read the section'))

test('the card has an index', () => {
  assert.ok(start !== -1, 'no heading "## The index"')
  assert.ok(indexLines.length > 20)
})

test('each index line names a file and a section that exist', () => {
  for (const line of indexLines) {
    const match = /`([^`]+)` > "([^"]+)"/.exec(line)
    assert.ok(match, `bad index line: ${line}`)
    const [, file, section] = match
    assert.ok(existsSync(join(docs, file)), `no file ${file}: ${line}`)
    assert.ok(headings(file).has(section), `no section "${section}" in ${file}: ${line}`)
  }
})
