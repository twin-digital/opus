// Usage: node --test lead-card.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const docs = join(dirname(fileURLToPath(import.meta.url)), '..')
const card = readFileSync(join(docs, 'flow', 'lead-card.md'), 'utf8')

const headings = (file) =>
  new Set(
    readFileSync(join(docs, file), 'utf8')
      .split('\n')
      .filter((line) => /^#{1,6} /.test(line))
      .map((line) => line.replace(/^#+ /, '').trim()),
  )

const indexLines = card
  .split('\n')
  .slice(card.split('\n').indexOf('## The index') + 1)
  .filter((line) => line.startsWith('- ') && line.includes(' > '))

test('the card has an index', () => {
  assert.ok(indexLines.length > 20)
})

test('each index line names a file and a section that exist', () => {
  for (const line of indexLines) {
    const match = /`([^`]+)` > "([^"]+)"/.exec(line)
    assert.ok(match, `bad index line: ${line}`)
    const [, file, section] = match
    assert.ok(headings(file).has(section), `no section "${section}" in ${file}: ${line}`)
  }
})
