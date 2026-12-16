// @vitest-environment node
// Steps 1 to 6 of the test guide of the task tools: the guide, the check, and the write of a task script and of
// a script with a declared secret, through the tool server of the workbench, with real processes and the in-process fake
// image service. The owner step, with the real model, is manual.
// Expected times (Node.js 24, local): start 8 s, each call under 1 s, reload 2 s, sync under 1 s, failed task 2 s.
// Limits: start 30 s, call 10 s (also each connect), reload 20 s (2 waits), code sync 15 s (4 waits), hand edit sync 15 s, failed task 10 s,
// route 5 s (2 waits), close 20 s, no process 10 s. The sum of the waits of the test is 295 s, and its timeout is 360 s.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { FAKE_IMAGE_PATH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { parseCalls, runCalls, type CallResult, type ToolCall } from '../scripts/call-tools.js'
import { save, startGuide, untilNoProcess, type Guide, type GuideFolders } from './test/code-guide.js'

const START_MS = 30_000
const CALL_MS = 10_000
const RELOAD_MS = 20_000
const CODE_SYNC_MS = 15_000
const HAND_SYNC_MS = 15_000
const FAILED_TASK_MS = 10_000
const LOG_MS = 5_000
const ROUTE_MS = 5_000
const CLOSE_MS = 20_000
const NO_PROCESS_MS = 10_000
const TEST_MS = 360_000
const HOOK_MS = 75_000

const KEY = 'fake-key-5f2c'
const FIXTURES = join(import.meta.dirname, '..', 'tests', 'fixtures', 'task-tools')
const PACKAGE_ROOT = join(import.meta.dirname, '..')
const SAMPLE_MODEL = join(PACKAGE_ROOT, '..', 'sample-product', 'model')
const TASK_ONLY = 'Import only types and the values "task" and "stage" of "@thrashplay/wishem-scripts".'
const WORKBENCH_RELOAD = /the scripts are loaded again \(version \d+\)/

const within = <T>(promise: Promise<T>, ms: number, what: string) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

/**
 * The calls of a fixture file, with each placeholder `<NAME>` of `values` put in.
 */
const callsOf = (name: string, values: Record<string, string> = {}): ToolCall[] => {
  const file = join(FIXTURES, name)
  const text = Object.entries(values).reduce(
    (result, [placeholder, value]) => result.replaceAll(`<${placeholder}>`, value),
    readFileSync(file, 'utf8'),
  )
  return parseCalls(text, file) as ToolCall[]
}

const filesUnder = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(folder, entry.name)) : [join(folder, entry.name)],
  )

/**
 * One GET of a route of the page.
 */
const get = (page: string, path: string) =>
  new Promise<{ status: number; text: string }>((resolve, reject) => {
    const request = httpRequest(
      new URL(path, page),
      { method: 'GET', timeout: ROUTE_MS, headers: { Origin: page.replace(/\/$/, '') } },
      (response) => {
        let text = ''
        response.on('data', (chunk: Buffer) => (text += chunk.toString('utf8')))
        response.on('end', () => {
          resolve({ status: response.statusCode ?? 0, text })
        })
      },
    )
    request.on('timeout', () => request.destroy(new Error('The request timed out.')))
    request.on('error', reject)
    request.end()
  })

describe('the test guide of the task tools', () => {
  let root = ''
  let folders: GuideFolders | undefined
  let service: FakeImageService | undefined
  const guides: Guide[] = []
  const clients: Client[] = []

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'wishem-task-tools-'))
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

  afterEach(async () => {
    try {
      for (const client of clients.splice(0)) {
        await within(
          client.close().catch(() => undefined),
          CLOSE_MS,
          'the close of a client',
        )
      }
      for (const guide of guides.splice(0).reverse()) {
        await within(guide.close(), CLOSE_MS, 'the close of the workbench')
      }
      await within(service?.close() ?? Promise.resolve(), CLOSE_MS, 'the close of the service')
      expect(await untilNoProcess(root, NO_PROCESS_MS)).toEqual([])
    } finally {
      service = undefined
      folders = undefined
      rmSync(root, { recursive: true, force: true })
    }
  }, HOOK_MS)

  const start = async (secretsFile: string) => {
    const guide = await within(
      startGuide(folders as GuideFolders, { secretsFile }),
      START_MS,
      'the start of the workbench',
    )
    guides.push(guide)
    return guide
  }

  const openSession = async (guide: Guide) => {
    const wish = newWishId()
    const session = guide.workbench.tools.openSession(wish)
    const client = new Client({ name: 'task-tools-guide', version: '1.0.0' })
    await within(
      client.connect(
        new StreamableHTTPClientTransport(new URL(session.url), {
          requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
        }),
      ),
      CALL_MS,
      'the connect of the client',
    )
    clients.push(client)
    const call = async (tool: string, args: Record<string, unknown>): Promise<CallResult> => {
      const result = await within(client.callTool({ name: tool, arguments: args }), CALL_MS, `the call of ${tool}`)
      const content = result.content as { type: string; text?: string }[]
      return {
        isError: result.isError === true,
        text: content.map((part) => part.text ?? '').join('\n'),
        structured: result.structuredContent,
      }
    }
    return { wish, call }
  }

  it(
    'steps 1 to 6: the topic, the checks, the writes, the failed task, a hand edit, and no key in a file',
    {
      timeout: TEST_MS,
    },
    async () => {
      const wbs = (folders as GuideFolders).wbs
      const wb = (folders as GuideFolders).wb
      const secretsFile = join(root, 'secrets.json')

      // Step 1: the fake image service. The URL of its path goes into `write-1.json`.
      service = await startFakeImageService({ key: KEY, port: 0 })
      const url = `${service.url}${FAKE_IMAGE_PATH}`

      // Step 2: the workbench and the calls of `write-1.json`.
      const guide = await start(secretsFile)
      const { wish, call } = await openSession(guide)
      const results: CallResult[] = []
      const resultLines: string[] = []
      await runCalls(
        callsOf('write-1.json', { SERVICE: url }),
        async (tool, args) => {
          const result = await call(tool, args)
          results.push(result)
          return result
        },
        (line) => resultLines.push(line),
      )
      expect(
        results.map((result) => result.isError),
        resultLines.join('\n'),
      ).toEqual(Array(8).fill(false) as boolean[])
      expect(resultLines[0]).toMatch(/^wishem: call 1 guide: ok /)
      expect(resultLines[1]).toMatch(/^wishem: call 2 addComponentType: ok /)
      expect(resultLines[2]).toMatch(/^wishem: call 3 addComponentType: ok /)
      const fetcher = (results[1]?.structured as { componentType: string }).componentType
      const keyed = (results[2]?.structured as { componentType: string }).componentType
      expect((results[0]?.structured as { text: string }).text).toContain('# Tasks')
      expect(results[3]?.structured).toMatchObject({ passes: true, problems: [] })
      expect(results[4]?.structured).toMatchObject({
        ok: true,
        files: ['scripts/Fetcher.ts', 'scripts/Fetcher.script.json'],
      })
      expect(results[5]?.structured).toMatchObject({
        passes: false,
        problems: [{ file: 'Fetcher.ts', line: 1, column: 22, message: TASK_ONLY }],
      })
      expect(results[6]?.structured).toMatchObject({ passes: true, problems: [] })
      expect((results[6]?.structured as { types: string }).types).toContain("export type Secrets = 'fake-image'")
      expect(results[7]?.structured).toMatchObject({
        ok: true,
        files: ['scripts/Keyed.ts', 'scripts/Keyed.script.json'],
      })

      // The reload line of `Fetcher`, and the code sync of its sidecar.
      const reloaded = (name: string) =>
        guide.lines.some((line) => WORKBENCH_RELOAD.test(line) && new RegExp(`\\b${name}\\b`).test(line))
      await guide.until(() => reloaded('Fetcher'), 'the reload line of Fetcher', RELOAD_MS)
      // A task that starts before the reload of the second script fails with `changed before the task ran`.
      await guide.until(() => reloaded('Keyed'), 'the reload line of Keyed', RELOAD_MS)
      await guide.until(
        () => guide.syncs.some((sync) => sync.written.some((path) => path.endsWith('Fetcher.script.json'))),
        'the code sync of Fetcher.script.json',
        CODE_SYNC_MS,
      )
      expect(existsSync(join(wbs, 'Fetcher.script.json'))).toBe(true)

      // Step 3: an entity of `Fetcher` starts the task. The service answers 401, and the task fails.
      const added = await call('addEntity', callsOf('write-2.json', { FETCHER: fetcher })[0]?.arguments ?? {})
      expect(added.isError).toBe(false)
      await guide.until(
        () =>
          guide.lines.some((line) => /^wishem: the task start of \S+ failed: The service answered 401\.$/.test(line)),
        'the line of the failed task',
        FAILED_TASK_MS,
      )
      expect(service.requests()).toHaveLength(1)
      expect(service.requests()[0]).toMatchObject({ auth: 'missing', status: 401 })

      // Step 4: the sidecar of `Keyed` holds the secret after `props`, and the store holds no key.
      await guide.until(
        () => guide.syncs.some((sync) => sync.written.some((path) => path.endsWith('Keyed.script.json'))),
        'the code sync of Keyed.script.json',
        CODE_SYNC_MS,
      )
      const keyedFile = join(wbs, 'Keyed.script.json')
      const sidecar = JSON.parse(readFileSync(keyedFile, 'utf8')) as Record<string, unknown>
      expect(Object.keys(sidecar).slice(0, 3)).toEqual(['componentType', 'props', 'secrets'])
      expect(sidecar.secrets).toEqual(['fake-image'])
      const names = await get(guide.workbench.pageUrl, '/@wishem/secrets')
      expect(names.status).toBe(200)
      expect((JSON.parse(names.text) as { names: string[] }).names).toEqual([])

      // Step 5: a hand edit adds a name. A write with no `secrets` keeps it, and `[]` removes the key.
      const edited = { ...sidecar, secrets: ['fake-image', 'retro-diffusion'] }
      const connected = await within(guide.connect(guide.pageLink, 'guide'), CALL_MS, 'the connect of the guide client')
      save(keyedFile, `${JSON.stringify(edited, null, 2)}\n`)
      await guide.until(
        () =>
          connected.applied.some(
            (input) =>
              input.type.endsWith('/set-files') &&
              input.source !== wish &&
              JSON.stringify(input.payload).includes('retro-diffusion'),
          ),
        'the sync of the hand edit',
        HAND_SYNC_MS,
      )
      const [keep, remove] = callsOf('rewrite.json', { KEYED: keyed })
      const syncedAfter = async (from: number, what: string) => {
        await guide.until(
          () => guide.syncs.slice(from).some((sync) => sync.written.some((path) => path.endsWith('Keyed.script.json'))),
          what,
          CODE_SYNC_MS,
        )
        return JSON.parse(readFileSync(keyedFile, 'utf8')) as Record<string, unknown>
      }
      const keepFrom = guide.syncs.length
      const kept = await call('writeScript', keep.arguments)
      expect(kept.isError).toBe(false)
      expect((await syncedAfter(keepFrom, 'the code sync of the write that keeps')).secrets).toEqual([
        'fake-image',
        'retro-diffusion',
      ])
      const removeFrom = guide.syncs.length
      const removed = await call('writeScript', remove.arguments)
      expect(removed.isError).toBe(false)
      const rewritten = await syncedAfter(removeFrom, 'the code sync of the write that removes')
      expect(Object.hasOwn(rewritten, 'secrets')).toBe(false)
      const afterNames = await get(guide.workbench.pageUrl, '/@wishem/secrets')
      expect((JSON.parse(afterNames.text) as { names: string[] }).names).toEqual([])

      // Step 6: no file of the workbench holds the key. The service, the clients, and the workbench close in the hook.
      for (const file of [...filesUnder(wbs), ...filesUnder(wb)]) {
        expect(readFileSync(file, 'utf8'), file).not.toContain('fake-key')
      }
      expect(existsSync(secretsFile)).toBe(false)
    },
  )
})
