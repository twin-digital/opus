// @vitest-environment node
/**
 * Runs steps 3 to 7 of the test guide of the change 1358-tasks-guide with real processes and the in-process fake image
 * service. The calls of the wish go to the tool server, and the click and the edit are link inputs.
 * Limits: the start 30 s (expected 8 s), 8 calls of 10 s (under 1 s), the reload 10 s (2 s), 3 sends of 5 s (under 1 s),
 * 2 task waits of 10 s (2 s), the key 5 s (under 1 s), out of date 10 s (1 s), the close 20 s (3 s), and no process 10 s
 * (1 s). The sum is 200 s, and the test timeout is 240 s.
 */
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { storeInputs, type Model } from '@thrashplay/wishem-core'
import { FAKE_PNG_HASH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { TasksPart } from '@thrashplay/wishem-update'
import type { WishBoxScripts } from '../tests/wish-box-agent.js'
import { resolveArguments, type Results } from './test/call-references.js'
import { processesOf, startGuide, type Guide, type GuideFolders } from './test/code-guide.js'
import { alive, untilGone } from './test/process-gone.js'

const START_MS = 30_000
const CALL_MS = 10_000
const RELOAD_MS = 10_000
const SEND_MS = 5000
const TASK_MS = 10_000
const KEY_MS = 5000
const OUT_OF_DATE_MS = 10_000
const CLOSE_MS = 20_000
const NO_PROCESS_MS = 10_000
const TEST_MS = 240_000
const HOOK_MS = 75_000

// The ID of an input port of the page: a person, so its send starts a task of a script with a secret.
const PAGE = 'page-0123456789abcdef-input'
const KEY = 'fake-key-5f2c'
const WISH = 'make a picture maker'
const MISSING = 'The secret "pixellab" is not in the secret store.'
const PACKAGE_ROOT = join(import.meta.dirname, '..')
const FIXTURE = join(PACKAGE_ROOT, 'tests', 'fixtures', 'task-wish')
const SAMPLE_MODEL = join(PACKAGE_ROOT, '..', 'sample-product', 'model')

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

const filesUnder = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(folder, entry.name)) : [join(folder, entry.name)],
  )

const readProc = (pid: number, file: string): string => {
  try {
    return readFileSync(`/proc/${String(pid)}/${file}`, 'utf8')
  } catch {
    return ''
  }
}

/**
 * True for a process that this process started, directly or through a child.
 */
const isOwn = (pid: number): boolean => {
  const stat = readProc(pid, 'stat')
  // The name in the second item of `stat` can hold a space.
  const parent = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1])
  return parent === process.pid || (parent > 1 && isOwn(parent))
}

/**
 * The processes of this test that run a Wishem file. A script process names no folder of the test.
 */
const wishemChildren = (): number[] =>
  readdirSync('/proc')
    .map(Number)
    .filter((pid) => Number.isInteger(pid) && readProc(pid, 'cmdline').includes('wishem') && isOwn(pid))

/**
 * The request of `Save key` of the panel.
 */
const putKey = (page: string, name: string, value: string) =>
  new Promise<{ status: number; text: string }>((resolve, reject) => {
    const { origin, host } = new URL(page)
    const request = httpRequest(
      new URL(`/@wishem/secrets/${name}`, page),
      { method: 'PUT', headers: { Origin: origin, Host: host, 'Content-Type': 'application/json' } },
      (response) => {
        let text = ''
        response.on('data', (chunk: Buffer) => (text += chunk.toString('utf8')))
        response.on('end', () => {
          resolve({ status: response.statusCode ?? 0, text })
        })
      },
    )
    request.on('error', reject)
    request.end(JSON.stringify({ value }))
  })

describe('the test guide of the wish of a picture maker', () => {
  let root = ''
  let storeFile = ''
  let service: FakeImageService | undefined
  let starting: Promise<Guide> | undefined
  const clients: Client[] = []

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'wishem-task-wish-'))
    storeFile = join(root, 'store', 'secrets.json')
    vi.stubEnv('WISHEM_SECRETS_FILE', storeFile)
  })

  afterEach(async () => {
    const started = [...new Set([...processesOf(root), ...wishemChildren()])]
    try {
      const closed = await within(
        Promise.allSettled([
          ...clients.splice(0).map((client) => client.close().catch(() => undefined)),
          starting?.then(
            (guide) => guide.close(),
            () => undefined,
          ),
          service?.close(),
        ]),
        CLOSE_MS,
        'the close',
      )
      expect(closed.filter((result) => result.status === 'rejected')).toEqual([])
      await Promise.all(started.map((pid) => untilGone(pid, NO_PROCESS_MS)))
      expect(processesOf(root)).toEqual([])
    } finally {
      for (const pid of [...new Set([...started, ...processesOf(root), ...wishemChildren()])].filter(alive)) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // The process is gone.
        }
      }
      starting = undefined
      service = undefined
      vi.unstubAllEnvs()
      rmSync(root, { recursive: true, force: true })
    }
  }, HOOK_MS)

  const makeFolders = (): GuideFolders => {
    const folders = {
      root,
      wb: join(root, 'wb'),
      wbs: join(root, 'wbs'),
      wbv: join(root, 'wbv'),
      model: join(root, 'product'),
      scripts: join(root, 'product-scripts'),
      views: join(root, 'product-views'),
      sources: [],
    }
    cpSync(join(FIXTURE, 'wb'), folders.wb, { recursive: true })
    cpSync(SAMPLE_MODEL, folders.model, { recursive: true })
    for (const folder of [folders.wbs, folders.wbv, folders.scripts, folders.views]) {
      mkdirSync(folder)
    }
    return folders
  }

  it(
    'steps 3 to 7: the wish, the failed task, the key, the picture, out of date, and no key in a file',
    { timeout: TEST_MS },
    async () => {
      const folders = makeFolders()

      const { guide, link, tools } = await within(
        (async () => {
          service = await startFakeImageService({ key: KEY, port: 0 })
          starting = startGuide(folders)
          const started = await starting
          const session = started.workbench.tools.openSession(newWishId())
          const client = new Client({ name: 'task-wish-guide', version: '1.0.0' })
          clients.push(client)
          await client.connect(
            new StreamableHTTPClientTransport(new URL(session.url), {
              requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
            }),
          )
          return { guide: started, link: await started.connect(started.pageLink, PAGE), tools: client }
        })(),
        START_MS,
        'the start of the workbench',
      )
      expect(guide.lines).toContain(`wishem: secret store at ${storeFile}`)
      const fake = service as FakeImageService

      // Step 3: the calls of the wish.
      const wishes = JSON.parse(
        readFileSync(join(FIXTURE, 'wishes.json'), 'utf8').replaceAll('<SERVICE>', fake.url),
      ) as WishBoxScripts
      const { calls } = wishes[WISH]
      expect(calls).toHaveLength(8)
      const results: Results = new Map()
      for (const [index, call] of calls.entries()) {
        const result = await within(
          tools.callTool({ name: call.tool, arguments: resolveArguments(call.arguments, index + 1, results) }),
          CALL_MS,
          `the call of ${call.tool}`,
        )
        expect(result.isError ?? false, `${call.tool}: ${JSON.stringify(result.content)}`).toBe(false)
        results.set(index + 1, result.structuredContent)
      }
      const [description = '', , image = ''] = (results.get(2) as { fields: string[] }).fields
      const [component] = (results.get(5) as { components: string[] }).components

      const entry = () => (link.output.read().tasks as Partial<TasksPart>)[component]
      const imageOf = () =>
        (link.output.read().store as Model).entities
          .flatMap((entity) => entity.components)
          .find((item) => item.id === component)?.fields[image]

      /**
       * Sends `generate`, and waits until the entry of that run ends.
       */
      const generate = async () => {
        const sent = await within(
          link.input.submit({ type: 'update/send', payload: { component, name: 'generate' } }),
          SEND_MS,
          'the send of generate',
        )
        expect(sent).toMatchObject({ ok: true })
        const seq = sent.ok ? sent.seq : -1
        await guide.until(() => entry()?.seq === seq && entry()?.status !== 'working', 'the end of generate', TASK_MS)
      }

      // Step 4: the store has no key, so the task fails with no request. A send before the reload finds no handler.
      await guide.until(
        () => guide.lines.some((line) => /the scripts are loaded again \(version \d+\).*\bPicture\b/.test(line)),
        'the reload line of Picture',
        RELOAD_MS,
      )
      await generate()
      expect(entry()).toMatchObject({ status: 'failed', error: MISSING })
      expect(fake.requests()).toEqual([])

      // Step 5: the key, and the picture.
      const saved = await within(putKey(guide.workbench.pageUrl, 'pixellab', KEY), KEY_MS, 'the key')
      expect(saved.status).toBe(200)
      expect(saved.text).not.toContain('fake-key')
      await generate()
      expect(entry()).toMatchObject({ status: 'idle', error: null, outOfDate: false })
      expect(imageOf()).toBe(FAKE_PNG_HASH)
      expect(fake.requests()).toHaveLength(1)
      expect(fake.requests()[0]).toMatchObject({ auth: 'ok', status: 200 })

      // Step 6: a change of the description makes the picture out of date.
      const set = storeInputs().setField({ component, field: description, value: 'a bat' })
      expect(await within(link.input.submit(set), SEND_MS, 'the send of the description')).toMatchObject({ ok: true })
      await guide.until(() => entry()?.outOfDate === true, 'out of date', OUT_OF_DATE_MS)
      expect(fake.requests()).toHaveLength(1)

      // Step 7: the stop. No file of a folder and no line holds a key.
      await within(guide.close(), CLOSE_MS, 'the close of the workbench')
      starting = undefined
      const files = [folders.wb, folders.wbs, folders.wbv, folders.model, folders.scripts, folders.views].flatMap(
        filesUnder,
      )
      expect(files).toEqual(expect.arrayContaining([join(folders.wbs, 'Picture.ts'), join(folders.wbv, 'Picture.tsx')]))
      for (const file of files) {
        expect(readFileSync(file, 'utf8').includes('fake-key'), file).toBe(false)
      }
      expect(guide.lines.filter((line) => line.includes('fake-key'))).toEqual([])
      expect(readFileSync(storeFile, 'utf8')).toContain(KEY)
    },
  )
})
