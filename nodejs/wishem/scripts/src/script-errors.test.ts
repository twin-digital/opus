// @vitest-environment node
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const CHILD = fileURLToPath(new URL('script-errors.child.ts', import.meta.url))

const SOURCE_URL = new URL('./', import.meta.url).href

/**
 * Code of an inline process: the hook of the paths, the handler of the errors, and the line function. `mask` is the
 * source of the mask of the handler.
 */
const preludeOf = (mask: string): string => `
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
registerHooks({
  resolve: (specifier, context, next) => {
    if (specifier.startsWith('.') && specifier.endsWith('.js') && context.parentURL !== undefined) {
      const target = new URL(specifier.replace(/\\.js$/, '.ts'), context.parentURL)
      if (existsSync(fileURLToPath(target))) {
        return next(target.href, context)
      }
    }
    return next(specifier, context)
  },
})
const { handleScriptErrors, inScript } = await import(${JSON.stringify(SOURCE_URL)} + 'script-errors.ts')
const argument = process.argv.at(-1)
handleScriptErrors((line) => {
  process.stdout.write('LINE ' + line + '\\n')
  process.stdout.write('WELL ' + String(line.isWellFormed()) + '\\n')
  setImmediate(() => {
    setImmediate(() => {
      process.exit(0)
    })
  })
}, ${mask})
`

/**
 * The limit of the wait for the end of the child: at least 3 times the expected time of less than 1 second.
 */
const END_MS = 10_000

/**
 * The limit of the test: more than `END_MS`.
 */
const TEST_MS = 30_000

interface Run {
  code: number | null
  lines: string[]
  /**
   * The lines `ERR <text>` of the child.
   */
  errors: string[]
  /**
   * One value for each line: whether its text has no lone surrogate before the child writes it.
   */
  wellFormed: boolean[]
  stderr: string
}

describe('script errors in a process', () => {
  let child: ChildProcess | undefined

  afterEach(() => {
    child?.kill('SIGKILL')
    child = undefined
  })

  const spawnRun = (label: string, args: string[]): Promise<Run> =>
    new Promise((resolve, reject) => {
      const started = spawn(process.execPath, ['--conditions=source', ...args], {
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
        reject(new Error(`the case ${label} did not end in ${String(END_MS)} ms`))
      }, END_MS)
      started.on('close', (code) => {
        clearTimeout(timer)
        const lines = stdout
          .split('\n')
          .filter((line) => line.startsWith('LINE '))
          .map((line) => line.slice(5))
        const errors = stdout
          .split('\n')
          .filter((line) => line.startsWith('ERR '))
          .map((line) => line.slice(4))
        const wellFormed = stdout
          .split('\n')
          .filter((line) => line.startsWith('WELL '))
          .map((line) => line === 'WELL true')
        resolve({ code, lines, errors, wellFormed, stderr })
      })
    })

  const run = (scenario: string, folder = ''): Promise<Run> => spawnRun(scenario, [CHILD, scenario, folder])

  /**
   * Runs `body` after the prelude in a new process. `argument` is the last argument of the process.
   */
  const runInline = (label: string, body: string, argument: string, mask = 'undefined'): Promise<Run> =>
    spawnRun(label, ['--input-type=module', '--eval', `${preludeOf(mask)}${body}`, argument])

  /**
   * The line of the first asynchronous error of a script A that a promise rejection with `message` makes.
   */
  const lineOfRejection = (message: string, mask?: string): Promise<Run> =>
    runInline(
      'rejection',
      `inScript({ name: 'A' }, () => {
  void Promise.reject(new Error(JSON.parse(argument)))
})`,
      JSON.stringify(message),
      mask,
    )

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

    it('ends the text on the standard error with one newline', { timeout: TEST_MS }, async () => {
      const result = await run('own-rejection')
      expect(result.stderr.endsWith('\n')).toBe(true)
      expect(result.stderr.endsWith('\n\n')).toBe(false)
    })

    it('ends the process with code 1 for a reason with hostile traps', { timeout: TEST_MS }, async () => {
      const result = await run('own-hostile')
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('{}')
    })

    it(
      'ends the process with code 1 and a fixed text for an error whose inspect throws',
      { timeout: TEST_MS },
      async () => {
        const result = await run('own-hostile-inspect')
        expect(result.code).toBe(1)
        expect(result.stderr).toContain('The error has no text.')
        expect(result.lines).toEqual([])
      },
    )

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
      expect(result.lines).toEqual([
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

    it('applies the mask to the raw text before the escape and the cut', { timeout: TEST_MS }, async () => {
      const result = await lineOfRejection(
        `${'x'.repeat(492)}fake-key\n5f2c`,
        `(text) => text.replace('fake-key\\n5f2c', '[m]')`,
      )
      expect(result.lines).toEqual([`the script A has an asynchronous error: ${'x'.repeat(492)}[m]`])
    })

    it('gives a fixed text when the mask throws', { timeout: TEST_MS }, async () => {
      const result = await lineOfRejection('fake-key-5f2c', `() => { throw new Error('mask boom') }`)
      expect(result.code).toBe(0)
      expect(result.lines).toEqual(['the script A has an asynchronous error: [the guard failed]'])
    })

    it('replaces a lone surrogate of the text', { timeout: TEST_MS }, async () => {
      const result = await lineOfRejection('a\ud800b')
      expect(result.lines).toEqual(['the script A has an asynchronous error: a\ufffdb'])
      expect(result.wellFormed).toEqual([true])
    })

    it('replaces a lone surrogate at the end of a text that is not cut', { timeout: TEST_MS }, async () => {
      const result = await lineOfRejection('ab\ud800')
      expect(result.lines).toEqual(['the script A has an asynchronous error: ab\ufffd'])
      expect(result.wellFormed).toEqual([true])
    })

    it.each(['\ud800', '\udbff'])(
      'drops a high surrogate at the end of the cut text (%j)',
      { timeout: TEST_MS },
      async (unit) => {
        const result = await lineOfRejection(`${'x'.repeat(499)}${unit}tail`)
        expect(result.lines).toEqual([`the script A has an asynchronous error: ${'x'.repeat(499)}...`])
      },
    )

    it(
      'cuts a text of 500 characters that is longer than 500 characters after the escape',
      {
        timeout: TEST_MS,
      },
      async () => {
        const result = await lineOfRejection(`${'x'.repeat(499)}\n`)
        expect(result.lines).toEqual([`the script A has an asynchronous error: ${'x'.repeat(499)}\\...`])
      },
    )

    it('replaces U+001F, the last control character of the first range', { timeout: TEST_MS }, async () => {
      const result = await lineOfRejection('a\u001fb')
      expect(result.lines).toEqual(['the script A has an asynchronous error: a\\u001fb'])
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

    it(
      'replaces each control character and line separator, also U+0080 to U+009F, U+2028, and U+2029',
      async () => {
        const result = await run('reason:rejection:separators')
        expect(result.code).toBe(0)
        expect(result.lines).toEqual([
          'the script A has an asynchronous error: a\\u0080b\\u0085c\\u009fd\\u2028e\\u2029f\\u007fg\\u0000h',
        ])
      },
      TEST_MS,
    )

    it.each([
      ['object-message', 'The error has no text.'],
      ['throwing-to-string', 'The error has no text.'],
      ['getter-message', 'The error has no text.'],
      ['proxy', 'The error has no text.'],
      ['revoked-proxy', 'The error has no text.'],
      ['hostile-name-stack', 'named'],
    ])('gives the text of the hostile reason %s', { timeout: TEST_MS }, async (key, text) => {
      for (const channel of ['rejection', 'timer']) {
        const result = await run(`reason:${channel}:${key}`)
        expect(result.code, `${channel} ${key}`).toBe(0)
        expect(result.lines, `${channel} ${key}`).toEqual([`the script A has an asynchronous error: ${text}`])
      }
    })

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

    it.each([
      ['message', 'Bad.ts: the code file cannot be loaded: txt', true],
      ['proxy', 'Bad.ts: the code file cannot be loaded: The error has no text.', false],
      ['getter-message', 'Bad.ts: the default export cannot be read: txt', true],
      ['getter-proxy', 'Bad.ts: the default export cannot be read: The error has no text.', false],
    ])('keeps the process alive for a hostile value (%s)', { timeout: TEST_MS }, async (key, text, leaks) => {
      folder = await mkdtemp(join(tmpdir(), 'wishem-script-errors-'))
      const result = await run(`load-hostile:${key}`, folder)
      expect(result.code).toBe(0)
      expect(result.errors).toEqual([text])
      expect(result.lines).toEqual(leaks ? ['the script Bad has an asynchronous error: leak'] : [])
    })

    it('gives one line for the top-level code and the text of an import error', { timeout: TEST_MS }, async () => {
      folder = await mkdtemp(join(tmpdir(), 'wishem-script-errors-'))
      await writeFile(
        join(folder, 'Bad.script.json'),
        JSON.stringify({ componentType: 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512', props: {} }),
      )
      await writeFile(
        join(folder, 'Bad.ts'),
        "void Promise.reject(new Error('top boom'))\nthrow { toString() { void Promise.reject(new Error('text boom')); return 'bad text' } }\nexport default {}\n",
      )
      const result = await runInline(
        'load-import-error-twice',
        `const { loadScriptSet } = await import(${JSON.stringify(SOURCE_URL)} + 'node.ts')
try {
  await loadScriptSet(argument)
} catch {
  // The load fails with a ScriptError.
}`,
        folder,
      )
      expect(result.code).toBe(0)
      expect(result.lines).toHaveLength(1)
    })

    it('gives one line for the top-level code and a handler of one load', { timeout: TEST_MS }, async () => {
      folder = await mkdtemp(join(tmpdir(), 'wishem-script-errors-'))
      const result = await run('load-once', folder)
      expect(result.code).toBe(0)
      expect(result.lines).toEqual(['the script Top has an asynchronous error: top boom'])
    })

    it(
      'gives one line for the top-level code, a getter of the check, and a handler of one load',
      async () => {
        folder = await mkdtemp(join(tmpdir(), 'wishem-script-errors-'))
        const result = await run('load-three', folder)
        expect(result.code).toBe(0)
        expect(result.lines).toHaveLength(1)
        expect(result.lines[0]).toMatch(/^the script Top has an asynchronous error: (top|getter|handler) boom$/)
      },
      TEST_MS,
    )

    it(
      'gives one line with the name of the script that loads a shared helper file first',
      async () => {
        folder = await mkdtemp(join(tmpdir(), 'wishem-script-errors-'))
        const result = await run('load-helper', folder)
        expect(result.code).toBe(0)
        expect(result.lines).toEqual(['the script Color has an asynchronous error: helper boom'])
      },
      TEST_MS,
    )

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
