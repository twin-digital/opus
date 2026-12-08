// @vitest-environment node
/**
 * Runs steps 4 to 9 of the test guide of the change 1258-guide-generators with real processes and the in-process fake
 * image service. The calls of the topic `generators` go to the tool server, the clicks and the rewinds are link inputs,
 * and a new hub replays the record.
 * Limits: the start 24 s (expected 8 s), 8 calls of 4 s (under 1 s), the reload 6 s (2 s), 2 task waits of 8 s (2 s),
 * out of date 4 s (1 s), 2 rewinds of 4 s (1 s), the replay 12 s (3 s), the stop 15 s (3 s), and no process 10 s (1 s).
 * The sum is 127 s, and the test timeout is 150 s.
 * Each `guide.until` in a `within` has a shorter limit (6 s or 3 s), so that a hang shows the last terminal lines.
 */
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId, readGuideTopic } from '@thrashplay/wishem-agent'
import { storeInputs, type Model } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, FAKE_PNGS, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { hubInputs, type Hub, type HubRecord } from '@thrashplay/wishem-hub'
import type { TasksPart } from '@thrashplay/wishem-update'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { topicCalls } from '../scripts/topic-calls.js'
import { resolveArguments, type Results } from './test/call-references.js'
import { processesOf, startGuide, type Guide, type GuideFolders } from './test/code-guide.js'
import { alive, untilGone } from './test/process-gone.js'

const hostModule = vi.hoisted(() => ({ hubs: [] as unknown[] }))

vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  return {
    ...actual,
    startConstruct: async (...args: Parameters<typeof actual.startConstruct>) => {
      const construct = await actual.startConstruct(...args)
      hostModule.hubs.push(construct.hub)
      return construct
    },
  }
})

const START_MS = 24_000
const CALL_MS = 4000
const RELOAD_MS = 6000
const TASK_MS = 8000
const TASK_UNTIL_MS = 6000
const OUT_OF_DATE_MS = 4000
const OUT_OF_DATE_UNTIL_MS = 3000
const REWIND_MS = 4000
const REWIND_UNTIL_MS = 3000
const REPLAY_MS = 12_000
const STOP_MS = 15_000
const NO_PROCESS_MS = 10_000
const TEST_MS = 150_000
const HOOK_MS = 60_000

const KEY = 'fake-key-5f2c'
const FIXTURE = join(import.meta.dirname, '..', 'tests', 'fixtures', 'generators')
const REPLAY_PROGRAM = join(import.meta.dirname, 'test', 'replay-record.ts')

const hashOf = (png: Uint8Array | undefined) =>
  `sha256-${createHash('sha256')
    .update(png ?? new Uint8Array())
    .digest('hex')}`
const H1 = hashOf(FAKE_PNGS[0])
const H2 = hashOf(FAKE_PNGS[1])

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

const assetIds = (model: Model) => model.assets.map((asset) => asset.id)
const componentsOf = (model: Model, id: string) => model.assets.find((asset) => asset.id === id)?.components ?? []

/**
 * The state of a new hub that replays the record, in a child process.
 */
const replayOf = async (record: HubRecord, file: string) => {
  writeFileSync(file, JSON.stringify(record))
  const { stdout } = await promisify(execFile)('node', [REPLAY_PROGRAM, file], {
    timeout: REPLAY_MS,
    killSignal: 'SIGKILL',
  })
  return JSON.parse(stdout) as Record<string, unknown>
}

describe('the test guide: the example of the topic generators', () => {
  let root = ''
  let storeFile = ''
  let service: FakeImageService | undefined
  let starting: Promise<Guide> | undefined
  const clients: Client[] = []

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'wishem-generators-'))
    storeFile = join(root, 'secrets.json')
    writeFileSync(storeFile, JSON.stringify({ version: 1, secrets: { pixellab: KEY } }), { mode: 0o600 })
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
        STOP_MS,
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
      hostModule.hubs.length = 0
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
    cpSync(join(FIXTURE, 'product'), folders.model, { recursive: true })
    for (const folder of [folders.wbs, folders.wbv, folders.scripts, folders.views]) {
      mkdirSync(folder)
    }
    return folders
  }

  it(
    'steps 4 to 9: builds the generator, generates twice, rewinds, replays, and keeps the key out of the files',
    { timeout: TEST_MS },
    async () => {
      const folders = makeFolders()

      const { fake, guide, link, tools } = await within(
        (async () => {
          const fake = await startFakeImageService({ key: KEY, port: 0, images: 'sequence' })
          service = fake
          starting = startGuide(folders)
          const guide = await starting
          const session = guide.workbench.tools.openSession(newWishId())
          const tools = new Client({ name: 'generators-guide', version: '1.0.0' })
          clients.push(tools)
          await tools.connect(
            new StreamableHTTPClientTransport(new URL(session.url), {
              requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
            }),
          )
          return { fake, guide, link: await guide.connect(guide.pageLink), tools }
        })(),
        START_MS,
        'the start of the workbench',
      )
      const workbenchHub = hostModule.hubs[0] as Hub
      const address = `${fake.url}${FAKE_IMAGE_PATH}`

      // Step 4: the calls of the topic. Call 5 with no `wish` is refused first.
      const calls = topicCalls(await readGuideTopic('generators'), address)
      expect(calls.map((call) => call.tool)).toEqual([
        'addComponentType',
        'addComponentType',
        'addComponentType',
        'addComponentType',
        'writeScript',
        'writeView',
        'addEntity',
      ])
      const results: Results = new Map()
      const send = (tool: string, args: Record<string, unknown>) =>
        within(tools.callTool({ name: tool, arguments: args }), CALL_MS, `the call of ${tool}`)
      for (const [index, call] of calls.entries()) {
        const args = resolveArguments(call.arguments, index + 1, results)
        if (call.tool === 'writeScript') {
          const { wish, ...rest } = args
          expect(wish).toBeTypeOf('string')
          const refused = await send(call.tool, rest)
          expect(refused.isError).toBe(true)
          expect(JSON.stringify(refused.content)).toContain('wish')
        }
        const result = await send(call.tool, args)
        expect(result.isError ?? false, `${call.tool}: ${JSON.stringify(result.content)}`).toBe(false)
        results.set(index + 1, result.structuredContent)
      }
      await guide.until(
        () => guide.lines.some((line) => /the scripts are loaded again \(version \d+\).*\bGenerator\b/.test(line)),
        'the reload line of Generator',
        RELOAD_MS,
      )

      const idsOf = (call: number) => results.get(call) as { componentType: string; fields: string[] }
      const [F_PRODUCT_BYTES = ''] = idsOf(1).fields
      const [F_BYTES = ''] = idsOf(2).fields
      const [F_GEN_PROMPT = '', F_SETTINGS = '', F_GEN_SERVICE = '', F_TIME = ''] = idsOf(3).fields
      const [F_PROMPT = '', , , , , F_TARGET = '', F_OUTPUTS = '', F_PICKED = ''] = idsOf(4).fields
      const [G = ''] = (results.get(7) as { components: string[] }).components

      const storeOf = () => link.output.read().store as Model
      const productOf = () => link.output.read().product as Model
      const entry = () => (link.output.read().tasks as Partial<TasksPart>)[G]
      const fieldsOf = () =>
        storeOf()
          .entities.flatMap((entity) => entity.components)
          .find((component) => component.id === G)?.fields ?? {}
      const productBytes = (id: string) => componentsOf(productOf(), id)[0]?.fields[F_PRODUCT_BYTES]
      const linesStarting = (start: string) => guide.lines.filter((line) => line.startsWith(start))
      const added = () => linesStarting('wishem: the script Generator added the asset ')
      const addedToProduct = () => added().filter((line) => line.includes(' in the product'))
      const taskLines = (end: string) => guide.lines.filter((line) => line.endsWith(`of ${G} ${end}`)).length

      /**
       * Sends `generate`, and waits for the end of the run. Gives the number of the input, which is the task mark.
       */
      const generate = (run: number) =>
        within(
          (async () => {
            const sent = await link.input.submit({ type: 'update/send', payload: { component: G, name: 'generate' } })
            expect(sent).toMatchObject({ ok: true })
            const seq = sent.ok ? sent.seq : -1
            await guide.until(
              () => entry()?.seq === seq && entry()?.status !== 'working' && taskLines('ended') === run,
              'the end of generate',
              TASK_UNTIL_MS,
            )
            return seq
          })(),
          TASK_MS,
          'generate',
        )

      // Step 5: the first `generate` adds a candidate and the product asset.
      expect(entry()?.status ?? 'idle').toBe('idle')
      await generate(1)
      expect(entry()).toMatchObject({ status: 'idle', error: null, outOfDate: false })
      expect(taskLines('started')).toBe(1)
      expect(assetIds(storeOf())).toHaveLength(1)
      expect(assetIds(productOf())).toHaveLength(1)
      const [A1 = ''] = assetIds(storeOf())
      const [P = ''] = assetIds(productOf())
      const part = componentsOf(productOf(), P)[0]?.id ?? ''
      expect(added()).toHaveLength(2)
      expect(added()[0]).toContain(`added the asset ${A1} (`)
      expect(added()[1]).toContain(`added the asset ${P} in the product`)
      expect(linesStarting('wishem: the script Generator set ').filter((line) => line.includes(part))).toEqual([
        expect.stringMatching(
          new RegExp(`^wishem: the script Generator set bytes of ${part} in the product \\(input \\d+, [\\w/-]+\\)$`),
        ),
      ])
      expect(fake.requests()).toMatchObject([{ auth: 'ok', status: 200 }])
      expect(fieldsOf()).toMatchObject({ [F_OUTPUTS]: [A1], [F_PICKED]: A1, [F_TARGET]: part })
      expect(productBytes(P)).toBe(H1)
      const [image, generation] = componentsOf(storeOf(), A1)
      expect(image).toMatchObject({ type: idsOf(2).componentType, fields: { [F_BYTES]: H1 } })
      expect(generation).toMatchObject({ type: idsOf(3).componentType })
      expect(generation.fields).toEqual({
        [F_GEN_PROMPT]: 'a small red fox',
        [F_SETTINGS]: '{"image_size":{"width":64,"height":64},"no_background":true}',
        [F_GEN_SERVICE]: address,
        [F_TIME]: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/) as unknown,
      })

      // Step 6: a change of the prompt makes the generator out of date, and changes nothing in the product.
      const product = productOf()
      await within(
        (async () => {
          const set = storeInputs().setField({ component: G, field: F_PROMPT, value: 'a small blue fox' })
          expect(await link.input.submit(set)).toMatchObject({ ok: true })
          await guide.until(() => entry()?.outOfDate === true, 'out of date', OUT_OF_DATE_UNTIL_MS)
        })(),
        OUT_OF_DATE_MS,
        'the change of the prompt',
      )
      expect(productOf()).toEqual(product)
      expect(fake.requests()).toHaveLength(1)

      // Step 7: the second `generate` pushes into the same product asset.
      const mark = await generate(2)
      expect(entry()).toMatchObject({ status: 'idle', error: null, outOfDate: false })
      const [, A2 = ''] = assetIds(storeOf())
      expect(assetIds(storeOf())).toEqual([A1, A2])
      expect(assetIds(productOf())).toEqual([P])
      expect(added()).toHaveLength(3)
      expect(added()[2]).toContain(`added the asset ${A2} (`)
      expect(addedToProduct()).toHaveLength(1)
      expect(fake.requests()).toMatchObject([
        { auth: 'ok', status: 200 },
        { auth: 'ok', status: 200 },
      ])
      expect(fieldsOf()).toMatchObject({ [F_OUTPUTS]: [A1, A2], [F_PICKED]: A2, [F_TARGET]: part })
      expect(productBytes(P)).toBe(H2)

      // Step 8: the rewind to the input before the mark of the second `generate`, and back.
      let rewound = 0
      await within(
        (async () => {
          const result = await link.input.submit(hubInputs.rewind(mark - 1))
          expect(result).toMatchObject({ ok: true })
          rewound = result.ok ? result.seq : -1
          await guide.until(() => productBytes(P) === H1, 'the rewind', REWIND_UNTIL_MS)
        })(),
        REWIND_MS,
        'the rewind',
      )
      expect(assetIds(storeOf())).toEqual([A1])
      expect(fieldsOf()).toMatchObject({ [F_OUTPUTS]: [A1], [F_PICKED]: A1 })
      await within(
        (async () => {
          expect(await link.input.submit(hubInputs.rewind(rewound - 1))).toMatchObject({ ok: true })
          await guide.until(() => productBytes(P) === H2, 'the rewind back', REWIND_UNTIL_MS)
        })(),
        REWIND_MS,
        'the rewind back',
      )
      expect(assetIds(storeOf())).toEqual([A1, A2])
      expect(fieldsOf()).toMatchObject({ [F_OUTPUTS]: [A1, A2], [F_PICKED]: A2 })
      expect(taskLines('started')).toBe(2)

      // The replay: a new hub gives the same models, and the service gets no request.
      const record: HubRecord = { start: workbenchHub.recordStart(), inputs: workbenchHub.record() }
      const live = workbenchHub.read()
      const replayed = await within(replayOf(record, join(root, 'record.json')), REPLAY_MS, 'the replay')
      expect(replayed.store).toEqual(live.store)
      expect(replayed.product).toEqual(live.product)
      expect(assetIds(replayed.store as Model)).toEqual([A1, A2])
      expect(assetIds(replayed.product as Model)).toEqual([P])
      expect(fake.requests()).toHaveLength(2)

      // Step 9: the stop. No file of the workbench or of the product and no line holds the key.
      await within(guide.close(), STOP_MS, 'the close of the workbench')
      starting = undefined
      const files = [folders.wb, folders.wbs, folders.wbv, folders.model].flatMap(filesUnder)
      expect(files).toEqual(
        expect.arrayContaining([join(folders.wbs, 'Generator.ts'), join(folders.wbv, 'Generator.tsx')]),
      )
      for (const file of files) {
        expect(readFileSync(file).includes(KEY), `${file} holds the key`).toBe(false)
      }
      expect(guide.lines.filter((line) => line.includes(KEY))).toEqual([])
      expect(readFileSync(storeFile, 'utf8')).toContain(KEY)
    },
  )
})
