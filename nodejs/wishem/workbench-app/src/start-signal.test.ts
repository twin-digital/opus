// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { FOLDER_LINE } from '../tests/server-cleanup.ts'

const scripts = join(import.meta.dirname, '..', 'scripts')
const HELD_LINE = 'wishem: the start is held'
const LINE_LIMIT_MS = 20000
const EXIT_LIMIT_MS = 20000

/**
 * The new folders that a server names in its output.
 */
const newFolders = (output: string) =>
  output
    .split('\n')
    .filter((line) => line.startsWith(FOLDER_LINE))
    .map((line) => line.slice(FOLDER_LINE.length))

/**
 * Rejects when the promise does not settle within the limit.
 */
const within = <T>(promise: Promise<T>, ms: number, what: () => string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what()}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

describe('a terminate signal that arrives during the start of a script', () => {
  const children: ChildProcess[] = []
  const state: { copy: string } = { copy: '' }

  beforeAll(() => {
    state.copy = mkdtempSync(join(tmpdir(), 'wishem-e2e-model-'))
  })

  afterAll(() => {
    rmSync(state.copy, { recursive: true, force: true })
  })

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
  })

  const run = (script: string, args: string[]) => {
    const child = spawn('node', [join(scripts, script), ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
      env: { ...process.env, WISHEM_TEST_HOLD_START: '1' },
    })
    children.push(child)
    let text = ''
    const held = new Promise<void>((resolve, reject) => {
      const onData = (chunk: Buffer) => {
        text += chunk.toString()
        if (text.includes(HELD_LINE)) {
          resolve()
        }
      }
      child.stdout.on('data', onData)
      child.stderr.on('data', onData)
      child.once('close', () => {
        reject(new Error(`the script ended before the hold:\n${text}`))
      })
    })
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    return { child, held, exit, output: () => text }
  }

  it('runWorkbench ends with exit code 0 for SIGTERM at the hold point', { timeout: 60000 }, async () => {
    const child = spawn(
      'node',
      [
        '--input-type=module',
        '-e',
        'const { runWorkbench } = await import(process.env.START_SCRIPT); await runWorkbench({ port: 0, hubPort: 0, viewTypes: false })',
      ],
      {
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
        env: { ...process.env, WISHEM_TEST_HOLD_START: '1', START_SCRIPT: join(scripts, 'start.ts') },
      },
    )
    children.push(child)
    let text = ''
    const held = new Promise<void>((resolve, reject) => {
      const onData = (chunk: Buffer) => {
        text += chunk.toString()
        if (text.includes(HELD_LINE)) {
          resolve()
        }
      }
      child.stdout.on('data', onData)
      child.stderr.on('data', onData)
      child.once('close', () => {
        reject(new Error(`the script ended before the hold:\n${text}`))
      })
    })
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    await within(held, LINE_LIMIT_MS, () => `the hold line:\n${text}`)

    child.kill('SIGTERM')

    expect(await within(exit, EXIT_LIMIT_MS, () => `the exit:\n${text}`)).toBe(0)
  })

  const cases = (['SIGTERM', 'SIGINT'] as const).flatMap((signal) => [
    { script: 'start.ts', signal },
    { script: 'e2e-server.ts', signal },
  ])

  it.each(cases)('$script ends with exit code 0 for $signal', { timeout: 60000 }, async ({ script, signal }) => {
    const args =
      script === 'start.ts' ?
        ['--port', '0', '--hub-port', '0', '--no-view-types']
      : ['--stage-fit', '--port', '0', '--model-copy', join(state.copy, signal)]
    const started = run(script, args)
    await within(started.held, LINE_LIMIT_MS, () => `the hold line:\n${started.output()}`)

    started.child.kill(signal)

    expect(await within(started.exit, EXIT_LIMIT_MS, () => `the exit:\n${started.output()}`)).toBe(0)
    const folders = newFolders(started.output())
    if (script === 'e2e-server.ts') {
      expect(folders).toContainEqual(expect.stringContaining('.e2e-stage-fit-model-'))
    }
    expect(folders.filter((folder) => existsSync(folder))).toEqual([])
  })
})
