// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  CallsFileError,
  callThroughClient,
  formatLine,
  parseCalls,
  runCalls,
  type CallResult,
  type Send,
  type ToolCall,
} from '../scripts/call-tools.js'
import type { Workbench } from '../scripts/start.js'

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

const script = join(import.meta.dirname, '..', 'scripts', 'call-tools.ts')

/**
 * A `send` that records each call and answers with the result of the same position.
 */
const fakeSend = (results: CallResult[]) => {
  const sent: { tool: string; args: Record<string, unknown> }[] = []
  const send: Send = (tool, args) => {
    sent.push({ tool, args })
    return Promise.resolve(results[sent.length - 1] ?? { isError: false, text: '', structured: {} })
  }
  return { send, sent }
}

const run = async (calls: ToolCall[], results: CallResult[]) => {
  const lines: string[] = []
  const { send, sent } = fakeSend(results)
  await runCalls(calls, send, (line) => lines.push(line))
  return { lines, sent }
}

const ok = (structured: unknown): CallResult => ({ isError: false, text: '', structured })
const call = (tool: string, args: Record<string, unknown> = {}): ToolCall => ({ tool, arguments: args })

describe('callThroughClient', () => {
  const workbench = {} as Workbench

  it('gives exit code 1 and a line, and sends no call, when the client cannot connect', async () => {
    const lines: string[] = []
    const connect = () => Promise.reject(new Error('connect ECONNREFUSED'))
    const code = await callThroughClient(workbench, [call('guide')], (line) => lines.push(line), connect)
    expect(code).toBe(1)
    expect(lines).toEqual(['wishem: error: cannot connect to the tool server: connect ECONNREFUSED'])
  })

  it('gives exit code 0 and the end line after the last call', async () => {
    const lines: string[] = []
    const { send, sent } = fakeSend([ok({ a: 1 })])
    const code = await callThroughClient(
      workbench,
      [call('guide')],
      (line) => lines.push(line),
      () => Promise.resolve(send),
    )
    expect(code).toBe(0)
    expect(sent).toHaveLength(1)
    expect(lines.at(-1)).toBe('wishem: the calls are done')
  })
})

describe('parseCalls', () => {
  it('names the file when the text is not JSON', () => {
    expect(() => parseCalls('{ nope', '/x/calls.json')).toThrow(
      new CallsFileError('the calls file /x/calls.json is not valid JSON'),
    )
  })

  it('names the file when the JSON is not a list', () => {
    expect(() => parseCalls('{}', '/x/calls.json')).toThrow(/\/x\/calls\.json is not a list of calls/)
  })

  it('refuses a list item with no tool', () => {
    expect(() => parseCalls('[{"tool":"guide"},{"arguments":{}}]', '/x/c.json')).toThrow(/item 2 has no "tool"/)
  })

  it('reads a correct file, with arguments that default to an empty object', () => {
    expect(parseCalls('[{"tool":"guide"},{"tool":"query","arguments":{"target":"product"}}]', 'f')).toEqual([
      { tool: 'guide', arguments: {} },
      { tool: 'query', arguments: { target: 'product' } },
    ])
  })
})

describe('formatLine', () => {
  it('prints ok with the JSON of the result', () => {
    expect(formatLine(3, 'query', ok({ a: 1 }))).toBe('wishem: call 3 query: ok {"a":1}')
  })

  it('prints error with the text on one line', () => {
    expect(formatLine(2, 'setField', { isError: true, text: 'The store refused the change.\n- bad (at x)' })).toBe(
      'wishem: call 2 setField: error: The store refused the change. - bad (at x)',
    )
  })
})

describe('the references of a call', () => {
  it('uses a reference as a value', async () => {
    const { sent, lines } = await run(
      [call('a'), call('b', { type: '$1.componentType', list: ['$1.fields.0'] })],
      [ok({ componentType: 'ct_1', fields: ['fld_1'] })],
    )

    expect(sent[1]?.args).toEqual({ type: 'ct_1', list: ['fld_1'] })
    expect(lines[1]).toContain(': ok')
  })

  it('uses a reference as the key of an object', async () => {
    const { sent } = await run([call('a'), call('b', { fields: { '$1.fields.0': 2 } })], [ok({ fields: ['fld_1'] })])

    expect(sent[1]?.args).toEqual({ fields: { fld_1: 2 } })
  })

  it('removes one $ from a string that starts with $$', async () => {
    const { sent } = await run([call('a'), call('b', { text: '$$1.x' })], [ok({ x: 'v' })])

    expect(sent[1]?.args).toEqual({ text: '$1.x' })
  })

  it('keeps a string with $ in a different form', async () => {
    const { sent } = await run([call('a', { one: 'cost $5', two: 'a $1.x b', three: '$x' })], [])

    expect(sent[0]?.args).toEqual({ one: 'cost $5', two: 'a $1.x b', three: '$x' })
  })

  it('gives an error line and sends no call for a call that gave an error result', async () => {
    const { sent, lines } = await run(
      [call('a'), call('b', { v: '$1.id' }), call('c')],
      [{ isError: true, text: 'no' }, ok({})],
    )

    expect(lines[1]).toBe('wishem: call 2 b: error: The reference "$1.id" does not resolve: call 1 has no result.')
    expect(sent.map((entry) => entry.tool)).toEqual(['a', 'c'])
  })

  it('gives an error line for a call that did not run', async () => {
    const { sent, lines } = await run([call('a', { v: '$9.id' }), call('b', { v: '$2.id' }), call('c')], [])

    expect(lines[0]).toBe('wishem: call 1 a: error: The reference "$9.id" does not resolve: call 9 has no result.')
    expect(lines[1]).toContain('call 2 has no result')
    expect(sent.map((entry) => entry.tool)).toEqual(['c'])
  })

  it('gives an error line for a name that the result does not have, and sends the next call', async () => {
    const { sent, lines } = await run(
      [call('a'), call('b', { v: '$1.missing' }), call('c', { v: '$1.list.5' }), call('d')],
      [ok({ list: [1] })],
    )

    expect(lines[1]).toBe(
      'wishem: call 2 b: error: The reference "$1.missing" does not resolve: call 1 has no field "missing".',
    )
    expect(lines[2]).toContain('call 1 has no field "5"')
    expect(sent.map((entry) => entry.tool)).toEqual(['a', 'd'])
  })
})

describe('call-tools.ts as a process', () => {
  const children: ChildProcess[] = []
  let folder = ''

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

  it(
    'names a calls file that is not JSON, starts no workbench, and ends with exit code 1',
    { timeout: 30000 },
    async () => {
      folder = mkdtempSync(join(tmpdir(), 'call-tools-'))
      const file = join(folder, 'calls.json')
      writeFileSync(file, '{ not json')
      const child = spawn('node', [script, '--calls', file, '--port', '0', '--hub-port', '0'], {
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      })
      children.push(child)
      let text = ''
      child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
      child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
      const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
      const code = await within(exit, 10000, () => `the exit:\n${text}`)

      expect(code).toBe(1)
      expect(text).toContain(file)
      expect(text).not.toContain('tool server')
    },
  )

  it.each([
    {
      what: 'a topic with no calls',
      args: ['--topic', 'assets', '--service', 'http://127.0.0.1:9/'],
      line: 'wishem: the topic assets has no section "The calls"',
    },
    {
      what: '--topic together with --calls',
      args: ['--topic', 'generators', '--service', 'http://127.0.0.1:9/', '--calls', 'calls.json'],
      line: 'wishem: --topic and --calls cannot be used together',
    },
    { what: '--topic with no --service', args: ['--topic', 'generators'], line: 'wishem: --topic needs --service' },
    {
      what: '--service with no --topic',
      args: ['--service', 'http://127.0.0.1:9/', '--calls', 'calls.json'],
      line: 'wishem: --service needs --topic',
    },
  ])(
    'refuses $what with one line and exit code 1, and starts no workbench',
    { timeout: 30000 },
    async ({ args, line }) => {
      folder = mkdtempSync(join(tmpdir(), 'call-tools-'))
      const folders = ['model', 'scripts', 'views', 'product'].flatMap((name) => [`--${name}`, join(folder, name)])
      const child = spawn('node', [script, ...args, ...folders, '--port', '0', '--hub-port', '0'], {
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      })
      children.push(child)
      let out = ''
      let errors = ''
      child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()))
      child.stderr.on('data', (chunk: Buffer) => (errors += chunk.toString()))
      const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
      const code = await within(exit, 15000, () => `the exit:\n${out}${errors}`)

      expect(code).toBe(1)
      expect(out).toBe(`${line}\n`)
    },
  )
})
