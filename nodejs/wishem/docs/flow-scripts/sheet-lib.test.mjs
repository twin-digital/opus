// Usage: node --test sheet-lib.test.mjs
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { NO_START_HEADING, RESUME_SHEET_BYTES, noStartBlock, sheetForResume, writeNoStart } from './sheet-lib.mjs'

const NOW = new Date('2026-12-12T09:00:00.000Z')
const HEAD = '# Lead\n\n## Lead now\n- M49: #1 trials\n\n'
const TAIL = '## Open promises\n- c1\n'
const sheet = `${HEAD}${NO_START_HEADING}\n\n- M45: 08:00Z old\n- M51: 08:00Z kept\n\n${TAIL}`

test('writeNoStart replaces the lines of the same milestones in the block and keeps the other lines', () => {
  const out = writeNoStart(sheet, [[45, 'new']], NOW)
  assert.equal(out, `${HEAD}${NO_START_HEADING}\n\n- M51: 08:00Z kept\n- M45: 09:00Z new\n\n${TAIL}`)
})

test('writeNoStart keeps a line of the same milestone outside the block', () => {
  const outside = '- M45: 07:00Z stray\n- M45: 2026-12-12T07:00:00Z stray\n'
  const out = writeNoStart(`${outside}${sheet}`, [[45, 'new']], NOW)
  assert.equal(out, `${outside}${writeNoStart(sheet, [[45, 'new']], NOW)}`)
})

test('writeNoStart adds the block to a sheet that has none, one time', () => {
  const once = writeNoStart('# Lead\n', [[45, 'a']], NOW)
  assert.equal(once, `# Lead\n\n${NO_START_HEADING}\n\n- M45: 09:00Z a\n`)
  assert.equal(writeNoStart(once, [[45, 'a']], NOW), once)
})

test('noStartBlock gives only the lines of the block', () => {
  assert.equal(noStartBlock(sheet).trim(), '- M45: 08:00Z old\n- M51: 08:00Z kept')
  assert.equal(noStartBlock('- M45: 08:00Z x\n'), '')
})

const resume = (text) => {
  const folder = mkdtempSync(join(tmpdir(), 'sheet-lib-test-'))
  try {
    const file = join(folder, 'lead.md')
    writeFileSync(file, text)
    return { file, folder, out: sheetForResume(file, NOW) }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

test('sheetForResume gives a sheet of at most 20 KB as it is', () => {
  assert.equal(RESUME_SHEET_BYTES, 20 * 1024)
  const text = 'x'.repeat(RESUME_SHEET_BYTES)
  assert.equal(resume(text).out, text)
})

test('sheetForResume cuts a larger sheet at a line and adds one line with the size and the archive command', () => {
  const text = `${'é'.repeat(49)}\n`.repeat(400)
  const { file, folder, out } = resume(text)
  const lines = out.split('\n')
  const note = lines.pop()
  const kept = `${lines.join('\n')}\n`
  assert.ok(Buffer.byteLength(kept) <= RESUME_SHEET_BYTES)
  assert.ok(Buffer.byteLength(kept) > RESUME_SHEET_BYTES - 100)
  assert.ok(text.startsWith(kept))
  assert.ok(note.includes(`${Buffer.byteLength(text)} bytes`), note)
  assert.ok(note.includes(`cp ${file} ${join(folder, 'archive', 'lead-2026-12-12T0900.md')}`), note)
})

test('sheetForResume keeps whole characters when the sheet has one long line', () => {
  const { out } = resume(`a${'é'.repeat(RESUME_SHEET_BYTES)}`)
  const [kept, note] = out.split('\n')
  assert.equal(kept, `a${'é'.repeat((RESUME_SHEET_BYTES - 2) / 2)}`)
  assert.match(note, /^SHEET CUT:/)
})
