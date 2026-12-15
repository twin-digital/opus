// @vitest-environment node
/**
 * Runs steps 2 to 13 of the test guide of the change 1615-select-pushes-shared-image-fields with real processes and the
 * in-process fake image service. The calls of the fixture `calls.json` go to the tool server, the clicks, the dropped items, and the
 * rewinds are link inputs, a new hub replays the record, and the workbench stops and starts again.
 * Limits: the start 24 s (expected 8 s), 12 calls of 4 s (under 1 s), the reload 6 s (2 s), 12 field writes of 4 s (1 s),
 * 4 ends of `generate` of 8 s (2 s), 8 tasks of `Latest` of 8 s (2 s), 3 failed `generate` of 8 s (2 s), out of
 * date 4 s (1 s), 2 rewinds of 4 s (1 s), the replay 12 s (3 s), the stop before the restart 15 s (3 s), the restart
 * 24 s (8 s), the product state file 4 s (1 s), the last stop 15 s (3 s), and no process 10 s (1 s).
 * The sum is 338 s, and the test timeout is 360 s.
 * Each `guide.until` in a `within` has a shorter limit, so that a hang shows the last terminal lines.
 */
import { execFile } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { storeInputs, type FieldValue, type Model } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, FAKE_PNG_HASHES, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { hubInputs, type Hub, type HubRecord } from '@thrashplay/wishem-hub'
import type { TasksPart } from '@thrashplay/wishem-update'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ToolCall } from '../scripts/call-tools.js'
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
const WRITE_MS = 4000
const TASK_MS = 8000
const TASK_UNTIL_MS = 6000
const OUT_OF_DATE_MS = 4000
const OUT_OF_DATE_UNTIL_MS = 3000
const REWIND_MS = 4000
const REWIND_UNTIL_MS = 3000
const REPLAY_MS = 12_000
const STATE_FILE_MS = 4000
const STATE_FILE_UNTIL_MS = 3000
const STOP_MS = 15_000
const NO_PROCESS_MS = 10_000
const TEST_MS = 360_000
const HOOK_MS = 60_000

// The ID of an input port of the page: a person, so its send starts a task of a script with a secret.
const PAGE = 'page-0123456789abcdef-input'
const KEY = 'fake-key-5f2c'
const FIXTURE = join(import.meta.dirname, '..', 'tests', 'fixtures', 'generators')
const FAKE_SERVICE = 'http://127.0.0.1:5383/v2/create-image-pixen'
const REPLAY_PROGRAM = join(import.meta.dirname, 'test', 'replay-record.ts')

const callsOf = (address: string): ToolCall[] =>
  JSON.parse(readFileSync(join(FIXTURE, 'calls.json'), 'utf8').replaceAll(FAKE_SERVICE, address)) as ToolCall[]

const [H1, H2, H3, H4, H5, H6, H7, H8] = FAKE_PNG_HASHES
const RED = 'a small red fox'
const BLUE = 'a small blue fox'
const GREEN = 'a small green fox'
const NO_IMAGE = 'No image to select: the list has no image that is not dropped.'
const BATCH_NOT_VALID = 'The batch size is not an integer from 1 to 8.'
const LIST_NOT_VALID = 'The list setting is not "this batch" or "all".'

interface Item {
  image: string
  candidate?: string
  notes: Record<string, string>
}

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

describe('the test guide: the example of the fixture generators', () => {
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

  const openWorkbench = async (folders: GuideFolders) => {
    starting = startGuide(folders)
    const guide = await starting
    return { guide, link: await guide.connect(guide.pageLink, PAGE) }
  }

  it(
    'steps 2 to 13: builds the generator and the select step, generates, edits by hand, rewinds, replays, and starts again',
    { timeout: TEST_MS },
    async () => {
      const folders = makeFolders()

      const opened = await within(
        (async () => {
          const fake = await startFakeImageService({ key: KEY, port: 0, images: 'sequence' })
          service = fake
          const workbench = await openWorkbench(folders)
          const session = workbench.guide.workbench.tools.openSession(newWishId())
          const tools = new Client({ name: 'generators-guide', version: '1.0.0' })
          clients.push(tools)
          await tools.connect(
            new StreamableHTTPClientTransport(new URL(session.url), {
              requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
            }),
          )
          return { fake, tools, ...workbench }
        })(),
        START_MS,
        'the start of the workbench',
      )
      const { fake, tools } = opened
      let { guide, link } = opened
      const workbenchHub = hostModule.hubs[0] as Hub
      const address = `${fake.url}${FAKE_IMAGE_PATH}`

      // Step 2: the calls of the fixture. The first `writeScript` is sent with no `wish` first, and is refused.
      const calls = callsOf(address)
      expect(calls.map((call) => call.tool)).toEqual([
        'addComponentType',
        'addComponentType',
        'addComponentType',
        'addComponentType',
        'addComponentType',
        'writeScript',
        'writeView',
        'writeScript',
        'addEntity',
        'addEntity',
        'writeView',
      ])
      const results: Results = new Map()
      const send = (tool: string, args: Record<string, unknown>) =>
        within(tools.callTool({ name: tool, arguments: args }), CALL_MS, `the call of ${tool}`)
      const firstScript = calls.findIndex((call) => call.tool === 'writeScript')
      for (const [index, call] of calls.entries()) {
        const args = resolveArguments(call.arguments, index + 1, results)
        if (index === firstScript) {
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
      const reloaded = (name: string) =>
        guide.lines.some(
          (line) => /the scripts are loaded again \(version \d+\)/.test(line) && new RegExp(`\\b${name}\\b`).test(line),
        )
      await guide.until(() => reloaded('Generator') && reloaded('Latest'), 'the reload lines', RELOAD_MS)

      const idsOf = (call: number) => results.get(call) as { componentType: string; fields: string[] }
      const [F_PRODUCT_BYTES = '', F_PRODUCT_PROMPT = ''] = idsOf(1).fields
      const [F_BYTES = '', F_PROMPT = ''] = idsOf(2).fields
      const [F_GEN_PROMPT = '', F_SETTINGS = '', F_GEN_SERVICE = '', F_TIME = '', , F_PRICE = ''] = idsOf(3).fields
      const [F_LATEST_IMAGES = '', F_LATEST_TARGET = ''] = idsOf(4).fields
      const [
        F_PROMPT_SETTING = '',
        ,
        ,
        ,
        ,
        F_BATCH = '',
        F_LIST = '',
        F_TARGET = '',
        F_OUTPUTS = '',
        F_PICKED = '',
        F_IMAGES = '',
      ] = idsOf(5).fields
      const [L = ''] = (results.get(9) as { components: string[] }).components
      const [G = ''] = (results.get(10) as { components: string[] }).components

      const storeOf = () => link.output.read().store as Model
      const productOf = () => link.output.read().product as Model
      const entryOf = (component: string) => (link.output.read().tasks as Partial<TasksPart>)[component]
      const fieldsOf = (component: string) =>
        storeOf()
          .entities.flatMap((entity) => entity.components)
          .find((item) => item.id === component)?.fields ?? {}
      const outputs = () => (fieldsOf(G)[F_OUTPUTS] ?? []) as string[]
      const selected = () => (fieldsOf(L)[F_LATEST_IMAGES] ?? []) as Item[]
      const productBytes = (id: string) => componentsOf(productOf(), id)[0]?.fields[F_PRODUCT_BYTES]
      /**
       * The image and the prompt of the product asset.
       */
      const productImage = (id: string) => [
        productBytes(id),
        componentsOf(productOf(), id)[0]?.fields[F_PRODUCT_PROMPT],
      ]
      const endsWith = (end: string) => guide.lines.filter((line) => line.endsWith(end)).length
      const latestLines = (verb: string) =>
        guide.lines.filter((line) => line.startsWith(`wishem: the script Latest ${verb} `))
      const startedTasks = () => guide.lines.filter((line) => line.includes('the task ') && line.endsWith(' started'))
      const requests = (count: number) => {
        expect(fake.requests()).toHaveLength(count)
        expect(fake.requests().filter((request) => request.auth === 'ok' && request.status === 200)).toHaveLength(count)
      }
      /**
       * The items of the candidates `from` to `to` (1 is the first candidate), with no notes.
       */
      const items = (from: number, to: number): Item[] =>
        FAKE_PNG_HASHES.slice(from - 1, to).map((image, index) => ({
          image,
          candidate: outputs()[from - 1 + index],
          notes: {},
        }))

      /**
       * Waits for the end of a task of `Latest` that an input after `after` marked. `runs` counts the ends of its kind.
       */
      const latest = (after: number, end: string, runs: number) =>
        within(
          guide.until(
            () => {
              const entry = entryOf(L)
              return (
                entry !== undefined &&
                entry.seq > after &&
                entry.status !== 'working' &&
                endsWith(`the task changed of ${L} ${end}`) === runs
              )
            },
            `the task of Latest ${end}`,
            TASK_UNTIL_MS,
          ),
          TASK_MS,
          'the task of Latest',
        )
      /**
       * Sends `generate`, and waits for its end. Gives the number of the input, which is the task mark.
       */
      const generate = (end: string, runs: number) =>
        within(
          (async () => {
            const sent = await link.input.submit({ type: 'update/send', payload: { component: G, name: 'generate' } })
            expect(sent).toMatchObject({ ok: true })
            const seq = sent.ok ? sent.seq : -1
            await guide.until(
              () =>
                entryOf(G)?.seq === seq &&
                entryOf(G)?.status !== 'working' &&
                endsWith(`the task generate of ${G} ${end}`) === runs,
              'the end of generate',
              TASK_UNTIL_MS,
            )
            return seq
          })(),
          TASK_MS,
          'generate',
        )
      const setField = async (component: string, field: string, value: FieldValue) => {
        const set = storeInputs().setField({ component, field, value })
        const sent = await within(link.input.submit(set), WRITE_MS, 'the field write')
        expect(sent).toMatchObject({ ok: true })
        return sent.ok ? sent.seq : -1
      }

      // Step 4: a batch of 4 with the list setting `all`. `Latest` adds the product asset.
      expect(entryOf(G)?.status ?? 'idle').toBe('idle')
      const first = await generate('ended', 1)
      await latest(first, 'ended', 1)
      requests(4)
      expect(entryOf(G)).toMatchObject({ status: 'idle', error: null, outOfDate: false })
      expect(entryOf(L)).toMatchObject({ status: 'idle', error: null })
      expect(outputs()).toHaveLength(4)
      expect(assetIds(storeOf())).toEqual(outputs())
      expect(fieldsOf(G)[F_PICKED]).toBe(outputs()[3])
      expect(fieldsOf(G)[F_IMAGES]).toEqual(items(1, 4))
      expect(selected()).toEqual(items(1, 4))
      expect(assetIds(productOf())).toHaveLength(1)
      const [P = ''] = assetIds(productOf())
      const part = componentsOf(productOf(), P)[0]?.id ?? ''
      expect(fieldsOf(L)[F_LATEST_TARGET]).toBe(part)
      expect(fieldsOf(G)[F_TARGET]).toBe(L)
      expect(productImage(P)).toEqual([H4, RED])
      const order = guide.lines.flatMap((line) => {
        if (line.startsWith('wishem: the script Generator added the asset ')) {
          return [line.includes(' in the product') ? line : 'candidate']
        }
        if (line.startsWith('wishem: the script Latest added the asset ')) {
          return [line.startsWith(`wishem: the script Latest added the asset ${P} in the product`) ? 'asset' : line]
        }
        const state = line.slice(line.lastIndexOf(' ') + 1)
        if (line.includes(`the task generate of ${G} `)) {
          return [`generate ${state}`]
        }
        return line.includes(`the task changed of ${L} `) ? [`changed ${state}`] : []
      })
      expect(order).toEqual([
        'generate started',
        'candidate',
        'candidate',
        'candidate',
        'candidate',
        'generate ended',
        'changed started',
        'asset',
        'changed ended',
      ])
      const productSets = () => latestLines('set').filter((line) => line.includes(`${part} in the product`)).length
      expect(productSets()).toBe(2)

      // The candidate: its image with the prompt, and the Generation with no seed.
      for (const [index, candidate] of outputs().entries()) {
        const [image, generation] = componentsOf(storeOf(), candidate)
        expect(image).toMatchObject({
          type: idsOf(2).componentType,
          fields: { [F_BYTES]: FAKE_PNG_HASHES[index], [F_PROMPT]: RED },
        })
        expect(generation).toMatchObject({ type: idsOf(3).componentType })
        expect(generation.fields).toEqual({
          [F_GEN_PROMPT]: RED,
          [F_SETTINGS]: '{"image_size":{"width":64,"height":64},"no_background":true}',
          [F_GEN_SERVICE]: address,
          [F_TIME]: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/) as unknown,
          [F_PRICE]: 0.08,
        })
      }

      // Step 5: a change of the batch size makes the generator out of date, and changes nothing in the product.
      const product = productOf()
      await setField(G, F_BATCH, 1)
      await within(
        guide.until(() => entryOf(G)?.outOfDate === true, 'out of date', OUT_OF_DATE_UNTIL_MS),
        OUT_OF_DATE_MS,
        'out of date',
      )
      expect(productOf()).toEqual(product)
      requests(4)

      // A batch of 1 with a new prompt pushes into the same product asset.
      await setField(G, F_PROMPT_SETTING, BLUE)
      const second = await generate('ended', 2)
      await latest(second, 'ended', 2)
      requests(5)
      expect(entryOf(G)).toMatchObject({ status: 'idle', error: null, outOfDate: false })
      expect(outputs()).toHaveLength(5)
      expect(fieldsOf(G)[F_PICKED]).toBe(outputs()[4])
      expect(selected()).toEqual(items(1, 5))
      expect(assetIds(productOf())).toEqual([P])
      expect(latestLines('added')).toHaveLength(1)
      expect(productImage(P)).toEqual([H5, BLUE])

      // Step 6: a dropped item. `Latest` pushes the image before it.
      const dropLast = selected().map((item, index) =>
        index === 4 ? { ...item, notes: { dropped: 'by hand' } } : item,
      )
      const dropped = await setField(L, F_LATEST_IMAGES, dropLast)
      await latest(dropped - 1, 'ended', 3)
      expect(selected()).toEqual(dropLast)
      expect(productImage(P)).toEqual([H4, RED])
      requests(5)

      /**
       * Adds an item by hand, and waits for `Latest`. It writes the image (one line `set`) and clears the prompt
       * when the item has no candidate with that prompt (`cleared` lines grow by `clears`).
       */
      const addItem = async (item: Item, runs: number, clears: number) => {
        const list = [...selected(), item]
        const sets = productSets()
        const cleared = latestLines('cleared').length
        const sent = await setField(L, F_LATEST_IMAGES, list)
        await latest(sent - 1, 'ended', runs)
        expect(selected()).toEqual(list)
        expect(productImage(P)).toEqual([item.image, undefined])
        expect(productSets()).toBe(sets + 1)
        expect(latestLines('cleared')).toHaveLength(cleared + clears)
      }

      // Step 7: an item with no candidate. The product loses its prompt.
      await addItem({ image: H1, notes: {} }, 4, 1)
      requests(5)

      // Step 8: a candidate with other bytes. Its prompt is not pushed, and nothing is cleared.
      const [, , , , fifth = ''] = outputs()
      expect(componentsOf(storeOf(), fifth)[0]?.fields).toEqual({ [F_BYTES]: H5, [F_PROMPT]: BLUE })
      await addItem({ image: H2, candidate: fifth, notes: {} }, 5, 0)
      requests(5)

      // Step 9: each item dropped. The task fails, and the product keeps its image.
      const dropEach = selected().map((item) => ({ ...item, notes: { dropped: 'by hand' } }))
      const droppedEach = await setField(L, F_LATEST_IMAGES, dropEach)
      await latest(droppedEach - 1, `failed: ${NO_IMAGE}`, 1)
      expect(entryOf(L)).toMatchObject({ status: 'failed', error: NO_IMAGE })
      expect(productImage(P)).toEqual([H2, undefined])
      requests(5)

      // Step 10: a `generate` after the hand edit gives the list with no notes.
      const third = await generate('ended', 3)
      await latest(third, 'ended', 6)
      requests(6)
      expect(outputs()).toHaveLength(6)
      expect(selected()).toEqual(items(1, 6))
      expect(assetIds(productOf())).toEqual([P])
      expect(productImage(P)).toEqual([H6, BLUE])

      // Step 11: the list setting `this batch`.
      await setField(G, F_BATCH, 2)
      await setField(G, F_LIST, 'this batch')
      await setField(G, F_PROMPT_SETTING, GREEN)
      const mark = await generate('ended', 4)
      await latest(mark, 'ended', 7)
      requests(8)
      const all = outputs()
      const batchItems = items(7, 8)
      expect(all).toHaveLength(8)
      expect(assetIds(storeOf())).toEqual(all)
      expect(fieldsOf(G)[F_PICKED]).toBe(all[7])
      expect(fieldsOf(G)[F_IMAGES]).toEqual(items(1, 8))
      expect(batchItems.map((item) => item.image)).toEqual([H7, H8])
      expect(selected()).toEqual(batchItems)
      expect(assetIds(productOf())).toEqual([P])
      expect(productImage(P)).toEqual([H8, GREEN])
      const startedBefore = startedTasks().length

      // Step 12: the rewind to the input before the mark of that `generate`, and back.
      let rewound = 0
      await within(
        (async () => {
          const result = await link.input.submit(hubInputs.rewind(mark - 1))
          expect(result).toMatchObject({ ok: true })
          rewound = result.ok ? result.seq : -1
          await guide.until(() => productBytes(P) === H6, 'the rewind', REWIND_UNTIL_MS)
        })(),
        REWIND_MS,
        'the rewind',
      )
      expect(productImage(P)).toEqual([H6, BLUE])
      expect(outputs()).toEqual(all.slice(0, 6))
      expect(assetIds(storeOf())).toEqual(all.slice(0, 6))
      expect(fieldsOf(G)[F_PICKED]).toBe(all[5])
      expect(selected().map((item) => item.image)).toEqual([H1, H2, H3, H4, H5, H6])
      await within(
        (async () => {
          expect(await link.input.submit(hubInputs.rewind(rewound - 1))).toMatchObject({ ok: true })
          await guide.until(() => productBytes(P) === H8, 'the rewind back', REWIND_UNTIL_MS)
        })(),
        REWIND_MS,
        'the rewind back',
      )
      expect(productImage(P)).toEqual([H8, GREEN])
      expect(outputs()).toEqual(all)
      expect(selected()).toEqual(batchItems)
      expect(startedTasks()).toHaveLength(startedBefore)

      // The replay: a new hub gives the same models, and the service gets no request.
      const record: HubRecord = { start: workbenchHub.recordStart(), inputs: workbenchHub.record() }
      const live = workbenchHub.read()
      const replayed = await within(replayOf(record, join(root, 'record.json')), REPLAY_MS, 'the replay')
      expect(replayed.store).toEqual(live.store)
      expect(replayed.product).toEqual(live.product)
      expect(assetIds(replayed.store as Model)).toEqual(all)
      expect(assetIds(replayed.product as Model)).toEqual([P])
      requests(8)

      // Step 12b: a list setting that is not valid fails before a request, and writes nothing.
      const state = () => ({
        generator: fieldsOf(G),
        latest: fieldsOf(L),
        product: productOf(),
        assets: assetIds(storeOf()),
      })
      await setField(G, F_LIST, 'some')
      const beforeList = state()
      await generate(`failed: ${LIST_NOT_VALID}`, 1)
      expect(entryOf(G)).toMatchObject({ status: 'failed', error: LIST_NOT_VALID })
      expect(state()).toEqual(beforeList)
      requests(8)
      await setField(G, F_LIST, 'this batch')
      expect(fieldsOf(G)[F_LIST]).toBe('this batch')

      // Step 13: a batch size that is not valid fails before a request, and writes nothing.
      await setField(G, F_BATCH, 9)
      const before = state()
      await generate(`failed: ${BATCH_NOT_VALID}`, 1)
      expect(entryOf(G)).toMatchObject({ status: 'failed', error: BATCH_NOT_VALID })
      expect(state()).toEqual(before)
      requests(8)
      // The two `generate` after the rewinds (the list setting `some` and the batch size 9) are the tasks that started after them.
      expect(startedTasks()).toHaveLength(startedBefore + 2)

      // The stop, and the start with the same folders. No task starts.
      const firstLines = guide.lines
      await within(guide.close(), STOP_MS, 'the close of the workbench')
      starting = undefined
      ;({ guide, link } = await within(openWorkbench(folders), START_MS, 'the restart of the workbench'))
      await within(
        guide.until(
          () => readFileSync(join(folders.model, 'state.json'), 'utf8').includes(H8),
          'the hash in the product state file',
          STATE_FILE_UNTIL_MS,
        ),
        STATE_FILE_MS,
        'the product state file',
      )
      expect(state()).toEqual(before)
      expect(productImage(P)).toEqual([H8, GREEN])
      expect(startedTasks()).toEqual([])
      expect([entryOf(G), entryOf(L)].filter((entry) => entry?.status === 'working')).toEqual([])
      requests(8)
      // A later `generate` bounds the check: its task is the one task of the new workbench.
      await generate(`failed: ${BATCH_NOT_VALID}`, 1)
      expect(startedTasks()).toEqual([expect.stringContaining(`the task generate of ${G} started`)])
      expect(state()).toEqual(before)
      requests(8)

      // The last stop. No file of the workbench or of the product and no line holds the key.
      await within(guide.close(), STOP_MS, 'the last close of the workbench')
      starting = undefined
      const files = [folders.wb, folders.wbs, folders.wbv, folders.model].flatMap(filesUnder)
      expect(files).toEqual(
        expect.arrayContaining([
          join(folders.wbs, 'Generator.ts'),
          join(folders.wbs, 'Latest.ts'),
          join(folders.wbv, 'Generator.tsx'),
        ]),
      )
      for (const file of files) {
        expect(readFileSync(file).includes(KEY), `${file} holds the key`).toBe(false)
      }
      expect([...firstLines, ...guide.lines].filter((line) => line.includes(KEY))).toEqual([])
      expect(readFileSync(storeFile, 'utf8')).toContain(KEY)
    },
  )
})
