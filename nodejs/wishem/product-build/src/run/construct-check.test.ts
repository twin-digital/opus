// @vitest-environment node
// One build in beforeAll. Each check ends in under 1 second.
import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { constructProcessOptions } from './construct-options.js'
import { reapWhenParentDies } from './reap.js'
import { makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'

const BUILD_MS = 60_000
const CHECK_MS = 15_000
const TEST_MS = 30_000

/**
 * The script `Count` of the build. The test sets `WISHEM_TEST_MODE` in the environment of a check: the load check of
 * the builder has an empty environment, so the build passes.
 */
const COUNT = `const mode = process.env.WISHEM_TEST_MODE
if (mode === 'boom') throw new Error('boom')
if (mode === 'blind') throw { get stack() { throw new Error('no stack') } }
if (mode === 'big') throw new Error('x'.repeat(1024 * 1024))
if (mode === 'alive') setInterval(() => undefined, 1000)
export default {}
`

interface Checked {
  messages: { type?: unknown; text?: unknown; stack?: unknown }[]
  output: string
  code: number | null
}

const children: ChildProcess[] = []

/**
 * Runs `construct.mjs --check` of a build with the flags of the product, and collects its messages and output.
 */
const check = (folder: string, mode?: string): Promise<Checked> =>
  new Promise((resolve, reject) => {
    const options = constructProcessOptions(folder)
    const child = fork(`${folder}/construct.mjs`, ['--check'], {
      cwd: folder,
      detached: true,
      execArgv: options.execArgv,
      env: mode === undefined ? options.env : { ...options.env, WISHEM_TEST_MODE: mode },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    })
    children.push(child)
    if (child.pid !== undefined) {
      reapWhenParentDies(child.pid)
    }
    const result: Checked = { messages: [], output: '', code: null }
    const timer = setTimeout(() => {
      reject(new Error(`the check did not end in ${String(CHECK_MS)} ms:\n${result.output}`))
    }, CHECK_MS)
    child.on('message', (message) => result.messages.push(message as Checked['messages'][number]))
    child.stdout?.on('data', (chunk: Buffer) => (result.output += chunk.toString()))
    child.stderr?.on('data', (chunk: Buffer) => (result.output += chunk.toString()))
    child.once('close', (code) => {
      clearTimeout(timer)
      result.code = code
      resolve(result)
    })
  })

let build: RunBuild

beforeAll(async () => {
  build = await makeRunBuild({ scripts: { Count: COUNT } })
}, BUILD_MS)

afterEach(() => {
  for (const child of children.splice(0)) {
    if (child.pid !== undefined) {
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {
        // The group has ended.
      }
    }
  }
})

afterAll(async () => {
  await build.dispose()
})

describe('construct.mjs --check of a real build', () => {
  it('loads the sample product, ends with exit code 0, and starts no link', { timeout: TEST_MS }, async () => {
    const checked = await check(build.folder)

    expect(checked.messages).toEqual([{ type: 'loaded' }])
    expect(checked.output).toContain('wishem: the scripts of the build are loaded')
    expect(checked.output).not.toContain('link at')
    expect(checked.code).toBe(0)
  })

  it('gives load-failed with the text and a stack that names construct.mjs', { timeout: TEST_MS }, async () => {
    const checked = await check(build.folder, 'boom')

    expect(checked.messages).toHaveLength(1)
    expect(checked.messages[0]).toMatchObject({ type: 'load-failed', text: 'boom' })
    expect(String(checked.messages[0]?.stack)).toContain('construct.mjs')
    expect(checked.output).toContain('wishem: the scripts of the build cannot be loaded: boom')
    expect(checked.code).toBe(1)
  })

  it('sends a 1 MiB load-failed message in full before it ends', { timeout: TEST_MS }, async () => {
    const checked = await check(build.folder, 'big')

    expect(checked.messages).toHaveLength(1)
    expect(String(checked.messages[0]?.text)).toHaveLength(1024 * 1024)
    expect(String(checked.messages[0]?.stack).length).toBeGreaterThan(1024 * 1024)
    expect(checked.code).toBe(1)
  })

  it('gives load-failed with an empty stack for a value whose stack getter throws', { timeout: TEST_MS }, async () => {
    const checked = await check(build.folder, 'blind')

    expect(checked.messages).toEqual([{ type: 'load-failed', text: '[object Object]', stack: '' }])
    expect(checked.code).toBe(1)
  })

  it('loads a package that starts an interval, and ends with exit code 0', { timeout: TEST_MS }, async () => {
    const checked = await check(build.folder, 'alive')

    expect(checked.messages).toEqual([{ type: 'loaded' }])
    expect(checked.code).toBe(0)
  })
})
