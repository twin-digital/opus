// Usage: node --test lead-card.test.mjs
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { briefHead } from './brief-head.mjs'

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

test('the fenced block of "The brief head" equals briefHead()', () => {
  const from = lines.indexOf('## The brief head')
  assert.ok(from !== -1, 'no heading "## The brief head"')
  const open = lines.findIndex((line, i) => i > from && line.startsWith('```'))
  const close = lines.findIndex((line, i) => i > open && line.startsWith('```'))
  assert.ok(open !== -1 && close !== -1, 'no fenced block in "The brief head"')
  assert.equal(lines.slice(open + 1, close).join('\n'), briefHead())
})

test('autonomous-flow "At a dispatch" links the brief head of the card', () => {
  const flow = readFileSync(join(docs, 'autonomous-flow.md'), 'utf8')
  const item = flow.split('\n').find((line) => line.startsWith('- **At a dispatch**'))
  assert.ok(item, 'no item "At a dispatch"')
  assert.ok(item.includes('(flow/lead-card.md#the-brief-head)'))
})

test('the section "The record" tells the lead agent to add its own faults', () => {
  const from = lines.indexOf('## The record')
  const to = lines.findIndex((line, i) => i > from && line.startsWith('## '))
  assert.ok(from !== -1, 'no heading "## The record"')
  const record = lines.slice(from, to === -1 ? undefined : to).join('\n')
  assert.ok(record.includes('lead-fault.mjs add --source lead'))
})

const section = (file, heading) => {
  const all = readFileSync(join(docs, file), 'utf8').split('\n')
  const from = all.indexOf(heading)
  assert.ok(from !== -1, `no heading "${heading}" in ${file}`)
  const to = all.findIndex((line, i) => i > from && line.startsWith('## '))
  return all.slice(from, to === -1 ? undefined : to).join('\n')
}

test('the section "The merge" names the folder of the flow scripts and the refusal', () => {
  const merge = section('flow/lead-card.md', '## The merge')
  assert.ok(merge.includes('<state>/flow-main/nodejs/wishem/docs/flow-scripts/'))
  assert.ok(merge.includes('NOT run: copy of the flow scripts'))
})

test('the card names the command that writes the no-start lines', () => {
  const turn = section('flow/lead-card.md', '## The turn')
  assert.ok(turn.includes('sheet.mjs no-start <number> "<reason>"'))
})

test('the card names the commands that edit a section of the sheet and forbids sed with a line number', () => {
  const record = section('flow/lead-card.md', '## The record')
  assert.ok(record.includes('sheet.mjs line <section> <match> "<new line>"'))
  assert.ok(record.includes('sheet.mjs append <section> "<line>"'))
  assert.match(record, /Do not use `sed` with a line number on the sheet/)
})

test('step 3 of the dispatch gives the check to the hook', () => {
  const step = section('flow/lead-card.md', '## The dispatch')
    .split('\n')
    .find((line) => line.startsWith('3. '))
  assert.ok(step.includes('`Check: <options>`'))
  assert.ok(step.includes('The dispatch hook runs the check'))
  assert.ok(!step.startsWith('3. Run `dispatch-check.mjs'))
})

test('flow/scripts.md names the scripts of the copy check', () => {
  const scripts = readFileSync(join(docs, 'flow', 'scripts.md'), 'utf8')
  for (const name of ['copy-check.mjs', 'flow-copies.mjs', 'refresh-flow-main.mjs']) {
    assert.ok(scripts.includes(name), `flow/scripts.md does not name ${name}`)
  }
})

test('starting-the-lead.md names the refresh and the list of the copies', () => {
  const starting = readFileSync(join(docs, 'flow', 'starting-the-lead.md'), 'utf8')
  assert.ok(starting.includes('refresh-flow-main.mjs'))
  assert.ok(starting.includes('flow-copies.mjs'))
})
