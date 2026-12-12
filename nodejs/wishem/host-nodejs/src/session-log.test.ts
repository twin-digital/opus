import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  ACTION_KINDS,
  createSessionLog,
  formatSummary,
  listSessions,
  parseSessionLine,
  sessionId,
  summarizeSession,
  type Action,
} from './session-log.js'

let root: string

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'wishem-session-log-'))
})

afterEach(() => {
  chmodSync(root, 0o700)
  rmSync(root, { recursive: true, force: true })
})

const start = new Date('2026-12-11T09:14:02.118Z')

const linesOf = (file: string): string[] =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line !== '')

describe('sessionId', () => {
  it('gives the UTC time with dashes', () => {
    expect(sessionId(start)).toBe('2026-12-11T09-14-02-118Z')
  })
})

describe('createSessionLog', () => {
  it('creates the folder and writes the session-start line', () => {
    const folder = path.join(root, '.wishem', 'sessions')
    const log = createSessionLog({ folder, now: () => start })
    expect(log.id).toBe('2026-12-11T09-14-02-118Z')
    expect(log.file).toBe(path.join(folder, '2026-12-11T09-14-02-118Z.jsonl'))
    expect(linesOf(log.file).map((line) => JSON.parse(line) as unknown)).toEqual([
      { kind: 'session-start', session: log.id, at: '2026-12-11T09:14:02.118Z', version: 1 },
    ])
  })

  it('appends one line with the time of now', () => {
    let time = start
    const log = createSessionLog({ folder: root, now: () => time })
    time = new Date('2026-12-11T09:14:40.002Z')
    log.append({ kind: 'wish', seq: 41, wish: 'w_3k9' })
    expect(linesOf(log.file)[1]).toBe('{"kind":"wish","seq":41,"wish":"w_3k9","at":"2026-12-11T09:14:40.002Z"}')
    expect(log.actions()).toEqual([{ kind: 'wish', seq: 41, wish: 'w_3k9' }])
  })

  it('gives -1 to a second log in the same millisecond', () => {
    const first = createSessionLog({ folder: root, now: () => start })
    const second = createSessionLog({ folder: root, now: () => start })
    const third = createSessionLog({ folder: root, now: () => start })
    expect(second.id).toBe('2026-12-11T09-14-02-118Z-1')
    expect(third.id).toBe('2026-12-11T09-14-02-118Z-2')
    expect(linesOf(first.file)).toHaveLength(1)
    expect(listSessions(root)).toEqual([first.id, second.id, third.id])
  })

  it('throws at the create when the folder cannot be written', () => {
    writeFileSync(path.join(root, 'file'), '')
    expect(() => createSessionLog({ folder: path.join(root, 'file', 'sub') })).toThrow()
    const readOnly = path.join(root, 'read-only')
    mkdirSync(readOnly)
    chmodSync(readOnly, 0o500)
    expect(() => createSessionLog({ folder: readOnly })).toThrow()
    chmodSync(readOnly, 0o700)
  })

  it('prints the line one time and writes nothing more after a failed write', () => {
    const printed: string[] = []
    const log = createSessionLog({ folder: root, now: () => start, log: (line) => printed.push(line) })
    rmSync(log.file)
    mkdirSync(log.file)
    log.append({ kind: 'undo', seq: 1 })
    log.append({ kind: 'undo', seq: 2 })
    expect(printed).toHaveLength(1)
    expect(printed[0]).toMatch(
      /^wishem: the session log cannot be written \(.+\)\. The workbench goes on with no session log\.$/,
    )
    rmSync(log.file, { recursive: true })
    writeFileSync(log.file, '')
    log.append({ kind: 'undo', seq: 3 })
    expect(readFileSync(log.file, 'utf8')).toBe('')
    expect(printed).toHaveLength(1)
    expect(log.actions()).toEqual([])
  })
})

describe('parseSessionLine', () => {
  const at = '2026-12-11T09:14:40.002Z'
  it('reads a correct line of each kind', () => {
    const lines: unknown[] = [
      { kind: 'session-start', session: 's', at, version: 1 },
      { kind: 'wish', seq: 1, at },
      { kind: 'wish', seq: 1, wish: 'w', at },
      { kind: 'undo', seq: 2, at },
      { kind: 'generation', seq: 3, generator: 'g', images: 2, at },
      { kind: 'regeneration', seq: 3, generator: 'g', images: 1, at },
      { kind: 'import', seq: 4, asset: 'a', at },
      { kind: 'asset-change', seq: 5, asset: 'a', input: 'i', at },
      { kind: 'asset-change', seq: 5, asset: 'a', input: 'i', by: 'task', at },
      { kind: 'select', seq: 6, asset: 'a', at },
      { kind: 'picture', seq: 7, store: 'product', asset: 'a', hash: 'h', by: 'script', at },
      { kind: 'picture', seq: 7, store: 'product', asset: 'a', hash: 'h', by: 'agent', wish: 'w', from: 'b', at },
      { kind: 'image-call', wish: 'w', tool: 'putImage', hash: 'h', at },
      { kind: 'error', text: 'x', at },
    ]
    for (const line of lines) {
      expect(parseSessionLine(JSON.stringify(line))).toEqual(line)
    }
  })

  it('refuses a line that is not correct', () => {
    expect(parseSessionLine('{"kind":"wish","seq":1,"at":"2026-12')).toBeUndefined()
    expect(parseSessionLine('[]')).toBeUndefined()
    expect(parseSessionLine('null')).toBeUndefined()
    expect(parseSessionLine(JSON.stringify({ kind: 'dance', seq: 1, at }))).toBeUndefined()
    expect(parseSessionLine(JSON.stringify({ kind: 'wish', seq: '1', at }))).toBeUndefined()
    expect(parseSessionLine(JSON.stringify({ kind: 'wish', seq: 1 }))).toBeUndefined()
    expect(parseSessionLine(JSON.stringify({ kind: 'wish', seq: 1, wish: 3, at }))).toBeUndefined()
    expect(parseSessionLine(JSON.stringify({ kind: 'error', text: 4, at }))).toBeUndefined()
    expect(parseSessionLine(JSON.stringify({ kind: 'generation', seq: 1, generator: 'g', at }))).toBeUndefined()
    expect(parseSessionLine(JSON.stringify({ kind: 'session-start', session: 's', at, version: 2 }))).toBeUndefined()
    expect(
      parseSessionLine(JSON.stringify({ kind: 'asset-change', seq: 1, asset: 'a', input: 'i', by: 'ghost', at })),
    ).toBeUndefined()
    const picture = { kind: 'picture', seq: 1, store: 'product', asset: 'a', hash: 'h', by: 'task', at }
    expect(parseSessionLine(JSON.stringify({ ...picture, store: 'game' }))).toBeUndefined()
    expect(parseSessionLine(JSON.stringify({ ...picture, by: 'ghost' }))).toBeUndefined()
    expect(parseSessionLine(JSON.stringify({ ...picture, hash: 3 }))).toBeUndefined()
    expect(parseSessionLine(JSON.stringify({ ...picture, wish: 3 }))).toBeUndefined()
    expect(parseSessionLine(JSON.stringify({ ...picture, from: 3 }))).toBeUndefined()
    expect(parseSessionLine(JSON.stringify({ kind: 'image-call', wish: 'w', tool: 'putImage', at }))).toBeUndefined()
  })
})

describe('listSessions', () => {
  it('gives the IDs oldest first', () => {
    for (const name of ['2026-12-11T10-00-00-000Z.jsonl', '2026-12-11T09-00-00-000Z.jsonl', 'note.txt']) {
      writeFileSync(path.join(root, name), '')
    }
    expect(listSessions(root)).toEqual(['2026-12-11T09-00-00-000Z', '2026-12-11T10-00-00-000Z'])
  })

  it('gives [] for a folder that does not exist', () => {
    expect(listSessions(path.join(root, 'missing'))).toEqual([])
  })
})

describe('summarizeSession', () => {
  const header =
    '{"kind":"session-start","session":"2026-12-11T09-14-02-118Z","at":"2026-12-11T09:14:02.118Z","version":1}'
  const line = (action: Action, time: string) => JSON.stringify({ ...action, at: `2026-12-11T${time}Z` })
  const known = [
    header,
    line({ kind: 'wish', seq: 1 }, '09:14:40.000'),
    line({ kind: 'wish', seq: 2 }, '09:15:00.000'),
    line({ kind: 'wish', seq: 3 }, '09:16:00.000'),
    line({ kind: 'generation', seq: 4, generator: 'g', images: 2 }, '09:17:00.000'),
    line({ kind: 'regeneration', seq: 5, generator: 'g', images: 1 }, '09:18:00.000'),
    line({ kind: 'regeneration', seq: 6, generator: 'g', images: 1 }, '09:19:00.000'),
    line({ kind: 'import', seq: 7, asset: 'a' }, '09:19:30.000'),
    line({ kind: 'error', text: 'The wish failed. The agent ended with no answer.' }, '09:20:03.000'),
    line({ kind: 'asset-change', seq: 8, asset: 'a', input: 'i' }, '09:21:00.000'),
    line({ kind: 'asset-change', seq: 9, asset: 'a', input: 'i' }, '09:22:00.000'),
    line({ kind: 'select', seq: 10, asset: 'a' }, '09:23:00.000'),
    line({ kind: 'undo', seq: 11 }, '09:24:00.000'),
    line({ kind: 'error', text: 'The asset is not added. The name image-3 is in use.' }, '09:25:47.000'),
    line({ kind: 'wish', seq: 12 }, '09:27:11.000'),
  ].join('\n')
  const withPictures = [
    known,
    line({ kind: 'wish', seq: 13, wish: 'w_1' }, '09:27:20.000'),
    line({ kind: 'image-call', wish: 'w_1', tool: 'putImage', hash: 'h1' }, '09:27:30.000'),
    line({ kind: 'image-call', wish: 'w_1', tool: 'putImage', hash: 'h2' }, '09:27:40.000'),
    line({ kind: 'wish', seq: 14, wish: 'w_2' }, '09:28:00.000'),
    line(
      { kind: 'picture', seq: 15, store: 'product', asset: 'a', hash: 'h1', by: 'agent', wish: 'w_1' },
      '09:28:10.000',
    ),
    line({ kind: 'picture', seq: 16, store: 'product', asset: 'b', hash: 'h3', by: 'task' }, '09:28:20.000'),
    line({ kind: 'picture', seq: 17, store: 'product', asset: 'c', hash: 'h4', by: 'script' }, '09:28:30.000'),
  ].join('\n')
  const file = '/p/.wishem/sessions/2026-12-11T09-14-02-118Z.jsonl'

  it('counts a known session', () => {
    const summary = summarizeSession(file, `${known}\n`)
    expect(summary.session).toBe('2026-12-11T09-14-02-118Z')
    expect(summary.file).toBe(file)
    expect(summary.counts).toEqual({
      wish: 4,
      generation: 1,
      regeneration: 2,
      import: 1,
      'asset-change': 2,
      select: 1,
      picture: 0,
      'image-call': 0,
      undo: 1,
      error: 2,
    })
    expect(summary.images).toEqual({ generation: 2, regeneration: 2 })
    expect(summary.first).toBe('2026-12-11T09:14:40.000Z')
    expect(summary.last).toBe('2026-12-11T09:27:11.000Z')
    expect(summary.durationMs).toBe(12 * 60_000 + 31_000)
    expect(summary.errors).toEqual([
      { at: '2026-12-11T09:20:03.000Z', text: 'The wish failed. The agent ended with no answer.' },
      { at: '2026-12-11T09:25:47.000Z', text: 'The asset is not added. The name image-3 is in use.' },
    ])
    expect(summary.skipped).toBe(0)
  })

  it('counts the pictures for each source and the image calls for each wish', () => {
    const summary = summarizeSession(file, `${withPictures}\n`)
    expect(summary.counts.picture).toBe(3)
    expect(summary.counts['image-call']).toBe(2)
    expect(summary.pictures).toEqual({ agent: 1, script: 1, task: 1, page: 0, storage: 0, unknown: 0 })
    expect(summary.wishes).toEqual([
      {
        wish: 'w_1',
        imageCalls: [
          { tool: 'putImage', hash: 'h1', at: '2026-12-11T09:27:30.000Z' },
          { tool: 'putImage', hash: 'h2', at: '2026-12-11T09:27:40.000Z' },
        ],
      },
      { wish: 'w_2', imageCalls: [] },
    ])
    expect(formatSummary(summary)).toContain('picture        3   (agent 1, script 1, task 1)\n')
    expect(formatSummary(summary)).toContain('wish w_1: 2 image calls\nwish w_2: 0 image calls\n')
  })

  it('gives 0 for each count when only the first line exists', () => {
    const summary = summarizeSession(file, `${header}\n`)
    expect(Object.keys(summary.counts)).toEqual([...ACTION_KINDS])
    expect(Object.values(summary.counts).every((count) => count === 0)).toBe(true)
    expect(summary.durationMs).toBe(0)
    expect(summary.first).toBeUndefined()
    expect(formatSummary(summary)).toContain('time: 0s\n')
    expect(formatSummary(summary)).toMatch(/errors: none$/)
  })

  it('skips a last line that is not complete', () => {
    const summary = summarizeSession(file, `${known}\n{"kind":"wish","seq":13,"at":"2026-12`)
    expect(summary.skipped).toBe(1)
    expect(summary.counts.wish).toBe(4)
  })
})

describe('formatSummary', () => {
  const summary = summarizeSession(
    '/home/ana/invaders/.wishem/sessions/2026-12-11T09-14-02-118Z.jsonl',
    [
      '{"kind":"session-start","session":"2026-12-11T09-14-02-118Z","at":"2026-12-11T09:14:02.118Z","version":1}',
      '{"kind":"wish","seq":1,"at":"2026-12-11T09:14:40.000Z"}',
      '{"kind":"wish","seq":2,"at":"2026-12-11T09:15:40.000Z"}',
      '{"kind":"generation","seq":3,"generator":"g","images":2,"at":"2026-12-11T09:16:40.000Z"}',
      '{"kind":"regeneration","seq":4,"generator":"g","images":1,"at":"2026-12-11T09:17:40.000Z"}',
      '{"kind":"error","text":"The wish failed.","at":"2026-12-11T09:20:03.000Z"}',
      '{"kind":"undo","seq":5,"at":"2026-12-11T09:27:11.000Z"}',
    ].join('\n'),
  )

  it('gives the text of the design', () => {
    expect(formatSummary(summary)).toBe(
      [
        'wishem: session 2026-12-11T09-14-02-118Z',
        'file: /home/ana/invaders/.wishem/sessions/2026-12-11T09-14-02-118Z.jsonl',
        'wish           2',
        'generation     1   (2 images)',
        'regeneration   1   (1 image)',
        'import         0',
        'asset-change   0',
        'select         0',
        'picture        0',
        'image-call     0',
        'undo           1',
        'error          1',
        'time: 12m 31s (09:14:40 to 09:27:11 UTC)',
        'errors:',
        '  09:20:03 The wish failed.',
      ].join('\n'),
    )
  })

  it.each([
    [(3600 + 120 + 3) * 1000, '1h 2m 3s'],
    [(12 * 60 + 31) * 1000, '12m 31s'],
    [4999, '4s'],
    [0, '0s'],
  ])('writes %i ms as %s', (durationMs, text) => {
    const first = '2026-12-11T09:00:00.000Z'
    const last = new Date(Date.parse(first) + durationMs).toISOString()
    const body = [
      '{"kind":"session-start","session":"s","at":"2026-12-11T09:00:00.000Z","version":1}',
      `{"kind":"undo","seq":1,"at":"${first}"}`,
      `{"kind":"undo","seq":2,"at":"${last}"}`,
    ].join('\n')
    expect(formatSummary(summarizeSession('/s.jsonl', body))).toContain(`time: ${text} (`)
  })
})
