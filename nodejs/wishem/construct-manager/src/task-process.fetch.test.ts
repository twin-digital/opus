import { rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Model } from '@thrashplay/wishem-core'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { createScriptLibrary } from '@thrashplay/wishem-update'
import type { TasksPart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import { startProductConstruct } from './product-construct.js'
import type { ProductConstruct } from './product-construct.js'
import { processesOf, untilNone } from './script-host/host-test-support.js'
import { COMPONENT, ENTITY, copyTaskScripts, requestOf, within } from './task-process-support.js'
import { startTaskProcess } from './task-process.js'
import type { TaskProcess } from './task-process.js'

const START_MS = 20_000
const RUN_MS = 10_000
const EVENT_MS = 5000
const CLOSE_MS = 10_000
const NONE_MS = 10_000
const TEST_MS = 90_000

const FETCHER = 'ct_66666666-6666-4666-8666-666666666666'
const URL_FIELD = 'fld_66666666-6666-4666-8666-666666666666'
const TEXT_FIELD = 'fld_77777777-7777-4777-8777-777777777777'

const modelOf = (url: string): Model => ({
  assets: [],
  definitions: [
    {
      id: FETCHER,
      label: 'Fetcher',
      fields: [
        { id: URL_FIELD, label: 'url', type: 'string' },
        { id: TEXT_FIELD, label: 'text', type: 'string' },
      ],
    },
  ],
  entities: [
    {
      id: ENTITY,
      enabled: true,
      components: [{ id: COMPONENT, type: FETCHER, enabled: true, fields: { [URL_FIELD]: url } }],
    },
  ],
})

interface Arrival {
  readonly method: string | undefined
  readonly body: string
  readonly response: ServerResponse
}

/**
 * A server on port 0 that holds each response. It gives one event for each request and for each client that closes a
 * request with no answer.
 */
const startHoldServer = async () => {
  const arrivals = new Map<string, PromiseWithResolvers<Arrival>>()
  const closes = new Map<string, PromiseWithResolvers<undefined>>()
  const of = <T>(map: Map<string, PromiseWithResolvers<T>>, path: string): PromiseWithResolvers<T> => {
    const found = map.get(path) ?? Promise.withResolvers<T>()
    map.set(path, found)
    return found
  }
  let received = 0
  const server = createServer((request, response) => {
    received += 1
    const path = request.url ?? ''
    let body = ''
    response.on('close', () => {
      if (!response.writableFinished) {
        of(closes, path).resolve(undefined)
      }
    })
    request.setEncoding('utf8')
    request.on('data', (chunk: string) => {
      body += chunk
    })
    request.on('end', () => {
      of(arrivals, path).resolve({ method: request.method, body, response })
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
    received: () => received,
    arrived: (path: string) => within(of(arrivals, path).promise, EVENT_MS),
    closed: (path: string) => within(of(closes, path).promise, EVENT_MS),
    close: async () => {
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

describe('the fetch of a task in a task process', () => {
  let folder = ''
  let server: Awaited<ReturnType<typeof startHoldServer>> | undefined
  let tasks: TaskProcess | undefined
  let construct: ProductConstruct | undefined

  /**
   * Starts the server and the task process, and runs one task so that the process is up.
   */
  const open = async () => {
    server = await startHoldServer()
    folder = copyTaskScripts()
    // A long `stopMs`: only the abort of a request closes it in the time of a test.
    tasks = startTaskProcess({
      folder,
      stopMs: TEST_MS,
      bytes: () => Promise.reject(new Error('no bytes in this test')),
      onLine: () => undefined,
    })
    const first = await within(
      tasks.execute(await requestOf(folder, 'pid'), new AbortController().signal, () => undefined),
      START_MS,
    )
    expect(first).toHaveProperty('result')
    return { server, tasks }
  }

  const execute = async (taskProcess: TaskProcess, type: string, url: string) =>
    taskProcess.execute(
      await requestOf(folder, type, { url }, 2, 'Fetcher'),
      new AbortController().signal,
      () => undefined,
    )

  afterEach(async () => {
    const failures: unknown[] = []
    // A failed close does not skip the next one.
    for (const open of [construct, tasks, server]) {
      await within(open?.close() ?? Promise.resolve(), CLOSE_MS).catch((error: unknown) => failures.push(error))
    }
    construct = undefined
    tasks = undefined
    server = undefined
    // An empty pattern matches each process, so a test with no folder checks and kills none.
    if (folder !== '') {
      const left = await untilNone(folder, NONE_MS)
      for (const pid of processesOf(folder)) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // The process is gone.
        }
      }
      rmSync(folder, { recursive: true, force: true })
      folder = ''
      expect(left).toEqual([])
    }
    expect(failures).toEqual([])
  }, TEST_MS)

  it(
    'gives the task the answer of the service',
    async () => {
      const { server, tasks } = await open()
      const outcome = execute(tasks, 'get', server.url)
      const arrival = await server.arrived('/get')
      expect({ method: arrival.method, body: arrival.body }).toEqual({ method: 'POST', body: 'ping' })
      arrival.response.end('pong')
      expect(await within(outcome, RUN_MS)).toEqual({ result: { text: 'true pong' } })
      expect(server.received()).toBe(1)
    },
    TEST_MS,
  )

  it(
    'closes the request of a stopped task, and its entry is failed',
    async () => {
      const { server, tasks } = await open()
      const set = await loadScriptSet(folder)
      construct = await within(
        startProductConstruct({
          id: 'play',
          model: modelOf(server.url),
          library: createScriptLibrary(set),
          execute: tasks.execute,
          running: false,
          clock: false,
        }),
        RUN_MS,
      )
      const client = construct.hub.attach({ id: 'client', kind: 'input' })
      const sent = await within(
        client.submit({ type: 'update/send', payload: { component: COMPONENT, name: 'get' } }),
        RUN_MS,
      )
      expect(sent).toMatchObject({ ok: true })
      await server.arrived('/get')
      const stopped = await within(client.submit({ type: 'tasks/stop', payload: { component: COMPONENT } }), RUN_MS)
      expect(stopped).toMatchObject({ ok: true })
      await server.closed('/get')
      expect((construct.hub.read().tasks as TasksPart)[COMPONENT]).toMatchObject({
        status: 'failed',
        error: 'The task was stopped.',
      })
    },
    TEST_MS,
  )

  it(
    'closes the request of a call whose signal aborts, and the signal of the task stays',
    async () => {
      const { server, tasks } = await open()
      const outcome = execute(tasks, 'abort-call', server.url)
      await server.arrived('/held')
      const go = await server.arrived('/go')
      go.response.end()
      await server.closed('/held')
      expect(await within(outcome, RUN_MS)).toEqual({ result: { text: 'AbortError, task aborted: false' } })
    },
    TEST_MS,
  )
})
