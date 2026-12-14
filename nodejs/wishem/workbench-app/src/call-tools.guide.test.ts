// @vitest-environment node
// Runs the steps 1, 2, 4, 5, and 7 of the test guide of the change 874 with real child processes.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const callTools = join(import.meta.dirname, '..', 'scripts', 'call-tools.ts')
const start = join(import.meta.dirname, '..', 'scripts', 'start.ts')
const wishemRoot = join(import.meta.dirname, '..', '..')
const calls = join(import.meta.dirname, '..', 'tests', 'fixtures', 'guide-calls.json')
const sample = join(import.meta.dirname, '..', '..', 'sample-product')
const workbench = join(import.meta.dirname, '..', '..', 'workbench')

// Measured on the development computer: the calls are done after 0.8 s, and the whole test takes 1.6 s.
// Each limit is more than 3 times the measured time of its wait.
const DONE_LIMIT_MS = 45000
const STATUS_LIMIT_MS = 5000
const EXIT_LIMIT_MS = 15000
const START_LIMIT_MS = 45000

const within = <T>(promise: Promise<T>, ms: number, what: () => string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what()}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/**
 * Waits until a file holds a text. The store writes the files after the input applies.
 */
const fileHolds = async (file: string, text: string, ms: number) => {
  await vi.waitFor(
    () => {
      if (!existsSync(file) || !readFileSync(file, 'utf8').includes(text)) {
        throw new Error(`timeout: ${file} does not hold ${text}`)
      }
    },
    { timeout: ms, interval: 50 },
  )
}

const refuses = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(port, '127.0.0.1')
    socket.once('connect', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', () => {
      resolve(true)
    })
  })

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
  line: (text: string, limit: number) => Promise<void>
}

describe('the test guide of the tool server', () => {
  const children: ChildProcess[] = []
  let folder = ''

  const run = (script: string, args: string[]): Run => {
    const child = spawn('node', [script, ...args], { stdio: ['ignore', 'pipe', 'pipe'], detached: true })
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

  it('sends the calls, writes the files, refuses a call with no token, and stops', { timeout: 140000 }, async () => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-guide-'))
    cpSync(join(sample, 'model'), join(folder, 'model'), { recursive: true })
    cpSync(join(sample, 'views'), join(folder, 'views'), { recursive: true })
    cpSync(join(sample, 'scripts'), join(folder, 'scripts'), { recursive: true })
    cpSync(join(workbench, 'model'), join(folder, 'wb'), { recursive: true })
    const productArgs = [
      '--model',
      join(folder, 'wb'),
      '--scripts',
      join(workbench, 'scripts'),
      '--product',
      join(folder, 'model'),
      '--product-views',
      join(folder, 'views', 'react'),
      '--product-scripts',
      join(folder, 'scripts'),
      '--port',
      '0',
      '--hub-port',
      '0',
      '--no-view-types',
    ]

    // Step 1
    const tools = run(callTools, [...productArgs, '--calls', calls])
    await tools.line('wishem: the calls are done', DONE_LIMIT_MS)
    const lines = tools.output().split('\n')
    const toolLine = lines.findIndex((line) => /^wishem: tool server at http:\/\/127\.0\.0\.1:\d+\/mcp$/.test(line))
    const pageLine = lines.findIndex((line) => line.startsWith('wishem: workbench at '))
    expect(toolLine).toBeGreaterThan(-1)
    expect(toolLine).toBeLessThan(pageLine)
    const address = /wishem: tool server at (http:\/\/127\.0\.0\.1:(\d+)\/mcp)/.exec(tools.output())
    const port = Number(address?.[2])

    // Step 2
    const results = lines.filter((line) => line.startsWith('wishem: call '))
    expect(results).toHaveLength(11)
    const status = results.map((line, index) => {
      const match = /^wishem: call (\d+) (\w+): (ok|error:)/.exec(line)
      expect(match?.[1]).toBe(String(index + 1))
      return match?.[3]
    })
    expect(status).toEqual(['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'error:', 'ok', 'error:', 'error:'])
    expect(results[4]).toMatch(/^wishem: call 5 addComponentType: ok \{"ok":true,"seq":\d+,"componentType":"ct_/)
    expect(results[5]).toMatch(/^wishem: call 6 addEntity: ok \{"ok":true,"seq":\d+,"entity":"e_/)
    expect(results[7]).toContain('error: The store refused the change.')
    expect(results[7]).toContain('has the value "ten" for the field "count" of "Counter"')
    expect(results[9]).toContain('The name "../secret" is not correct.')
    expect(results[10]).toContain(
      'No guide topic has the name "physics". The topics are: assets, generators, image-filters, image-pipeline, model-contract, packages, pixellab, renderers, script-api, sidecars, stage-types, tasks, view-api, workbench-and-product.',
    )

    // No line holds a token: a token is 43 base64url characters after "Bearer".
    expect(tools.output()).not.toMatch(/Bearer\s+[A-Za-z0-9_-]{43}/)

    // Step 4
    await fileHolds(join(folder, 'model', 'state.json'), '"enabled": false', STATUS_LIMIT_MS)
    const definitions = readdirSync(join(folder, 'model', 'definitions'))
    expect(definitions).toHaveLength(5)
    const texts = definitions.map((name) => readFileSync(join(folder, 'model', 'definitions', name), 'utf8'))
    expect(texts.filter((text) => text.includes('"Flicker"'))).toHaveLength(1)
    const color = texts.find((text) => text.includes('"Color"'))
    expect(color).toContain('"color"')
    expect(color).toContain('"alpha"')
    const state = readFileSync(join(folder, 'model', 'state.json'), 'utf8')
    const entities = (JSON.parse(state) as { entities: unknown[] }).entities
    expect(entities).toHaveLength(2)
    expect(state).toContain('"enabled": false')
    // The lines of the calls hold the text of the results. The other lines name no definition file and no state file.
    expect(lines.filter((line) => !line.startsWith('wishem: call ')).join('\n')).not.toMatch(/definitions|state\.json/)

    // Step 5
    const response = await within(
      fetch(address?.[1] ?? '', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
      STATUS_LIMIT_MS,
      () => 'the status of the request without a token',
    )
    expect(response.status).toBe(401)

    // Step 7
    tools.child.kill('SIGTERM')
    expect(await within(tools.exit, EXIT_LIMIT_MS, () => tools.output())).toBe(0)
    expect(await refuses(port)).toBe(true)

    const again = run(start, productArgs)
    await again.line('wishem: workbench at', START_LIMIT_MS)
    expect(again.output()).toContain('wishem: product: 5 component types, 2 entities')
    // The path of the worktree can hold the word problem.
    expect(again.output().replaceAll(wishemRoot, '')).not.toMatch(/problem|error/i)
    again.child.kill('SIGTERM')
    expect(await within(again.exit, EXIT_LIMIT_MS, () => again.output())).toBe(0)
    expect(existsSync(join(folder, 'model', 'state.json'))).toBe(true)
  })
})
