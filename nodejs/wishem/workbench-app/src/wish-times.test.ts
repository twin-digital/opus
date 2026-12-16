// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { WishTimes } from '@thrashplay/wishem-agent'
import { MAX_WISH_TIME_FILES, wishTimesWriter } from '../scripts/wish-times.js'

const wishId = (n: number) => `wish-00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const record = (wish: string): WishTimes => ({
  version: 1,
  wish,
  startedAt: '2026-12-12T09:14:03.120Z',
  totals: { totalMs: 446000, modelMs: 301200, toolMs: 144800, checkMs: 92300, calls: 1, turns: 1 },
  turns: [{ id: 'msg_01', atMs: 3120 }],
  calls: [{ tool: 'readScript', startMs: 3400, ms: 12, checkMs: 0, ok: true }],
  droppedCalls: 0,
})

describe('wishTimesWriter', () => {
  let folder = ''
  let lines: string[] = []
  let directory = ''

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wish-times-'))
    directory = join(folder, '.wishem', 'wish-times')
    lines = []
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  const writer = () =>
    wishTimesWriter({
      folder,
      log: (line) => {
        lines.push(line)
      },
    })

  it('writes the record as JSON in the folder, and leaves no temporary file', async () => {
    const times = record(wishId(1))
    await writer()(times)
    expect(readdirSync(directory)).toEqual([`${wishId(1)}.json`])
    const text = readFileSync(join(directory, `${wishId(1)}.json`), 'utf8')
    expect(text).toBe(JSON.stringify(times, null, 2))
    expect(lines).toEqual([])
  })

  it('writes each record of two writes that start together', async () => {
    const write = writer()
    await Promise.all([write(record(wishId(1))), write(record(wishId(2)))])
    expect(readdirSync(directory).sort()).toEqual([`${wishId(1)}.json`, `${wishId(2)}.json`])
  })

  it('removes the oldest files by modification time above 200 files', async () => {
    mkdirSync(directory, { recursive: true })
    // The oldest name is the last in the sort order, so the order of names does not give the answer.
    for (let n = 1; n <= MAX_WISH_TIME_FILES; n++) {
      const path = join(directory, `${wishId(n)}.json`)
      writeFileSync(path, '{}')
      const seconds = 1_700_000_000 + (MAX_WISH_TIME_FILES - n) * 10
      utimesSync(path, seconds, seconds)
    }
    writeFileSync(join(directory, 'note.txt'), 'not a record')
    await writer()(record(wishId(900)))
    const names = readdirSync(directory).filter((name) => name.endsWith('.json'))
    expect(MAX_WISH_TIME_FILES).toBe(200)
    expect(names).toHaveLength(200)
    expect(names).toContain(`${wishId(900)}.json`)
    expect(names).not.toContain(`${wishId(MAX_WISH_TIME_FILES)}.json`)
    expect(names).toContain(`${wishId(1)}.json`)
    expect(existsSync(join(directory, 'note.txt'))).toBe(true)
  })

  it('gives one line and resolves when the folder path is a file, then writes again when the path is free', async () => {
    mkdirSync(join(folder, '.wishem'))
    writeFileSync(directory, 'a file')
    const write = writer()
    await expect(write(record(wishId(1)))).resolves.toBeUndefined()
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(new RegExp(`^wishem: \\.wishem/wish-times/${wishId(1)}\\.json cannot be written: .+`))
    rmSync(directory)
    await write(record(wishId(2)))
    expect(readdirSync(directory)).toEqual([`${wishId(2)}.json`])
    expect(lines).toHaveLength(1)
  })

  it('removes the temporary file when the rename fails', async () => {
    mkdirSync(join(directory, `${wishId(1)}.json`), { recursive: true })
    await writer()(record(wishId(1)))
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain(`${wishId(1)}.json cannot be written: `)
    expect(readdirSync(directory)).toEqual([`${wishId(1)}.json`])
  })
})
