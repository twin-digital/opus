// @vitest-environment node
// Runs the steps 1 to 6, 8, and 9 of the test guide of the change 1014 with real child processes.
// The tests use the Node.js of the path: run them with Node.js 24 and with Node.js 26.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const callTools = join(import.meta.dirname, '..', 'scripts', 'call-tools.ts')
const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'check-calls.json')
const wishem = join(import.meta.dirname, '..', '..')
const sample = join(wishem, 'sample-product')

// Measured on the development computer: the 16 calls are done after 4 s. Each limit is more than 3 times that.
const DONE_LIMIT_MS = 100_000
const EXIT_LIMIT_MS = 15_000
const TEST_TIMEOUT = 260_000

const within = <T>(promise: Promise<T>, ms: number, what: () => string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what()}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
  line: (text: string, limit: number) => Promise<void>
}

const children: ChildProcess[] = []
let folder = ''

const run = (args: string[]): Run => {
  const child = spawn('node', [callTools, ...args], { stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  children.push(child)
  let text = ''
  const waiters: { text: string; resolve: () => void }[] = []
  const onData = (chunk: Buffer) => {
    text += chunk.toString()
    for (const waiter of waiters.splice(0)) {
      if (text.includes(waiter.text)) {
        waiter.resolve()
      } else {
        waiters.push(waiter)
      }
    }
  }
  child.stdout.on('data', onData)
  child.stderr.on('data', onData)
  const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
  const line = (wanted: string, limit: number) =>
    within(
      new Promise<void>((resolve, reject) => {
        if (text.includes(wanted)) {
          resolve()
          return
        }
        waiters.push({ text: wanted, resolve })
        void exit.then(() => {
          reject(new Error(`the process ended before "${wanted}":\n${text}`))
        })
      }),
      limit,
      () => `"${wanted}":\n${text}`,
    )
  return { child, output: () => text, exit, line }
}

afterEach(() => {
  for (const child of children.splice(0)) {
    try {
      if (child.pid !== undefined) {
        process.kill(-child.pid, 'SIGKILL')
      }
    } catch {
      // The group is already gone.
    }
  }
  rmSync(folder, { recursive: true, force: true })
})

/**
 * The folder `T` of the guide: copies of the sample product and of the base workbench, in a folder with a secret.
 */
const makeFolder = () => {
  const outer = mkdtempSync(join(tmpdir(), 'wishem-check-guide-'))
  folder = outer
  const t = join(outer, 'T')
  mkdirSync(t)
  writeFileSync(join(outer, 'secret.ts'), 'export const secret = 1\n')
  for (const name of ['model', 'scripts', 'views']) {
    cpSync(join(sample, name), join(t, name), { recursive: true })
  }
  cpSync(join(wishem, 'workbench', 'model'), join(t, 'wb'), { recursive: true })
  cpSync(join(wishem, 'workbench', 'scripts'), join(t, 'wbs'), { recursive: true })
  return t
}

const args = (t: string, calls: string) => [
  '--model',
  join(t, 'wb'),
  '--scripts',
  join(t, 'wbs'),
  '--product',
  join(t, 'model'),
  '--product-scripts',
  join(t, 'scripts'),
  '--product-views',
  join(t, 'views', 'react'),
  '--no-view-types',
  '--port',
  '0',
  '--hub-port',
  '0',
  '--calls',
  calls,
]

const resultLines = (output: string) => output.split('\n').filter((line) => line.startsWith('wishem: call '))

const snapshot = (dir: string): Record<string, string> => {
  const result: Record<string, string> = {}
  const walk = (relative: string) => {
    for (const entry of readdirSync(join(dir, relative), { withFileTypes: true })) {
      const path = join(relative, entry.name)
      if (entry.isDirectory()) {
        walk(path)
      } else {
        result[path] = readFileSync(join(dir, path), 'utf8')
      }
    }
  }
  walk('')
  return result
}

describe('the test guide of the code check, steps 1 to 6, 8, and 9', () => {
  it(
    'checks the code through the tool server and changes no file of the project',
    { timeout: TEST_TIMEOUT },
    async () => {
      const t = makeFolder()
      const calls = join(folder, 'calls.json')
      writeFileSync(calls, readFileSync(fixture, 'utf8').replaceAll('@T@', t))
      const before = { scripts: snapshot(join(t, 'scripts')), views: snapshot(join(t, 'views')) }

      // Step 1
      const tools = run(args(t, calls))
      await tools.line('wishem: the calls are done', DONE_LIMIT_MS)
      const results = resultLines(tools.output())
      expect(results).toHaveLength(16)
      const at = (n: number) => results[n - 1]
      // Step 2
      expect(at(1)).toMatch(/^wishem: call 1 readScript: ok /)
      expect(at(2)).toMatch(/^wishem: call 2 checkScript: ok .*"passes":true/)
      // Step 3
      for (const n of [4, 6, 8, 10]) {
        expect(at(n), String(n)).toMatch(/checkView: ok .*"passes":true/)
      }
      // Step 4
      expect(at(11)).toMatch(/checkScript: ok .*"passes":false/)
      expect(at(11)).toContain('"file":"Color.ts"')
      expect(at(11)).toContain('"code":"TS2322"')
      // Step 5
      expect(at(12)).toMatch(/addField: ok /)
      expect(at(13)).toMatch(/checkScript: ok .*"passes":true/)
      expect(at(14)).toMatch(/checkScript: ok .*"passes":false/)
      expect(at(14)).toContain('rate')
      // Step 6
      expect(at(15)).toMatch(/checkScript: ok .*"passes":false/)
      expect(at(16)).toMatch(/checkScript: ok .*"passes":false/)
      expect(existsSync(join(t, 'ran.txt'))).toBe(false)
      expect(existsSync(join(folder, 'ran.txt'))).toBe(false)

      // Step 8
      expect(snapshot(join(t, 'scripts'))).toEqual(before.scripts)
      expect(snapshot(join(t, 'views'))).toEqual(before.views)
      const definitions = snapshot(join(t, 'model', 'definitions'))
      const original = snapshot(join(sample, 'model', 'definitions'))
      const changed = Object.keys(definitions).filter((name) => definitions[name] !== original[name])
      expect(changed).toHaveLength(1)
      expect(definitions[changed[0] ?? '']).toContain('"rate"')
      expect(readFileSync(join(t, 'model', 'state.json'), 'utf8')).toBe(
        readFileSync(join(sample, 'model', 'state.json'), 'utf8'),
      )

      // Step 9
      const hand = readFileSync(join(t, 'scripts', 'Color.ts'), 'utf8').replace(
        'COLORS[event.ticks % COLORS.length]',
        '42',
      )
      expect(hand).not.toBe(readFileSync(join(t, 'scripts', 'Color.ts'), 'utf8'))
      writeFileSync(join(t, 'scripts', 'Color.ts'), hand)
      const handCalls = join(folder, 'hand-calls.json')
      writeFileSync(
        handCalls,
        JSON.stringify([
          { tool: 'readScript', arguments: { target: 'product', name: 'Color' } },
          { tool: 'checkScript', arguments: { target: 'product', name: 'Color', code: '$1.code' } },
        ]),
      )
      const again = run(args(t, handCalls))
      await again.line('wishem: the calls are done', DONE_LIMIT_MS)
      const hand2 = resultLines(again.output())
      expect(hand2[1]).toMatch(/checkScript: ok .*"passes":false/)
      expect(hand2[1]).toContain('"file":"Color.ts"')

      for (const run of [tools, again]) {
        run.child.kill('SIGTERM')
        expect(await within(run.exit, EXIT_LIMIT_MS, () => run.output())).toBe(0)
      }
    },
  )
})
