import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSessionLog, type Action } from '@thrashplay/wishem-host-nodejs/session-log'
import { afterEach, describe, expect, it } from 'vitest'
import { runActions } from './actions.js'
import { USAGE } from './usage.js'

const folders: string[] = []

afterEach(() => {
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true })
  }
})

const project = (): string => {
  const root = mkdtempSync(join(tmpdir(), 'wishem-actions-unit-'))
  folders.push(root)
  mkdirSync(join(root, 'workbench', 'model'), { recursive: true })
  mkdirSync(join(root, 'product', 'model'), { recursive: true })
  return root
}

const sessionsOf = (root: string) => join(root, '.wishem', 'sessions')

const writeSession = (root: string, start: string, steps: readonly (readonly [string, Action])[] = []) => {
  let current = start
  const log = createSessionLog({ folder: sessionsOf(root), now: () => new Date(`2026-12-11T${current}Z`) })
  for (const [time, action] of steps) {
    current = time
    log.append(action)
  }
  return log
}

const knownSession = (root: string, start = '09:14:02.118') =>
  writeSession(root, start, [
    ['09:14:40.002', { kind: 'wish', seq: 41, wish: 'w_1' }],
    ['09:15:00.000', { kind: 'wish', seq: 42, wish: 'w_2' }],
    ['09:15:30.000', { kind: 'wish', seq: 43, wish: 'w_3' }],
    ['09:16:12.540', { kind: 'generation', seq: 57, generator: 'c_8f2', images: 2 }],
    ['09:17:00.000', { kind: 'regeneration', seq: 58, generator: 'c_8f2', images: 1 }],
    ['09:18:00.000', { kind: 'regeneration', seq: 59, generator: 'c_8f2', images: 1 }],
    ['09:19:00.000', { kind: 'import', seq: 60, asset: 'a_1' }],
    ['09:20:03.000', { kind: 'error', text: 'The wish failed. The agent ended with no answer.' }],
    ['09:21:00.000', { kind: 'asset-change', seq: 61, asset: 'a_1', input: 'i_1' }],
    ['09:22:00.000', { kind: 'asset-change', seq: 62, asset: 'a_1', input: 'i_2' }],
    ['09:24:00.000', { kind: 'undo', seq: 64 }],
    ['09:25:47.311', { kind: 'error', text: 'The asset is not added. The name image-3 is in use.' }],
    ['09:26:00.000', { kind: 'image-call', wish: 'w_2', tool: 'putImage', hash: 'h_1' }],
    [
      '09:26:30.000',
      { kind: 'picture', seq: 66, store: 'product', asset: 'a_1', hash: 'h_1', by: 'agent', wish: 'w_2' },
    ],
    ['09:27:11.900', { kind: 'select', seq: 65, asset: 'a_1' }],
  ])

const run = (args: readonly string[]) => {
  const out: string[] = []
  const err: string[] = []
  const code = runActions(
    args,
    (line) => {
      out.push(line)
    },
    (line) => {
      err.push(line)
    },
  )
  return { code, out: out.join('\n'), err: err.join('\n') }
}

describe('runActions', () => {
  it('prints the summary of a known session and ends with 0', () => {
    const root = project()
    const log = knownSession(root)
    const result = run([root])
    expect(result.code).toBe(0)
    expect(result.err).toBe('')
    expect(result.out).toBe(
      [
        `wishem: session ${log.id}`,
        `file: ${log.file}`,
        'wish           3',
        'generation     1   (2 images)',
        'regeneration   2   (2 images)',
        'import         1',
        'asset-change   2',
        'select         1',
        'picture        1   (agent 1)',
        'image-call     1',
        'undo           1',
        'error          2',
        'wish w_1: 0 image calls',
        'wish w_2: 1 image call',
        'wish w_3: 0 image calls',
        'time: 12m 31s (09:14:40 to 09:27:11 UTC)',
        'errors:',
        '  09:20:03 The wish failed. The agent ended with no answer.',
        '  09:25:47 The asset is not added. The name image-3 is in use.',
      ].join('\n'),
    )
  })

  it('prints the same summary as JSON with --json', () => {
    const root = project()
    const log = knownSession(root)
    const result = run([root, '--json'])
    expect(result.code).toBe(0)
    const summary = JSON.parse(result.out) as Record<string, unknown>
    expect(summary).toMatchObject({
      session: log.id,
      file: log.file,
      counts: {
        wish: 3,
        generation: 1,
        regeneration: 2,
        import: 1,
        'asset-change': 2,
        select: 1,
        picture: 1,
        'image-call': 1,
        undo: 1,
        error: 2,
      },
      images: { generation: 2, regeneration: 2 },
      durationMs: 751898,
      skipped: 0,
    })
    expect(summary.errors).toHaveLength(2)
  })

  it('uses the newest session, and --session picks the older one', () => {
    const root = project()
    const older = writeSession(root, '08:00:00.000')
    const newer = knownSession(root)
    expect(run([root]).out).toContain(`session ${newer.id}`)
    const picked = run([root, '--session', older.id])
    expect(picked.code).toBe(0)
    expect(picked.out).toContain(`session ${older.id}`)
    expect(picked.out).toContain('wish           0')
  })

  it('uses the current folder when no folder is given', () => {
    const root = project()
    knownSession(root)
    const before = process.cwd()
    process.chdir(root)
    try {
      expect(run([]).code).toBe(0)
    } finally {
      process.chdir(before)
    }
  })

  it('prints 0s and errors: none for a session with no action', () => {
    const root = project()
    writeSession(root, '08:00:00.000')
    const result = run([root])
    expect(result.code).toBe(0)
    expect(result.out).toContain('time: 0s\nerrors: none')
  })

  it('gives its line and 1 when the project has no sessions folder', () => {
    const root = project()
    const result = run([root])
    expect(result.code).toBe(1)
    expect(result.out).toBe('')
    expect(result.err).toBe(
      `wishem: ${sessionsOf(root)} has no session log. Start the workbench with: wishem workbench`,
    )
  })

  it('gives its line and 1 when the sessions folder is empty', () => {
    const root = project()
    mkdirSync(sessionsOf(root), { recursive: true })
    const result = run([root])
    expect(result.code).toBe(1)
    expect(result.err).toBe(
      `wishem: ${sessionsOf(root)} has no session log. Start the workbench with: wishem workbench`,
    )
  })

  it('gives its line and 1 for an unknown --session', () => {
    const root = project()
    knownSession(root)
    const result = run([root, '--session', '2026-01-01T00-00-00-000Z'])
    expect(result.code).toBe(1)
    expect(result.err).toBe(`wishem: no session 2026-01-01T00-00-00-000Z in ${sessionsOf(root)}`)
  })

  it('gives the line of the project error and 1 for a folder that is not a project', () => {
    const root = mkdtempSync(join(tmpdir(), 'wishem-actions-unit-'))
    folders.push(root)
    const result = run([root])
    expect(result.code).toBe(1)
    expect(result.err).toContain(`wishem: ${root} is not a Wishem project`)
    expect(result.err).not.toContain('usage:')
  })

  it('gives the usage and 2 for an unknown option', () => {
    const result = run(['--all'])
    expect(result.code).toBe(2)
    expect(result.out).toBe('')
    expect(result.err).toContain(USAGE)
    expect(result.err.split('\n')[0]).toMatch(/^wishem: /)
  })

  it('gives the usage and 2 for a second folder', () => {
    const result = run(['a', 'b'])
    expect(result.code).toBe(2)
    expect(result.err).toContain(USAGE)
  })

  it('prints the line of a skipped line to stderr and the summary of the other lines', () => {
    const root = project()
    const log = knownSession(root)
    appendFileSync(log.file, '{"kind":"wish","seq":')
    const result = run([root])
    expect(result.code).toBe(0)
    expect(result.err).toBe('wishem: 1 line of the session log is not correct and is skipped')
    expect(result.out).toContain('wish           3')
  })

  it('reads a file that the writer did not make', () => {
    const root = project()
    mkdirSync(sessionsOf(root), { recursive: true })
    writeFileSync(
      join(sessionsOf(root), '2026-12-11T09-14-02-118Z.jsonl'),
      '{"kind":"session-start","session":"2026-12-11T09-14-02-118Z","at":"2026-12-11T09:14:02.118Z","version":1}\n',
    )
    expect(run([root]).out).toContain('session 2026-12-11T09-14-02-118Z')
  })
})
