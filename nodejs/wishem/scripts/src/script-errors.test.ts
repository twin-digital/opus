// @vitest-environment node
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const CHILD = fileURLToPath(new URL('script-errors.child.ts', import.meta.url))

/** The limit of the wait for the end of the child: at least 3 times the expected time of less than 1 second. */
const END_MS = 10_000

/** The limit of the test: more than `END_MS`. */
const TEST_MS = 30_000

interface Run {
  code: number | null
  lines: string[]
  stderr: string
}

describe('script errors in a process', () => {
  let child: ChildProcess | undefined

  afterEach(() => {
    child?.kill('SIGKILL')
    child = undefined
  })

  const run = (scenario: string, folder = ''): Promise<Run> =>
    new Promise((resolve, reject) => {
      const started = spawn(process.execPath, ['--conditions=source', CHILD, scenario, folder], {
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      child = started
      let stdout = ''
      let stderr = ''
      started.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString()
      })
      started.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString()
      })
      const timer = setTimeout(() => {
        reject(new Error(`the case ${scenario} did not end in ${String(END_MS)} ms`))
      }, END_MS)
      started.on('close', (code) => {
        clearTimeout(timer)
        const lines = stdout
          .split('\n')
          .filter((line) => line.startsWith('LINE '))
          .map((line) => line.slice(5))
        resolve({ code, lines, stderr })
      })
    })

  describe('an error that no script made', () => {
    it.each(['own-rejection', 'own-timer'])(
      'ends the process with code 1 and its text for %s',
      { timeout: TEST_MS },
      async (name) => {
        const result = await run(name)
        expect(result.code).toBe(1)
        expect(result.stderr).toContain('own boom')
        expect(result.lines).toEqual([])
      },
    )

    it('ends the process with code 1 for a reason with hostile traps', { timeout: TEST_MS }, async () => {
      const result = await run('own-hostile')
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('{}')
    })

    it('ends the process with code 1 and its text when the line function throws', { timeout: TEST_MS }, async () => {
      const result = await run('online-throws')
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('line boom')
    })

    it('ends the process with code 1 after an error of a script', { timeout: TEST_MS }, async () => {
      const result = await run('own-after-scope')
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('own boom')
      expect(result.lines).toEqual(['the script A has an asynchronous error: scope boom'])
    })
  })

  describe('an error that a script made', () => {
    it.each([
      ['scope-rejection', 'boom'],
      ['scope-timer', 'timer boom'],
      ['scope-socket', 'ECONNREFUSED'],
    ])('gives one line and continues for %s', { timeout: TEST_MS }, async (name, text) => {
      const result = await run(name)
      expect(result.code).toBe(0)
      expect(result.lines).toHaveLength(1)
      expect(result.lines[0]).toMatch(new RegExp(`^the script A has an asynchronous error: .*${text}`))
    })

    it('gives one line for two errors of one script', { timeout: TEST_MS }, async () => {
      const result = await run('scope-two-errors')
      expect(result.code).toBe(0)
      expect(result.lines).toEqual(['the script A has an asynchronous error: first'])
    })

    it('gives one line for each of two scripts', { timeout: TEST_MS }, async () => {
      const result = await run('scope-two-scopes')
      expect(result.code).toBe(0)
      expect([...result.lines].sort()).toEqual([
        'the script A has an asynchronous error: first',
        'the script B has an asynchronous error: second',
      ])
    })

    it('gives a line with no text for a reason with hostile traps', { timeout: TEST_MS }, async () => {
      const result = await run('scope-hostile')
      expect(result.code).toBe(0)
      expect(result.lines).toEqual(['the script A has an asynchronous error: The error has no text.'])
    })

    it('gives one line when a trap of the reason starts a rejection', { timeout: TEST_MS }, async () => {
      const result = await run('scope-trap-rejection')
      expect(result.code).toBe(0)
      expect(result.lines).toHaveLength(1)
    })

    it('limits the length of the line', { timeout: TEST_MS }, async () => {
      const result = await run('scope-long')
      expect(result.code).toBe(0)
      expect(result.lines).toHaveLength(1)
      expect(result.lines[0]).toBe(`the script A has an asynchronous error: ${'x'.repeat(500)}...`)
    })

    it('gives a text of exactly 500 characters with no cut', { timeout: TEST_MS }, async () => {
      const result = await run('reason:rejection:exact-limit')
      expect(result.lines).toEqual([`the script A has an asynchronous error: ${'y'.repeat(500)}`])
    })

    it('cuts a text of 501 characters at 500 characters', { timeout: TEST_MS }, async () => {
      const result = await run('reason:rejection:over-limit')
      expect(result.lines).toEqual([`the script A has an asynchronous error: ${'y'.repeat(500)}...`])
    })

    it('makes no lone surrogate when the cut is inside a pair', { timeout: TEST_MS }, async () => {
      const result = await run('reason:rejection:surrogate')
      expect(result.lines).toEqual([`the script A has an asynchronous error: ${'x'.repeat(499)}...`])
    })

    it('replaces a lone surrogate of the text', { timeout: TEST_MS }, async () => {
      const result = await run('reason:rejection:lone-surrogate')
      expect(result.lines).toHaveLength(1)
      expect((result.lines[0] ?? '').isWellFormed()).toBe(true)
    })

    it.each(['rejection', 'timer'])(
      'gives one line for a text with line breaks and control characters (%s)',
      { timeout: TEST_MS },
      async (channel) => {
        const result = await run(`reason:${channel}:newline`)
        expect(result.code).toBe(0)
        expect(result.lines).toEqual(['the script A has an asynchronous error: a\\nwishem: forged\\u001b[31m\\r\\t'])
        expect(result.stderr).toBe('')
      },
    )

    it.each(['rejection', 'timer'])(
      'gives the text of a message that is a Symbol (%s)',
      { timeout: TEST_MS },
      async (channel) => {
        const result = await run(`reason:${channel}:symbol-message`)
        expect(result.code).toBe(0)
        expect(result.lines).toEqual(['the script A has an asynchronous error: Symbol(m)'])
      },
    )

    it.each(['object-message', 'throwing-to-string', 'getter-message', 'proxy', 'revoked-proxy', 'hostile-name-stack'])(
      'gives a fixed text for the hostile reason %s',
      { timeout: TEST_MS },
      async (key) => {
        for (const channel of ['rejection', 'timer']) {
          const result = await run(`reason:${channel}:${key}`)
          expect(result.code, `${channel} ${key}`).toBe(0)
          expect(result.lines, `${channel} ${key}`).toHaveLength(1)
          expect(result.lines[0], `${channel} ${key}`).toMatch(/^the script A has an asynchronous error: /)
        }
      },
    )

    it('prints no second line for a text that makes a second error in the handler', { timeout: TEST_MS }, async () => {
      const result = await run('text-starts-error')
      expect(result.code).toBe(0)
      expect(result.lines).toEqual(['the script A has an asynchronous error: first'])
    })
  })

  describe('the load of a script file', () => {
    let folder = ''

    afterEach(async () => {
      await rm(folder, { recursive: true, force: true })
    })

    it.each([
      ['a timer', "setTimeout(() => { throw new Error('top boom') }, 0)"],
      ['a rejection', "void Promise.reject(new Error('top boom'))"],
    ])(
      'gives one line for an error of the top-level code that starts %s',
      { timeout: TEST_MS },
      async (_name, code) => {
        folder = await mkdtemp(join(tmpdir(), 'wishem-script-errors-'))
        await writeFile(
          join(folder, 'Top.script.json'),
          JSON.stringify({ componentType: 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512', props: {} }),
        )
        await writeFile(join(folder, 'Top.ts'), `${code}\nexport default {}\n`)
        const result = await run('load-folder', folder)
        expect(result.code).toBe(0)
        expect(result.lines).toEqual(['the script Top has an asynchronous error: top boom'])
      },
    )
  })

  describe('the check and the text of a load error', () => {
    let folder = ''

    afterEach(async () => {
      await rm(folder, { recursive: true, force: true })
    })

    it.each([
      ['load-getter', 'getter boom'],
      ['load-import-text', 'text boom'],
    ])('gives one line for %s', { timeout: TEST_MS }, async (name, text) => {
      folder = await mkdtemp(join(tmpdir(), 'wishem-script-errors-'))
      const result = await run(name, folder)
      expect(result.code).toBe(0)
      expect(result.lines).toHaveLength(1)
      expect(result.lines[0]).toMatch(new RegExp(`^the script (Top|Bad) has an asynchronous error: ${text}$`))
    })

    it('gives one line for the top-level code and a handler of one load', { timeout: TEST_MS }, async () => {
      folder = await mkdtemp(join(tmpdir(), 'wishem-script-errors-'))
      const result = await run('load-once', folder)
      expect(result.code).toBe(0)
      expect(result.lines).toEqual(['the script Top has an asynchronous error: top boom'])
    })

    it('gives a new line for a new load', { timeout: TEST_MS }, async () => {
      folder = await mkdtemp(join(tmpdir(), 'wishem-script-errors-'))
      const result = await run('load-twice', folder)
      expect(result.code).toBe(0)
      expect(result.lines).toEqual([
        'the script Top has an asynchronous error: top boom',
        'the script Top has an asynchronous error: top boom',
      ])
    })
  })

  describe('code of ours that a script starts', () => {
    it('ends the process for an error of the work of the line function', { timeout: TEST_MS }, async () => {
      const result = await run('log-in-scope')
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('log boom')
    })

    it(
      'ends the process for a rejection of WebAssembly compile, which has no scope',
      { timeout: TEST_MS },
      async () => {
        const result = await run('wasm-compile')
        expect(result.code).toBe(1)
        expect(result.lines).toEqual([])
      },
    )

    it('ends the process for an error of a function that leaves the scope', { timeout: TEST_MS }, async () => {
      const result = await run('out-of-scope')
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('given boom')
    })
  })
})
