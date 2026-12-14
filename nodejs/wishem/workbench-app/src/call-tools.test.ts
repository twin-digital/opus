// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { agentInputs, createWishList, type AgentPart } from '@thrashplay/wishem-agent/wishes'
import type { ConstructEntry, PassResult } from '@thrashplay/wishem-construct-manager'
import type { Model } from '@thrashplay/wishem-core'
import {
  createHub,
  openLink,
  webSocketChannel,
  type Hub,
  type HubEvent,
  type Input,
  type IoSubsystem,
  type Port,
  type SubmitResult,
} from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  answeringSend,
  CallsFileError,
  callThroughClient,
  parseAnswer,
  formatLine,
  inputSender,
  parseCalls,
  runCalls,
  type CallItem,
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

/**
 * A workbench hub with one input port. A test sets the construct list, and each set is one applied event.
 */
const fakeHub = (answer: (input: Input) => SubmitResult = () => ({ ok: true, seq: 7 })) => {
  let constructs: Record<string, Partial<ConstructEntry>> = {}
  const listeners = new Set<(event: HubEvent) => void>()
  const attached: IoSubsystem[] = []
  const submitted: Input[] = []
  const log: string[] = []
  let onSubscribe: () => void = () => undefined
  const hub: Pick<Hub, 'attach'> = {
    attach: (subsystem) => {
      attached.push(subsystem)
      const port: Port = {
        subsystem,
        read: () => ({ constructs: { constructs } }),
        subscribe: (listener) => {
          listeners.add(listener)
          onSubscribe()
          return () => {
            listeners.delete(listener)
          }
        },
        submit: (input) => {
          submitted.push(input)
          return Promise.resolve(answer(input))
        },
        close: () => {
          log.push('closed')
        },
      }
      return port
    },
  }
  return {
    hub,
    attached,
    submitted,
    log,
    listeners,
    set: (entry: Partial<ConstructEntry>) => {
      constructs = { play: entry }
      for (const listener of [...listeners]) {
        listener({ type: 'applied', input: { seq: 8, source: 'x', type: 'constructs/report', payload: null } })
      }
    },
    /**
     * Resolves when the sender starts to wait.
     */
    waits: () =>
      new Promise<void>((resolve) => {
        onSubscribe = resolve
      }),
  }
}

const START: Input = { type: 'constructs/start', payload: { construct: 'play', running: false } }
const STOP: Input = { type: 'constructs/stop', payload: { construct: 'play' } }
const SEND: Input = { type: 'constructs/send', payload: { construct: 'play', input: { type: 'time/advance' } } }

const sentEntry = (seq: number, result: PassResult): Partial<ConstructEntry> => ({
  status: 'running',
  lastSend: { seq, result },
})

const accepted: CallResult = { isError: false, text: '', structured: { seq: 7 } }
const failure = (text: string): CallResult => ({ isError: true, text })

/**
 * Sends the input and returns when the sender waits.
 */
const sendAndWait = async (fake: ReturnType<typeof fakeHub>, input: Input) => {
  const subscribed = fake.waits()
  const done = inputSender(fake.hub).send(input)
  await within(subscribed, 1000, () => 'the wait of the sender')
  return { done }
}

/**
 * Applies an entry that must not end the wait. The end of a wait removes its listener at once.
 */
const setAndExpectWait = (fake: ReturnType<typeof fakeHub>, entry: Partial<ConstructEntry>) => {
  fake.set(entry)
  expect(fake.listeners.size).toBe(1)
}

describe('an item input', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('is sent to the hub, and prints its line with the sequence number', async () => {
    const fake = fakeHub()
    const lines: string[] = []
    const input = { type: 'x/y', payload: { a: 1 } }
    const { send, sent } = fakeSend([])
    await runCalls(
      [{ input }, call('query', { at: '$1.seq' })],
      send,
      (line) => lines.push(line),
      inputSender(fake.hub),
    )

    expect(fake.submitted).toEqual([input])
    expect(lines[0]).toBe('wishem: call 1 input: ok {"seq":7}')
    expect(sent[0]?.args).toEqual({ at: 7 })
  })

  it('resolves a reference in its payload', async () => {
    const fake = fakeHub()
    const { send } = fakeSend([ok({ id: 'c_1' })])
    await runCalls(
      [call('a'), { input: { type: 'x/y', payload: { component: '$1.id' } } }],
      send,
      () => undefined,
      inputSender(fake.hub),
    )

    expect(fake.submitted).toEqual([{ type: 'x/y', payload: { component: 'c_1' } }])
  })

  it('attaches one input port at the first item, and closes it before the end line', async () => {
    const fake = fakeHub()
    const { send } = fakeSend([])
    const input = { type: 'x/y' }
    await callThroughClient(
      { hub: fake.hub } as Workbench,
      [call('guide'), { input }, { input }],
      (line) => fake.log.push(line),
      () => Promise.resolve(send),
    )

    expect(fake.attached).toEqual([{ id: 'call-tools', kind: 'input' }])
    expect(fake.log.slice(-2)).toEqual(['closed', 'wishem: the calls are done'])
  })

  it('attaches no port with no item input', () => {
    const fake = fakeHub()
    inputSender(fake.hub).close()

    expect(fake.attached).toEqual([])
  })

  it('gives the problems of a refusal, or its reason, and waits for nothing', async () => {
    const problems = fakeHub(() => ({
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'No such construct.' }, { message: 'Bad payload.' }],
    }))
    const unknown = fakeHub(() => ({ ok: false, reason: 'unknown-type', problems: [] }))

    expect(await inputSender(problems.hub).send(STOP)).toEqual(failure('No such construct. Bad payload.'))
    expect(await inputSender(unknown.hub).send({ type: 'x/y' })).toEqual(failure('unknown-type'))
  })

  it('waits after constructs/start until the construct of this start runs', async () => {
    const fake = fakeHub()
    fake.set({ startSeq: 7, status: 'pending' })
    const { done } = await sendAndWait(fake, START)
    setAndExpectWait(fake, { startSeq: 7, status: 'pending' })
    fake.set({ startSeq: 7, status: 'running' })

    expect(await within(done, 1000, () => 'the start')).toEqual(accepted)
    expect(fake.listeners.size).toBe(0)
  })

  it('gives the message of a start that failed', async () => {
    const fake = fakeHub()
    fake.set({ startSeq: 7, status: 'pending' })
    const { done } = await sendAndWait(fake, START)
    setAndExpectWait(fake, { startSeq: 7, status: 'pending' })
    fake.set({ startSeq: 7, status: 'failed', message: 'the process ended' })

    expect(await within(done, 1000, () => 'the start')).toEqual(failure('the process ended'))
  })

  it('says at once that the construct already runs when the entry has a different startSeq', async () => {
    const fake = fakeHub()
    fake.set({ startSeq: 3, status: 'running' })
    const done = inputSender(fake.hub).send(START)

    expect(await within(done, 1000, () => 'the start')).toEqual(failure('The construct play already runs.'))
    expect(fake.listeners.size).toBe(0)
  })

  it('ends the wait of a start when a later entry has a different startSeq', async () => {
    const fake = fakeHub()
    fake.set({ startSeq: 7, status: 'pending' })
    const { done } = await sendAndWait(fake, START)
    setAndExpectWait(fake, { startSeq: 7, status: 'pending' })
    fake.set({ startSeq: 9, status: 'pending' })

    expect(await within(done, 1000, () => 'the start')).toEqual(failure('The construct play already runs.'))
  })

  it.each(['stopped', 'failed'] as const)('waits after constructs/stop until the construct is %s', async (status) => {
    const fake = fakeHub()
    fake.set({ want: 'stopped', status: 'running' })
    const { done } = await sendAndWait(fake, STOP)
    setAndExpectWait(fake, { want: 'stopped', status: 'running' })
    fake.set({ want: 'stopped', status })

    expect(await within(done, 1000, () => 'the stop')).toEqual(accepted)
    expect(fake.listeners.size).toBe(0)
  })

  it('ends the wait of a stop at once for an entry that failed', async () => {
    const fake = fakeHub()
    fake.set({ want: 'stopped', status: 'failed', message: 'gone' })
    const done = inputSender(fake.hub).send(STOP)

    expect(await within(done, 1000, () => 'the stop')).toEqual(accepted)
  })

  it('waits after constructs/send until the lastSend of this input', async () => {
    const fake = fakeHub()
    fake.set(sentEntry(5, { ok: true, seq: 1 }))
    const { done } = await sendAndWait(fake, SEND)
    setAndExpectWait(fake, { status: 'running' })
    setAndExpectWait(fake, sentEntry(5, { ok: true, seq: 1 }))
    fake.set(sentEntry(7, { ok: true, seq: 2 }))

    expect(await within(done, 1000, () => 'the send')).toEqual(accepted)
    expect(fake.listeners.size).toBe(0)
  })

  it.each([
    [{ ok: false, reason: 'invalid', problems: [{ message: 'No handler.' }] }, 'No handler.'],
    [{ ok: false, reason: 'error', message: 'The link closed.' }, 'The link closed.'],
  ] as const)('gives the text of a send that the construct did not accept: %o', async (result, text) => {
    const fake = fakeHub()
    fake.set({ status: 'running' })
    const { done } = await sendAndWait(fake, SEND)
    // The refusal of a different input.
    setAndExpectWait(fake, sentEntry(5, result as PassResult))
    fake.set(sentEntry(7, result as PassResult))

    expect(await within(done, 1000, () => 'the send')).toEqual(failure(text))
  })

  it.each([
    [START, { startSeq: 7, status: 'pending' }, 'The construct play did not start in 40 s.'],
    [STOP, { status: 'running' }, 'The construct play did not stop in 40 s.'],
    [SEND, { status: 'running' }, 'The construct play did not report the input in 40 s.'],
  ] as const)('ends the wait of %o after 40 seconds', async (input, entry, text) => {
    vi.useFakeTimers()
    const fake = fakeHub()
    fake.set(entry)
    const state: { result?: CallResult } = {}
    void inputSender(fake.hub)
      .send(input)
      .then((result) => (state.result = result))
    await vi.advanceTimersByTimeAsync(39_999)
    setAndExpectWait(fake, entry)
    expect(state.result).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)

    expect(state.result).toEqual(failure(text))
    expect(fake.listeners.size).toBe(0)
  })
})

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

describe('a question of a tool', () => {
  const WISH = 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
  const OTHER = 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b74'
  const RUN = { kind: 'run', stage: 'Generate', file: 'assets/ship.png', price: 0.02 } as const
  const PACKAGE = {
    name: 'noise',
    range: '^4.0.0',
    side: 'product',
    version: '4.0.3',
    size: 10,
    dependencies: 0,
    installScript: false,
  } as const

  /**
   * A hub with the running wish `wish`, and the answers that it took.
   */
  const running = async (wish: string) => {
    const hub = createHub({ subsystems: [createWishList()] })
    const page = hub.attach({ id: 'page', kind: 'input' })
    const asker = hub.attach({ id: wish, kind: 'input' })
    hub.start()
    expect((await page.submit(agentInputs.wish({ wish, text: 'generate' }))).ok).toBe(true)
    const status = () => (page.read().agent as AgentPart).wishes[0].requests?.map((request) => request.status)
    const approvals = () =>
      hub
        .record()
        .filter(({ type }) => type === 'agent/approve')
        .map(({ source, payload }) => ({ source, payload }))
    return { hub, asker, status, approvals }
  }

  /**
   * A call that asks, and ends when its request leaves `waiting`.
   */
  const asking =
    (asker: Port, payload: typeof RUN | typeof PACKAGE): Send =>
    async () => {
      const answered = new Promise<void>((resolve) => {
        const unsubscribe = asker.subscribe((event) => {
          if (event.type === 'applied' && event.input.type === 'agent/approve') {
            unsubscribe()
            resolve()
          }
        })
      })
      expect((await asker.submit(agentInputs.ask({ wish: WISH, ...payload }))).ok).toBe(true)
      await within(answered, 1000, () => 'the answer')
      return { isError: false, text: '' }
    }

  it.each([
    ['allow', 'allowed', RUN],
    ['deny', 'denied', RUN],
    ['allow', 'allowed', PACKAGE],
  ] as const)('gets the answer %s from the input port call-tools', async (answer, status, payload) => {
    const s = await running(WISH)
    const inputs = inputSender(s.hub)
    await answeringSend(asking(s.asker, payload), inputs, WISH, answer)('runStage', {})
    expect(s.status()).toEqual([status])
    expect(s.approvals()).toEqual([{ source: 'call-tools', payload: { wish: WISH, seq: expect.any(Number), answer } }])
    inputs.close()
  })

  it('gets the answer at the next call when it waits before the call', async () => {
    const s = await running(WISH)
    const inputs = inputSender(s.hub)
    expect((await s.asker.submit(agentInputs.ask({ wish: WISH, ...RUN }))).ok).toBe(true)
    const answered = new Promise<void>((resolve) => {
      s.asker.subscribe(() => {
        resolve()
      })
    })
    await answeringSend(
      async () => {
        await within(answered, 1000, () => 'the answer')
        return { isError: false, text: '' }
      },
      inputs,
      WISH,
      'allow',
    )('runStage', {})
    expect(s.status()).toEqual(['allowed'])
    inputs.close()
  })

  it('leaves the request of a different wish', async () => {
    const s = await running(OTHER)
    const inputs = inputSender(s.hub)
    expect((await s.asker.submit(agentInputs.ask({ wish: OTHER, ...RUN }))).ok).toBe(true)
    await answeringSend(fakeSend([]).send, inputs, WISH, 'allow')('guide', {})
    expect(s.approvals()).toEqual([])
    inputs.close()
  })

  it('is denied with no option --answer, and takes allow and deny', () => {
    expect(parseAnswer(undefined)).toBe('deny')
    expect(parseAnswer('allow')).toBe('allow')
    expect(parseAnswer('deny')).toBe('deny')
    expect(() => parseAnswer('yes')).toThrow(new CallsFileError('--answer is "allow" or "deny"'))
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

  it('accepts an item input', () => {
    const items: CallItem[] = parseCalls('[{"input":{"type":"constructs/stop","payload":{"construct":"play"}}}]', 'f')

    expect(items).toEqual([{ input: STOP }])
  })

  it('refuses an item with neither "tool" nor "input"', () => {
    expect(() => parseCalls('[{"arguments":{}}]', '/x/c.json')).toThrow(/item 1 has no "tool" and no "input"/)
  })

  it('refuses an input with no string "type"', () => {
    expect(() => parseCalls('[{"input":{"payload":{}}}]', '/x/c.json')).toThrow(
      /item 1 has no object "input" with a string "type"/,
    )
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
    'sends the 11 calls of the topic generators, and the generator holds the URL of --service',
    { timeout: 70000 },
    async () => {
      folder = mkdtempSync(join(tmpdir(), 'call-tools-'))
      cpSync(join(import.meta.dirname, '..', 'tests', 'fixtures', 'generators'), folder, { recursive: true })
      mkdirSync(join(folder, 'wbs'))
      mkdirSync(join(folder, 'wbv'))
      const secrets = join(folder, 'secrets.json')
      writeFileSync(secrets, JSON.stringify({ version: 1, secrets: { pixellab: 'fake-key-5f2c' } }), { mode: 0o600 })
      // No `generate` is sent, so nothing listens at this address.
      const service = 'http://127.0.0.1:9/v2/create-image-pixen'
      const folders = [
        ['--model', 'wb'],
        ['--scripts', 'wbs'],
        ['--views', 'wbv'],
        ['--product', 'product'],
      ].flatMap(([option = '', name = '']) => [option, join(folder, name)])
      const args = ['--topic', 'generators', '--service', service, ...folders, '--port', '0', '--hub-port', '0']
      const child = spawn('node', [script, ...args], {
        env: { ...process.env, WISHEM_SECRETS_FILE: secrets },
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      })
      children.push(child)
      let out = ''
      let errors = ''
      child.stderr.on('data', (chunk: Buffer) => (errors += chunk.toString()))
      const done = new Promise<void>((resolve, reject) => {
        child.stdout.on('data', (chunk: Buffer) => {
          out += chunk.toString()
          if (out.includes('wishem: the calls are done\n')) {
            resolve()
          }
        })
        child.once('close', () => {
          reject(new Error(`the process ended:\n${out}${errors}`))
        })
      })
      await within(done, 45000, () => `the end of the calls:\n${out}${errors}`)

      expect(out.split('\n').filter((line) => /^wishem: call \d+ \w+: ok /.test(line))).toHaveLength(11)

      const address = /^wishem: link at (\S+)$/m.exec(out)?.[1] ?? ''
      const connected = async () =>
        openLink(await webSocketChannel(new WebSocket(address)), [{ id: 'test-watch', kind: 'output' }])
      const link = await within(connected(), 10000, () => `the link:\n${out}`)
      const store = link.ports['test-watch'].read().store as Model
      link.close()
      const components = store.entities.flatMap((entity) => entity.components)
      const labelOf = (type: string) => store.definitions.find((definition) => definition.id === type)?.label
      expect(components.map((component) => labelOf(component.type)).sort()).toEqual(['Generator', 'Latest'])
      const generator = components.find((component) => labelOf(component.type) === 'Generator')
      const field = store.definitions
        .find((definition) => definition.id === generator?.type)
        ?.fields.find((item) => item.label === 'service')
      expect(generator?.fields[field?.id ?? '']).toBe(service)
    },
  )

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
    { what: 'a section that the topic does not have', sections: '' },
    { what: 'a section with no block of the language', sections: '## The script\n\n```tsx\na\n```\n' },
  ])(
    'refuses a placeholder of $what with one line and exit code 1, and starts no workbench',
    { timeout: 30000 },
    async ({ sections }) => {
      folder = mkdtempSync(join(tmpdir(), 'call-tools-'))
      const calls = [{ tool: 'writeScript', arguments: { code: '<the ts block of the section: The script>' } }]
      const topic = `## The calls\n\n\`\`\`json\n${JSON.stringify(calls)}\n\`\`\`\n\n${sections}`
      // The child reads this text in place of the guide topic generators.
      const preload = join(folder, 'topic.mjs')
      writeFileSync(
        preload,
        `import fs from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'
const read = fs.readFile
fs.readFile = (path, ...rest) =>
  String(path).endsWith('generators.md') ? Promise.resolve(${JSON.stringify(topic)}) : read(path, ...rest)
syncBuiltinESMExports()
`,
      )
      const folders = ['model', 'scripts', 'views', 'product'].flatMap((name) => [`--${name}`, join(folder, name)])
      const args = ['--topic', 'generators', '--service', 'http://127.0.0.1:9/', ...folders]
      const child = spawn('node', ['--import', preload, script, ...args, '--port', '0', '--hub-port', '0'], {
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
      expect(out).toBe('wishem: the topic generators has no ts block in the section "The script"\n')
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
