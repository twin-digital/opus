// @vitest-environment node
import type { IncomingMessage, ServerResponse } from 'node:http'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProductProblem } from '@thrashplay/wishem-core'
import { createViewProblems, productViewsMiddleware, refusedRow, transformErrorRow } from '../scripts/view-problems.js'

const ESC = String.fromCharCode(27)
const NO_PATH = (rows: readonly ProductProblem[], folders: readonly string[]) => {
  for (const row of rows) {
    for (const folder of folders) {
      expect(JSON.stringify(row)).not.toContain(folder)
    }
  }
}

describe('transformErrorRow', () => {
  const folders = ['/tmp/game/views', '/real/game/views']

  it('reads the first error of the page server', () => {
    const error = Object.assign(new Error('Transform failed with 1 error:\n/tmp/game/views/Count.tsx:3:18'), {
      errors: [
        {
          message: `${ESC}[31m[PARSE_ERROR] Unterminated regular expression${ESC}[0m\n  at /tmp/game/views/Count.tsx`,
          loc: { line: 3, column: 17, file: '/tmp/game/views/Count.tsx' },
        },
      ],
    })
    expect(transformErrorRow(folders, 'Count.tsx', error)).toEqual({
      severity: 'error',
      message: 'Unterminated regular expression',
      source: 'view',
      file: 'Count.tsx',
      line: 3,
      column: 18,
    })
  })

  it('reads the line and the column of the message of a JSON error', () => {
    const error = new Error('key must be a string at line 1 column 10')
    expect(transformErrorRow(folders, 'Count.view.json', error)).toEqual({
      severity: 'error',
      message: 'key must be a string',
      source: 'view',
      file: 'Count.view.json',
      line: 1,
      column: 10,
    })
  })

  it('gives no line for an error with no position', () => {
    const row = transformErrorRow(folders, 'Count.tsx', new Error('Something failed\nsecond line'))
    expect(row).toEqual({ severity: 'error', message: 'Something failed', source: 'view', file: 'Count.tsx' })
  })

  it('gives no line for a first error with no loc', () => {
    const error = Object.assign(new Error('x'), { errors: [{ message: '[CODE] Bad thing' }] })
    expect(transformErrorRow(folders, 'a.ts', error)).toEqual({
      severity: 'error',
      message: 'Bad thing',
      source: 'view',
      file: 'a.ts',
    })
  })

  it('removes the ANSI codes and each path of the folder and of its real path', () => {
    const error = new Error(`${ESC}[31mcannot read /tmp/game/views/Other.ts and /real/game/views/Third.ts${ESC}[0m`)
    const row = transformErrorRow(folders, 'a.ts', error)
    expect(row.message).toBe('cannot read Other.ts and Third.ts')
    NO_PATH([row], folders)
  })

  it('gives a text for a value that is not an error', () => {
    expect(transformErrorRow(folders, 'a.ts', 'plain').message).toBe('plain')
    expect(transformErrorRow(folders, 'a.ts', new Error('')).message).not.toBe('')
  })
})

describe('refusedRow', () => {
  it('gives a warning with the file and the reason, with no path', () => {
    const folders = ['/tmp/game/views']
    const row = refusedRow(folders, 'Leak.tsx', 'Leak.tsx: the file is not state: it is not a regular file')
    expect(row).toEqual({
      severity: 'warning',
      message: 'Leak.tsx: the file is not state: it is not a regular file',
      source: 'view',
      file: 'Leak.tsx',
    })
    expect(refusedRow(folders, 'Leak.tsx', 'bad /tmp/game/views/Leak.tsx').message).toBe('bad Leak.tsx')
  })
})

describe('createViewProblems', () => {
  let folder = ''
  let calls: string[] = []
  let sets: (readonly ProductProblem[])[] = []
  let lines: string[] = []
  let listener: ((file: string) => void) | undefined
  let unwatched = 0
  let invalidated = 0

  beforeEach(() => {
    folder = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-view-problems-')))
    calls = []
    sets = []
    lines = []
    listener = undefined
    unwatched = 0
    invalidated = 0
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  const write = (name: string, text = 'export default 1\n') => {
    writeFileSync(join(folder, name), text)
  }

  const make = (transform: (url: string) => Promise<unknown>, set?: (rows: readonly ProductProblem[]) => void) =>
    createViewProblems({
      folder,
      set:
        set ??
        ((rows) => {
          sets.push(rows)
        }),
      invalidate: () => {
        invalidated += 1
      },
      transform: (url) => {
        calls.push(url)
        return transform(url)
      },
      watch: (next) => {
        listener = next
        return () => {
          unwatched += 1
        }
      },
      log: (line) => lines.push(line),
    })

  it('scans the files in code-point order, with the invalidation before the transforms', async () => {
    write('b.tsx')
    write('a.ts')
    write('B.tsx')
    write('Count.view.json', '{}')
    write('Count.test.tsx')
    write('notes.txt')
    const problems = make(() => Promise.resolve({}))
    await problems.start()
    expect(invalidated).toBe(1)
    expect(calls).toEqual(['B.tsx', 'Count.view.json', 'a.ts', 'b.tsx'].map((name) => `/@fs${join(folder, name)}`))
    expect(sets).toEqual([[]])
  })

  it('gives a refused file a warning and no transform', async () => {
    write('real.tsx')
    symlinkSync(join(folder, 'real.tsx'), join(folder, 'Leak.tsx'))
    const problems = make(() => Promise.resolve({}))
    await problems.start()
    expect(calls).toEqual([`/@fs${join(folder, 'real.tsx')}`])
    expect(sets[0]).toHaveLength(1)
    expect(sets[0]?.[0]).toMatchObject({ severity: 'warning', source: 'view', file: 'Leak.tsx' })
    NO_PATH(sets[0] ?? [], [folder])
  })

  it('gives one process row with its line for a .ts helper with a syntax error', async () => {
    write('helper.ts')
    write('Good.tsx')
    const problems = make((url) =>
      url.endsWith('helper.ts') ?
        Promise.reject(
          Object.assign(new Error('x'), { errors: [{ message: '[PARSE_ERROR] Bad', loc: { line: 2, column: 0 } }] }),
        )
      : Promise.resolve({}),
    )
    await problems.start()
    expect(sets[0]).toEqual([
      { severity: 'error', message: 'Bad', source: 'view', file: 'helper.ts', line: 2, column: 1 },
    ])
  })

  it('scans again for each event of the folder, and not for a file outside it', async () => {
    write('a.tsx')
    const problems = make(() => Promise.resolve({}))
    await problems.start()
    calls.length = 0
    listener?.(join(folder, 'a.tsx'))
    await problems.scan()
    expect(calls).toHaveLength(2)
    calls.length = 0
    listener?.(join(tmpdir(), 'elsewhere', 'a.tsx'))
    await problems.scan()
    expect(calls).toHaveLength(1)
  })

  it('runs one scan at a time and one more scan for many requests', async () => {
    write('a.tsx')
    let release: () => void = () => undefined
    let running = 0
    let most = 0
    let scans = 0
    const problems = make(async () => {
      running += 1
      most = Math.max(most, running)
      scans += 1
      await new Promise<void>((resolvePromise) => {
        release = resolvePromise
      })
      running -= 1
    })
    const first = problems.scan()
    const waits = [problems.scan(), problems.scan(), problems.scan()]
    await vi.waitFor(() => {
      expect(scans).toBe(1)
    })
    release()
    await vi.waitFor(() => {
      expect(scans).toBe(2)
    })
    release()
    await Promise.all([first, ...waits])
    expect(scans).toBe(2)
    expect(most).toBe(1)
  })

  it('sends nothing after close and stops watching', async () => {
    write('a.tsx')
    let release: () => void = () => undefined
    const problems = make(
      () =>
        new Promise<void>((resolvePromise) => {
          release = resolvePromise
        }),
    )
    const started = problems.start()
    await vi.waitFor(() => {
      expect(calls).toHaveLength(1)
    })
    problems.close()
    release()
    await started
    expect(sets).toEqual([])
    expect(unwatched).toBe(1)
    await problems.scan()
    expect(sets).toEqual([])
  })

  it('prints one line for a scan that throws and keeps the rows', async () => {
    write('a.tsx')
    const problems = make(() => Promise.reject(new Error('Broken')))
    await problems.start()
    const before = sets.length
    expect(before).toBe(1)
    rmSync(folder, { recursive: true, force: true })
    await problems.scan()
    expect(sets).toHaveLength(before)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/^wishem: the problems of the product views cannot be read: /)
    mkdirSync(folder)
  })

  it('prints the line when set throws', async () => {
    const problems = make(
      () => Promise.resolve({}),
      () => {
        throw new Error('refused')
      },
    )
    await problems.start()
    expect(lines).toEqual(['wishem: the problems of the product views cannot be read: refused'])
  })
})

describe('productViewsMiddleware', () => {
  const folder = '/tmp/game/views'
  const calls: string[] = []
  let failing: Record<string, Error> = {}

  beforeEach(() => {
    calls.length = 0
    failing = {}
  })

  const run = async (
    url: string,
    method = 'GET',
    folders: readonly string[] = [folder, '/real/game/views'],
  ): Promise<{ nexts: unknown[]; status?: number; body?: string }> => {
    const middleware = productViewsMiddleware(folders, (target) => {
      calls.push(target)
      return target in failing ? Promise.reject(failing[target]) : Promise.resolve({})
    })
    const nexts: unknown[] = []
    const result: { nexts: unknown[]; status?: number; body?: string } = { nexts }
    await new Promise<void>((resolvePromise) => {
      middleware(
        { url, method } as IncomingMessage,
        {
          statusCode: 200,
          setHeader: () => undefined,
          end(text: string) {
            result.status = (this as unknown as ServerResponse).statusCode
            result.body = text
            resolvePromise()
          },
        } as unknown as ServerResponse,
        (error?: unknown) => {
          nexts.push(error)
          resolvePromise()
        },
      )
    })
    return result
  }

  it('calls next with no transform for a path outside the folders', async () => {
    for (const url of ['/src/views/AppBar.tsx', '/@fs/tmp/other/Count.tsx', '/@fs/tmp/game/views-extra/Count.tsx']) {
      expect((await run(url)).nexts).toEqual([undefined])
    }
    expect(calls).toEqual([])
  })

  it('answers 500 for a failed file and does not call next', async () => {
    failing['/@fs/tmp/game/views/Count.tsx'] = new Error('syntax')
    const result = await run('/@fs/tmp/game/views/Count.tsx')
    expect(result).toEqual({
      nexts: [],
      status: 500,
      body: 'The file has an error. See the problems panel.',
    })
    failing['/@fs/real/game/views/Count.tsx'] = new Error('syntax')
    expect((await run('/@fs/real/game/views/Count.tsx')).status).toBe(500)
  })

  it('calls next for a file that transforms', async () => {
    expect((await run('/@fs/tmp/game/views/Count.tsx')).nexts).toEqual([undefined])
    expect(calls).toEqual(['/@fs/tmp/game/views/Count.tsx'])
  })

  it('ignores a query', async () => {
    failing['/@fs/tmp/game/views/Count.tsx'] = new Error('syntax')
    for (const query of ['?t=123', '?import', '?import&t=5', '?raw']) {
      expect((await run(`/@fs/tmp/game/views/Count.tsx${query}`)).status).toBe(500)
    }
    expect(calls.every((call) => call === '/@fs/tmp/game/views/Count.tsx')).toBe(true)
  })

  it('handles a folder name with a space', async () => {
    const spaced = '/tmp/my game/views'
    failing['/@fs/tmp/my game/views/Bad.tsx'] = new Error('syntax')
    expect((await run('/@fs/tmp/my%20game/views/Bad.tsx', 'GET', [spaced])).status).toBe(500)
    expect((await run('/@fs/tmp/my%20game/views/Good.tsx', 'GET', [spaced])).nexts).toEqual([undefined])
  })

  it('calls next for a missing file and for a path that cannot be decoded', async () => {
    failing['/@fs/tmp/game/views/Gone.tsx'] = Object.assign(new Error('missing'), { code: 'ERR_LOAD_URL' })
    expect((await run('/@fs/tmp/game/views/Gone.tsx')).nexts).toEqual([undefined])
    expect((await run('/@fs/tmp/game/views/%E0%A4%A.tsx')).nexts).toEqual([undefined])
  })

  it('gives the error to next for the codes that Vite passes on', async () => {
    for (const code of ['ERR_DENIED_ID', 'ERR_CLOSED_SERVER', 'ERR_OUTDATED_OPTIMIZED_DEP']) {
      const error = Object.assign(new Error(code), { code })
      failing['/@fs/tmp/game/views/X.tsx'] = error
      expect((await run('/@fs/tmp/game/views/X.tsx')).nexts).toEqual([error])
    }
  })

  it('handles GET and HEAD only', async () => {
    failing['/@fs/tmp/game/views/Count.tsx'] = new Error('syntax')
    expect((await run('/@fs/tmp/game/views/Count.tsx', 'POST')).nexts).toEqual([undefined])
    expect(calls).toEqual([])
    expect((await run('/@fs/tmp/game/views/Count.tsx', 'HEAD')).status).toBe(500)
  })
})
