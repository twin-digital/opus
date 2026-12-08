// @vitest-environment node
/**
 * Steps 1 to 4 of the test guide of the script network: the check refuses a global `fetch`, and a task sends a request
 * with the `fetch` of its context, through the tool server of the workbench, with real processes and the in-process fake
 * image service.
 *
 * Expected times (Node.js 24, local): start 8 s, each call under 1 s, reload 2 s, failed task 2 s.
 * Limits: start 30 s (2 starts), call 10 s (7 calls and 2 connects), reload 20 s, failed task 10 s, log entry 5 s,
 * close 20 s (2 workbenches and the service), no process 10 s. The sum of the waits of the test is 255 s, and its
 * timeout is 300 s.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { FAKE_IMAGE_PATH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { parseCalls, runCalls, type CallResult, type ToolCall } from '../scripts/call-tools.js'
import { startGuide, untilNoProcess, type Guide, type GuideFolders } from './test/code-guide.js'
import { within } from './test/start-bytes-guide.js'

const START_MS = 30_000
const CALL_MS = 10_000
const RELOAD_MS = 20_000
const FAILED_TASK_MS = 10_000
const LOG_MS = 5_000
const CLOSE_MS = 20_000
const NO_PROCESS_MS = 10_000
const TEST_MS = 300_000
const HOOK_MS = 75_000

const KEY = 'fake-key-5f2c'
const PACKAGE_ROOT = join(import.meta.dirname, '..')
const FIXTURES = join(PACKAGE_ROOT, 'tests', 'fixtures', 'script-network')
const SAMPLE_MODEL = join(PACKAGE_ROOT, '..', 'sample-product', 'model')
const REFUSED =
  'fetch is not a global of a script. A task uses the network with the fetch of its context: task(async (props, { fetch }) => ...).'
const RELOADED_FETCHER = /the scripts are loaded again \(version \d+\).*\bFetcher\b/
const FAILED_TASK = /^wishem: the task start of \S+ failed: The service answered 401\.$/

/**
 * The calls of a fixture file, with each placeholder `<NAME>` of `values` put in.
 */
const callsOf = (name: string, values: Record<string, string>): ToolCall[] => {
  const file = join(FIXTURES, name)
  const text = Object.entries(values).reduce(
    (result, [placeholder, value]) => result.replaceAll(`<${placeholder}>`, value),
    readFileSync(file, 'utf8'),
  )
  return parseCalls(text, file)
}

const filesUnder = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(folder, entry.name)) : [join(folder, entry.name)],
  )

describe('the test guide of the script network', () => {
  let root = ''
  let folders: GuideFolders | undefined
  let service: FakeImageService | undefined
  let running: { guide: Guide; client?: Client } | undefined

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'wishem-script-network-'))
    const make = (name: string) => {
      const path = join(root, name)
      mkdirSync(path)
      return path
    }
    const wb = join(root, 'wb')
    cpSync(join(FIXTURES, 'wb'), wb, { recursive: true })
    const model = join(root, 'product')
    cpSync(SAMPLE_MODEL, model, { recursive: true })
    folders = {
      root,
      wb,
      wbs: make('wbs'),
      wbv: join(PACKAGE_ROOT, 'src', 'views'),
      model,
      scripts: make('product-scripts'),
      views: make('product-views'),
      sources: [],
    }
  })

  /**
   * Closes the client and the workbench that run.
   */
  const stop = async () => {
    const current = running
    running = undefined
    if (current !== undefined) {
      await within(
        Promise.resolve(current.client?.close())
          .catch(() => undefined)
          .then(() => current.guide.close()),
        'the close of the workbench',
        CLOSE_MS,
      )
    }
  }

  const closeService = async () => {
    const current = service
    service = undefined
    await within(current?.close() ?? Promise.resolve(), 'the close of the service', CLOSE_MS)
  }

  afterEach(async () => {
    try {
      await stop()
      await closeService()
      expect(await untilNoProcess(root, NO_PROCESS_MS)).toEqual([])
    } finally {
      folders = undefined
      rmSync(root, { recursive: true, force: true })
    }
  }, HOOK_MS)

  /**
   * Starts the workbench and connects a client to a new wish session of its tool server.
   */
  const start = async () => {
    const guide = await within(
      startGuide(folders as GuideFolders, { secretsFile: join(root, 'secrets.json') }),
      'the start of the workbench',
      START_MS,
    )
    running = { guide }
    const session = guide.workbench.tools.openSession(newWishId())
    const client = new Client({ name: 'script-network-guide', version: '1.0.0' })
    running.client = client
    await within(
      client.connect(
        new StreamableHTTPClientTransport(new URL(session.url), {
          requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
        }),
      ),
      'the connect of the client',
      CALL_MS,
    )
    const send = async (tool: string, args: Record<string, unknown>): Promise<CallResult> => {
      const result = await within(client.callTool({ name: tool, arguments: args }), `the call of ${tool}`, CALL_MS)
      const content = result.content as { type: string; text?: string }[]
      return {
        isError: result.isError === true,
        text: content.map((part) => part.text ?? '').join('\n'),
        structured: result.structuredContent,
      }
    }
    return { guide, send }
  }

  /**
   * Sends the calls and keeps each result and its line.
   */
  const run = async (calls: ToolCall[], send: (tool: string, args: Record<string, unknown>) => Promise<CallResult>) => {
    const results: CallResult[] = []
    const lines: string[] = []
    await runCalls(
      calls,
      async (tool, args) => {
        const result = await send(tool, args)
        results.push(result)
        return result
      },
      (line) => lines.push(line),
    )
    expect(
      results.map((result) => result.isError),
      lines.join('\n'),
    ).toEqual(calls.map(() => false))
    return results
  }

  it(
    'steps 1 to 4: the refused checks, the write, the failed task, and no key in a file',
    { timeout: TEST_MS },
    async () => {
      const { wb, wbs } = folders as GuideFolders

      // Step 1: the fake image service. The URL of its path goes into `write-1.json`.
      const fake = await startFakeImageService({ key: KEY, port: 0 })
      service = fake

      // Step 2: the checks and the write of `write-1.json`. No request goes out.
      const first = await start()
      const calls = callsOf('write-1.json', { SERVICE: `${fake.url}${FAKE_IMAGE_PATH}` })
      expect(calls.map((call) => call.tool)).toEqual([
        'addComponentType',
        'checkScript',
        'checkScript',
        'checkScript',
        'checkScript',
        'writeScript',
      ])
      const results = await run(calls, first.send)
      const refused = (code: string) => ({ passes: false, problems: [{ message: REFUSED, code }] })
      expect(results[1]?.structured).toMatchObject(refused('TS2304'))
      expect(results[2]?.structured).toMatchObject(refused('TS2304'))
      expect(results[3]?.structured).toMatchObject(refused('TS7017'))
      expect(results[4]?.structured).toMatchObject({ passes: true, problems: [] })
      expect(results[5]?.structured).toMatchObject({
        ok: true,
        files: ['scripts/Fetcher.ts', 'scripts/Fetcher.script.json'],
      })
      await first.guide.until(
        () => first.guide.lines.some((line) => RELOADED_FETCHER.test(line)),
        'the reload line of Fetcher',
        RELOAD_MS,
      )
      await stop()
      expect(fake.requests()).toEqual([])

      // Step 3: an entity of `Fetcher` starts the task. The service answers 401, and the task fails.
      const second = await start()
      const fetcher = (results[0]?.structured as { componentType: string }).componentType
      const request = fake.nextRequest()
      await run(callsOf('write-2.json', { FETCHER: fetcher }), second.send)
      await within(request, 'the log entry', LOG_MS)
      await second.guide.until(
        () => second.guide.lines.some((line) => FAILED_TASK.test(line)),
        'the line of the failed task',
        FAILED_TASK_MS,
      )
      expect(fake.requests()).toHaveLength(1)
      expect(fake.requests()[0]).toMatchObject({ auth: 'missing', status: 401 })

      // Step 4: the workbench and the service stop, and no file of the workbench holds the key.
      await stop()
      await closeService()
      expect(await untilNoProcess(root, NO_PROCESS_MS)).toEqual([])
      for (const file of [...filesUnder(wbs), ...filesUnder(wb)]) {
        expect(readFileSync(file, 'utf8'), file).not.toContain('fake-key')
      }
    },
  )
})
