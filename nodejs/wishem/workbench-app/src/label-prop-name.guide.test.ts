// @vitest-environment node
// Runs the steps 2 and 3 of the test guide of the change 1436 with real child processes.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const callTools = join(import.meta.dirname, '..', 'scripts', 'call-tools.ts')
const sample = join(import.meta.dirname, '..', '..', 'sample-product')
const workbench = join(import.meta.dirname, '..', '..', 'workbench')

// Measured: one run is done after 2 s and stops after 1 s. Both limits are at least 3 times that time.
const DONE_LIMIT_MS = 18000
const EXIT_LIMIT_MS = 8000
const TEST_TIMEOUT_MS = 140000

const within = <T>(promise: Promise<T>, ms: number, what: () => string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what()}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

const product = 'product'

// Calls 1 to 5: a Room with the field "Tile size", a Hero that requires `tileSize`, the two entities, and a query.
const SETUP = [
  {
    tool: 'addComponentType',
    arguments: { target: product, label: 'Room', fields: [{ label: 'Tile size', type: 'number' }] },
  },
  {
    tool: 'addComponentType',
    arguments: {
      target: product,
      label: 'Hero',
      fields: [
        { label: 'room', type: 'component', requires: [{ name: 'tileSize', type: 'number' }] },
        { label: 'size', type: 'number' },
      ],
    },
  },
  {
    tool: 'addEntity',
    arguments: {
      target: product,
      components: [{ type: '$1.componentType', fields: { '$1.fields.0': 32 } }],
    },
  },
  {
    tool: 'addEntity',
    arguments: {
      target: product,
      components: [{ type: '$2.componentType', fields: { '$2.fields.0': '$3.components.0' } }],
    },
  },
  { tool: 'query', arguments: { target: product } },
]

const HERO_CODE = `import type { Handlers } from './Hero.script.gen.js'

export default {
  'time/advance': (_props, { ref }) => ({ size: ref('room')?.tileSize }),
} satisfies Handlers
`

const SCRIPT_CALLS = [
  ...SETUP,
  {
    tool: 'writeScript',
    arguments: {
      target: product,
      name: 'Hero',
      code: HERO_CODE,
      sidecar: { componentType: '$2.componentType' },
      wish: 'The hero takes the tile size of its room.',
    },
  },
  { tool: 'playTest', arguments: { steps: [{ advance: { ticks: 1 } }], read: ['$4.components.0'] } },
]

interface Field {
  label: string
  value: unknown
}

describe('the test guide of the label with a space', () => {
  const children: ChildProcess[] = []
  const roots: string[] = []

  /**
   * Runs `call-tools.ts` on a new copy of the sample product with the calls, stops it with Ctrl+C, and gives the lines.
   */
  const session = async (calls: unknown[]): Promise<{ folder: string; lines: string[] }> => {
    const root = mkdtempSync(join(tmpdir(), 'wishem-label-prop-guide-'))
    roots.push(root)
    const folder = join(root, 'product')
    for (const part of ['model', 'views', 'scripts']) {
      cpSync(join(sample, part), join(folder, part), { recursive: true })
    }
    cpSync(join(workbench, 'model'), join(root, 'wb'), { recursive: true })
    const file = join(root, 'calls.json')
    writeFileSync(file, JSON.stringify(calls))
    const args = [
      callTools,
      '--model',
      join(root, 'wb'),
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
      '--calls',
      file,
    ]
    const child = spawn('node', args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true })
    children.push(child)
    let text = ''
    let done: () => void = () => undefined
    const finished = new Promise<void>((resolve, reject) => {
      done = resolve
      child.once('close', () => {
        reject(new Error(`the process ended before the last call:\n${text}`))
      })
    })
    const onData = (chunk: Buffer) => {
      text += chunk.toString()
      if (text.includes('wishem: the calls are done')) {
        done()
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    await within(finished, DONE_LIMIT_MS, () => `the calls:\n${text}`)
    // Ctrl+C sends the signal to the process group.
    process.kill(-(child.pid ?? 0), 'SIGINT')
    expect(await within(exit, EXIT_LIMIT_MS, () => `the exit:\n${text}`)).toBe(0)
    return { folder, lines: text.split('\n') }
  }

  /**
   * The text after `wishem: call <n> <tool>: ok `, which must be there.
   */
  const resultOf = (lines: string[], n: number, tool: string): string => {
    const prefix = `wishem: call ${String(n)} ${tool}: ok `
    const line = lines.find((candidate) => candidate.startsWith(`wishem: call ${String(n)} `))
    expect(line?.startsWith(prefix), line).toBe(true)
    return line?.slice(prefix.length) ?? ''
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
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('meets a requirement by the prop name of a label', { timeout: TEST_TIMEOUT_MS }, async () => {
    // Step 2
    const first = await session(SETUP)
    for (const [index, tool] of ['addComponentType', 'addComponentType', 'addEntity', 'addEntity'].entries()) {
      resultOf(first.lines, index + 1, tool)
    }
    const query = JSON.parse(resultOf(first.lines, 5, 'query')) as { warnings?: string[] }
    expect(query.warnings ?? []).toEqual([])

    // Step 3
    const second = await session(SCRIPT_CALLS)
    const query2 = JSON.parse(resultOf(second.lines, 5, 'query')) as { warnings?: string[] }
    expect(query2.warnings ?? []).toEqual([])
    const written = resultOf(second.lines, 6, 'writeScript')
    expect(written).not.toContain('Room')
    expect(existsSync(join(second.folder, 'scripts', 'Room.ts'))).toBe(false)
    expect(existsSync(join(second.folder, 'scripts', 'Room.script.json'))).toBe(false)
    expect(existsSync(join(second.folder, 'scripts', 'Hero.ts'))).toBe(true)
    const play = JSON.parse(resultOf(second.lines, 7, 'playTest')) as {
      steps: { values: { fields: Field[] }[] }[]
    }
    const size = play.steps[0]?.values[0]?.fields.find((field) => field.label === 'size')?.value
    expect(size).toBe(32)
  })
})
