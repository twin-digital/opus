// @vitest-environment node
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { CheckProductScriptsOptions, ProductScriptsCheck } from '@thrashplay/wishem-construct-manager/node'
import type { ProblemList, ProductProblem } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SCRIPTS_PROBLEMS_KEY, startScriptProblems, type ScriptProblems } from '../scripts/script-problems.ts'

const SAMPLE_SCRIPTS = join(import.meta.dirname, '..', '..', 'sample-product', 'scripts')
const WAIT = { timeout: 5000, interval: 20 }
const QUIET = 20

interface HeldCheck {
  options: CheckProductScriptsOptions
  resolve: (check: ProductScriptsCheck) => void
}

const refused = (message: string): ProductScriptsCheck => ({ ok: false, reason: 'scripts', message })

let folder = ''
let open: ScriptProblems | undefined
let calls: HeldCheck[] = []
let sets: { key: string; problems: readonly ProductProblem[] }[] = []

const check = (_folder: string, options: CheckProductScriptsOptions) =>
  new Promise<ProductScriptsCheck>((resolve) => {
    calls.push({ options, resolve })
    options.signal?.addEventListener('abort', () => {
      resolve({ ok: false, reason: 'load', message: 'The check was stopped.' })
    })
  })

const list: ProblemList = {
  set: (key, problems) => {
    sets.push({ key, problems })
    return Promise.resolve()
  },
  current: () => ({}),
  close: () => undefined,
}

const save = (name: string, text: string) => {
  writeFileSync(join(folder, name), text)
}

const started = (count: number) =>
  vi.waitFor(() => {
    expect(calls).toHaveLength(count)
  }, WAIT)

/**
 * Waits for the quiet time of a burst, so a check that must not start has the time to start.
 */
const settle = () =>
  // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
  new Promise<void>((resolve) => {
    setTimeout(resolve, QUIET * 10)
  })

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'script-problems-watch-'))
  cpSync(SAMPLE_SCRIPTS, folder, { recursive: true, dereference: true })
  calls = []
  sets = []
})

/**
 * Rejects when the close does not end in 5 seconds.
 */
const closeOf = (problems: ScriptProblems) =>
  Promise.race([
    problems.close(),
    new Promise<never>((_resolve, reject) => {
      setTimeout(() => {
        reject(new Error('The close did not end in 5 seconds.'))
      }, 5000).unref()
    }),
  ])

afterEach(async () => {
  const problems = open
  open = undefined
  try {
    if (problems !== undefined) {
      await closeOf(problems)
    }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

const begin = (extra: Partial<Parameters<typeof startScriptProblems>[0]> = {}) => {
  open = startScriptProblems({ folder, check, quietMs: QUIET, ...extra })
  return open
}

describe('startScriptProblems with a held check', () => {
  it('gives the result of the first check as first', async () => {
    const problems = begin()
    await started(1)
    const result = refused('Count.ts: the code file cannot be loaded: x')
    calls[0]?.resolve(result)
    await expect(problems.first).resolves.toBe(result)
  })

  it('sets the rows of the last result at attach', async () => {
    const problems = begin()
    await started(1)
    calls[0]?.resolve(refused('Count.ts: the code file cannot be loaded: x'))
    await problems.first
    expect(sets).toEqual([])
    problems.attach(list, () => 'Counter')
    expect(sets).toHaveLength(1)
    expect(sets[0]?.key).toBe(SCRIPTS_PROBLEMS_KEY)
    expect(sets[0]?.problems).toMatchObject([
      { file: 'Count.ts', message: 'the code file cannot be loaded: x', thing: { label: 'Script Count · Counter' } },
    ])
  })

  it('sets the rows of the first check that ends after attach', async () => {
    const problems = begin()
    await started(1)
    problems.attach(list, () => undefined)
    expect(sets).toEqual([])
    calls[0]?.resolve(refused('Count.ts: the text is not valid JSON'))
    await vi.waitFor(() => {
      expect(sets).toHaveLength(1)
    }, WAIT)
  })

  it('starts one check for a save and sets the rows of its result', async () => {
    const problems = begin()
    await started(1)
    calls[0]?.resolve({ ok: true, count: 2 })
    await problems.first
    problems.attach(list, () => undefined)
    save('Count.ts', 'export default {')
    await started(2)
    calls[1]?.resolve(refused('Count.ts: the code file cannot be loaded: bad'))
    await vi.waitFor(() => {
      expect(sets).toHaveLength(2)
    }, WAIT)
    expect(sets[1]?.problems).toMatchObject([{ file: 'Count.ts' }])
    await settle()
    expect(calls).toHaveLength(2)
  })

  it('starts exactly one more check after two saves during a held check', async () => {
    const problems = begin()
    await started(1)
    calls[0]?.resolve({ ok: true, count: 2 })
    await problems.first
    problems.attach(list, () => undefined)
    save('Count.ts', 'export default {')
    await started(2)
    save('Count.ts', 'export default { a: 1 }')
    await settle()
    save('Count.ts', 'export default { a: 2 }')
    await settle()
    expect(calls).toHaveLength(2)
    calls[1]?.resolve(refused('Count.ts: the code file cannot be loaded: bad'))
    await started(3)
    await settle()
    expect(calls).toHaveLength(3)
    calls[2]?.resolve({ ok: true, count: 2 })
    await vi.waitFor(() => {
      expect(sets).toHaveLength(3)
    }, WAIT)
    expect(sets.at(-1)?.problems).toEqual([])
    await settle()
    expect(calls).toHaveLength(3)
  })

  it('sets an empty list for a check that passes', async () => {
    const problems = begin()
    await started(1)
    problems.attach(list, () => undefined)
    calls[0]?.resolve({ ok: true, count: 2 })
    await vi.waitFor(() => {
      expect(sets).toHaveLength(1)
    }, WAIT)
    expect(sets[0]).toEqual({ key: SCRIPTS_PROBLEMS_KEY, problems: [] })
  })

  it('aborts the held check at close and sets nothing after it', async () => {
    const problems = begin()
    await started(1)
    problems.attach(list, () => undefined)
    const signal = calls[0]?.options.signal
    expect(signal?.aborted).toBe(false)
    await closeOf(problems)
    expect(signal?.aborted).toBe(true)
    await settle()
    expect(sets).toEqual([])
    expect(calls).toHaveLength(1)
    save('Count.ts', 'export default {')
    await settle()
    expect(calls).toHaveLength(1)
  })

  it('sets nothing at an attach after close', async () => {
    const problems = begin()
    await started(1)
    calls[0]?.resolve({ ok: true, count: 2 })
    await problems.first
    await closeOf(problems)
    problems.attach(list, () => undefined)
    expect(sets).toEqual([])
  })

  it('gives the lines of the child to onLine', async () => {
    const lines: string[] = []
    begin({ onLine: (line) => lines.push(line) })
    await started(1)
    calls[0]?.options.onLine?.('pid 7')
    expect(lines).toEqual(['pid 7'])
  })

  it('resolves first with a failed check when check rejects', async () => {
    const problems = begin({ check: () => Promise.reject(new Error('boom')) })
    await expect(problems.first).resolves.toEqual({ ok: false, reason: 'load', message: 'boom' })
  })

  it('gives the message of a watch that fails to onWatchError', async () => {
    const messages: string[] = []
    begin({ folder: join(folder, 'missing'), onWatchError: (message) => messages.push(message) })
    await vi.waitFor(() => {
      expect(messages).toHaveLength(1)
    }, WAIT)
    expect(messages[0]).toContain('cannot be watched')
  })
})

describe('startScriptProblems with the real check', () => {
  it('shows a syntax error in 5 seconds and removes it at the repair', async () => {
    const problems = startScriptProblems({ folder, quietMs: QUIET })
    open = problems
    const kept: ProductProblem[][] = []
    const real: ProblemList = {
      ...list,
      set: (_key, rows) => {
        kept.push([...rows])
        return Promise.resolve()
      },
    }
    await expect(problems.first).resolves.toMatchObject({ ok: true })
    problems.attach(real, () => 'Counter')
    expect(kept.at(-1)).toEqual([])
    save('Count.ts', 'export default {')
    await vi.waitFor(
      () => {
        expect(kept.at(-1)).toMatchObject([{ file: 'Count.ts', thing: { label: 'Script Count · Counter' } }])
      },
      { timeout: 15_000, interval: 50 },
    )
    expect(JSON.stringify(kept.at(-1))).not.toContain(folder)
    save('Count.ts', "import type { Handlers } from './Count.script.gen.js'\nexport default {} satisfies Handlers\n")
    await vi.waitFor(
      () => {
        expect(kept.at(-1)).toEqual([])
      },
      { timeout: 15_000, interval: 50 },
    )
  }, 60_000)
})
