// @vitest-environment node
/**
 * Runs the session log of the workbench with real processes: the Vite server, the script processes, the scripted agent, and
 * the in-process fake image service. The page is a client of the link with the ID of a page port.
 * Limits: the start 24 s (expected 8 s), the first scans 9 s (2 s), 11 calls of 4 s (under 1 s), the reload 6 s (2 s),
 * 3 ends of `generate` of 8 s (2 s), 2 ends of `Latest` of 8 s (2 s), a hand swap 9 s (1 s), a wish 9 s (2 s), an undo 9 s (1 s),
 * a line of the log 9 s (1 s), the stop 15 s (3 s), and no process 10 s (1 s).
 * The test of the actions takes at most 190 s, and its timeout is 240 s. The other two tests take at most 60 s each.
 */
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { agentInputs, newWishId, type AgentPart, type WishEntry } from '@thrashplay/wishem-agent'
import { createScriptedAdapter } from '@thrashplay/wishem-agent/adapters/scripted'
import { storeInputs, type FieldValue, type Model } from '@thrashplay/wishem-core'
import {
  FAKE_IMAGE_PATH,
  FAKE_PNG_HASHES,
  FAKE_PNGS,
  startFakeImageService,
} from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { parseSessionLine, type SessionLine } from '@thrashplay/wishem-host-nodejs/session-log'
import type { TasksPart } from '@thrashplay/wishem-update'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ToolCall } from '../scripts/call-tools.js'
import { resolveArguments, type Results } from './test/call-references.js'
import { startGuide, untilNoProcess, type Guide, type GuideFolders } from './test/code-guide.js'

const START_MS = 24_000
const SCAN_MS = 9000
const CALL_MS = 4000
const RELOAD_MS = 6000
const TASK_MS = 8000
const TASK_UNTIL_MS = 6000
const SWAP_MS = 9000
const LINE_MS = 9000
const STOP_MS = 15_000
const NO_PROCESS_MS = 10_000
const TEST_MS = 240_000
const SHORT_TEST_MS = 60_000

const KEY = 'fake-key-5f2c'
const FIXTURE = join(import.meta.dirname, '..', 'tests', 'fixtures', 'generators')
const FAKE_SERVICE = 'http://127.0.0.1:5383/v2/create-image-pixen'
const PAGE = 'page-0123456789abcdef-input'
const CT_IMAGE = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const F_IMAGE_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const CT_NAME = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const F_NAME = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const C_NAME = 'c_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d35'
const A_RING = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const C_RING = 'c_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2e'
const A_IMPORTED = 'a_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const C_IMPORTED = 'c_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e'
const SPARE_TYPE = {
  tool: 'addComponentType',
  arguments: { target: 'product', label: 'Spare', fields: [{ label: 'note', type: 'string' }] },
}
const READ_ONLY_LINE =
  /^wishem: the session log cannot be written \(.+\)\. The workbench goes on with no session log\.$/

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

const hashOf = (bytes: Uint8Array) => FAKE_PNG_HASHES[FAKE_PNGS.indexOf(bytes)] ?? ''

describe('the session log of the workbench start', () => {
  let root = ''
  let storeFile = ''
  let service: FakeImageService | undefined
  let guide: Guide | undefined
  const clients: Client[] = []

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'wishem-session-'))
    storeFile = join(root, 'secrets.json')
    writeFileSync(storeFile, JSON.stringify({ version: 1, secrets: { pixellab: KEY } }), { mode: 0o600 })
    vi.stubEnv('WISHEM_SECRETS_FILE', storeFile)
  })

  afterEach(async () => {
    try {
      await within(
        Promise.allSettled([
          ...clients.splice(0).map((client) => client.close().catch(() => undefined)),
          guide?.close(),
          service?.close(),
        ]),
        STOP_MS,
        'the close',
      )
      expect(await untilNoProcess(root, NO_PROCESS_MS)).toEqual([])
    } finally {
      guide = undefined
      service = undefined
      vi.unstubAllEnvs()
      try {
        chmodSync(join(root, 'sessions'), 0o700)
      } catch {
        // The folder does not exist.
      }
      rmSync(root, { recursive: true, force: true })
    }
  }, 60_000)

  /**
   * The folders of the guide. The product has the asset `A_RING` with its file, and the file holds other bytes than `state.json`.
   */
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
    for (const folder of [folders.wbs, folders.wbv, folders.scripts, folders.views, folders.model]) {
      mkdirSync(folder)
    }
    mkdirSync(join(folders.model, 'definitions'))
    mkdirSync(join(folders.model, 'assets'))
    writeFileSync(
      join(folders.model, 'definitions', `${CT_IMAGE}.json`),
      JSON.stringify({
        id: CT_IMAGE,
        label: 'Picture',
        fields: [{ id: F_IMAGE_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
      }),
    )
    writeFileSync(
      join(folders.model, 'definitions', `${CT_NAME}.json`),
      JSON.stringify({ id: CT_NAME, label: 'Name', fields: [{ id: F_NAME, label: 'Name', type: 'string' }] }),
    )
    const image = { id: C_RING, type: CT_IMAGE, enabled: true, fields: { [F_IMAGE_BYTES]: FAKE_PNG_HASHES[0] } }
    const name = { id: C_NAME, type: CT_NAME, enabled: true, fields: { [F_NAME]: 'ring' } }
    writeFileSync(
      join(folders.model, 'state.json'),
      JSON.stringify({ entities: [], assets: [{ id: A_RING, enabled: true, components: [image, name] }] }),
    )
    // The file changed while no construct ran: the first scan sends its bytes.
    writeFileSync(
      join(folders.model, 'asset-files.json'),
      JSON.stringify({ files: [{ path: 'assets/ring.png', asset: A_RING, component: C_RING, field: F_IMAGE_BYTES }] }),
    )
    writeFileSync(join(folders.model, 'assets', 'ring.png'), FAKE_PNGS[1])
    return folders
  }

  const postError = (origin: string, body: string) =>
    fetch(`${guide?.workbench.pageUrl ?? ''}@wishem/session/errors`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body,
    })
  const sessionFiles = (folder: string) => (existsSync(folder) ? readdirSync(folder) : [])
  const linesOf = (file: string): SessionLine[] =>
    readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => {
        const parsed = parseSessionLine(line)
        if (parsed === undefined) {
          throw new Error(`not a line of the session log: ${line}`)
        }
        return parsed
      })

  it('writes one line for each action, and none for the start', { timeout: TEST_MS }, async () => {
    const folders = makeFolders()
    const sessions = join(root, 'sessions')
    const scans: { store: string; submitted: number }[] = []
    const waiters = new Set<() => void>()
    const notify = () => {
      for (const waiter of [...waiters]) {
        waiter()
      }
    }
    const until = (check: () => boolean, what: string, ms: number) =>
      within(
        new Promise<void>((resolve) => {
          const test = () => {
            if (check()) {
              waiters.delete(test)
              resolve()
            }
          }
          waiters.add(test)
          test()
        }),
        ms,
        what,
      ).finally(() => {
        waiters.clear()
      })

    const fake = await within(startFakeImageService({ key: KEY, port: 0, images: 'sequence' }), START_MS, 'the service')
    service = fake
    const started = await within(
      startGuide(folders, {
        sessions,
        agent: createScriptedAdapter({ calls: [SPARE_TYPE], reply: 'Done.' }),
        onAssetScan: (store, scan) => {
          scans.push({ store, submitted: scan.submitted.length })
          notify()
        },
      }),
      START_MS,
      'the start of the workbench',
    )
    guide = started
    const hub = started.workbench.hub

    // The first scan of each store ends. The scan of the product sends the new bytes of the file.
    await until(
      () => scans.some((scan) => scan.store === 'store') && scans.some((scan) => scan.store === 'product'),
      'the first scans',
      SCAN_MS,
    )
    expect(scans.find((scan) => scan.store === 'product')?.submitted).toBeGreaterThan(0)
    const [file = ''] = sessionFiles(sessions)
    expect(sessionFiles(sessions)).toHaveLength(1)
    const path = join(sessions, file)
    expect(linesOf(path)).toEqual([
      { kind: 'session-start', session: file.replace('.jsonl', ''), at: expect.any(String) as unknown, version: 1 },
    ])

    const page = await started.connect(started.pageLink, PAGE)
    page.link.ports[`${PAGE}-watch`].subscribe(notify)
    const actions = () => linesOf(path).slice(1)
    const untilLines = (count: number, what: string, ms = LINE_MS) => until(() => actions().length >= count, what, ms)

    // A hand swap of the asset file after the first scan.
    const scansBefore = scans.length
    const temporary = join(folders.model, 'assets', '.ring.png.part')
    writeFileSync(temporary, FAKE_PNGS[2])
    renameSync(temporary, join(folders.model, 'assets', 'ring.png'))
    await until(() => scans.length > scansBefore, 'the scan of the swap', SWAP_MS)
    await untilLines(2, 'the lines of the hand swap')
    expect(actions()).toEqual([
      {
        kind: 'asset-change',
        seq: expect.any(Number) as unknown,
        asset: A_RING,
        input: 'product/set-field',
        by: 'storage',
        at: expect.any(String) as unknown,
      },
      {
        kind: 'picture',
        seq: expect.any(Number) as unknown,
        store: 'product',
        asset: A_RING,
        hash: hashOf(FAKE_PNGS[2]),
        by: 'storage',
        at: expect.any(String) as unknown,
      },
    ])

    // The tools and the generator.
    const session = started.workbench.tools.openSession(newWishId())
    const tools = new Client({ name: 'session-guide', version: '1.0.0' })
    clients.push(tools)
    await tools.connect(
      new StreamableHTTPClientTransport(new URL(session.url), {
        requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
      }),
    )
    const address = `${fake.url}${FAKE_IMAGE_PATH}`
    const calls = JSON.parse(
      readFileSync(join(FIXTURE, 'calls.json'), 'utf8').replaceAll(FAKE_SERVICE, address),
    ) as ToolCall[]
    const results: Results = new Map()
    const send = (tool: string, args: Record<string, unknown>) =>
      within(tools.callTool({ name: tool, arguments: args }), CALL_MS, `the call of ${tool}`)
    for (const [index, call] of calls.entries()) {
      const result = await send(call.tool, resolveArguments(call.arguments, index + 1, results))
      expect(result.isError ?? false, `${call.tool}: ${JSON.stringify(result.content)}`).toBe(false)
      results.set(index + 1, result.structuredContent)
    }
    const reloaded = (name: string) =>
      started.lines.some(
        (line) => /the scripts are loaded again \(version \d+\)/.test(line) && new RegExp(`\\b${name}\\b`).test(line),
      )
    await started.until(() => reloaded('Generator') && reloaded('Latest'), 'the reload lines', RELOAD_MS)
    // The calls of the agent give no line.
    expect(actions()).toHaveLength(2)

    // One image of the agent: a call of `putImage` and then an asset in the product with its hash.
    const kept = await send('putImage', {
      target: 'product',
      pixels: { palette: { '.': 'transparent', a: '#5b6068' }, rows: ['.a', 'a.'], scale: 1 },
    })
    expect(kept.isError ?? false, JSON.stringify(kept.content)).toBe(false)
    const keptHash = (kept.structuredContent as { hash: string }).hash
    const placed = await send('addAsset', {
      target: 'product',
      components: [{ type: CT_IMAGE, fields: { [F_IMAGE_BYTES]: keptHash } }],
    })
    expect(placed.isError ?? false, JSON.stringify(placed.content)).toBe(false)
    await untilLines(4, 'the lines of the image of the agent')
    expect(actions().slice(2)).toEqual([
      { kind: 'image-call', wish: session.wish, tool: 'putImage', hash: keptHash, at: expect.any(String) as unknown },
      {
        kind: 'picture',
        seq: expect.any(Number) as unknown,
        store: 'product',
        asset: expect.any(String) as unknown,
        hash: keptHash,
        by: 'agent',
        wish: session.wish,
        at: expect.any(String) as unknown,
      },
    ])

    const idsOf = (call: number) => results.get(call) as { componentType: string; fields: string[] }
    const [F_LATEST_IMAGES = ''] = idsOf(4).fields
    const [F_PROMPT_SETTING = '', , , , , F_BATCH = '', , , F_OUTPUTS = '', F_PICKED = ''] = idsOf(5).fields
    const [L = ''] = (results.get(9) as { components: string[] }).components
    const [G = ''] = (results.get(10) as { components: string[] }).components
    const storeOf = () => page.output.read().store as Model
    const productOf = () => page.output.read().product as Model
    const entryOf = (component: string) => (page.output.read().tasks as Partial<TasksPart>)[component]
    const fieldsOf = (component: string) =>
      storeOf()
        .entities.flatMap((entity) => entity.components)
        .find((item) => item.id === component)?.fields ?? {}
    const outputs = () => (fieldsOf(G)[F_OUTPUTS] ?? []) as string[]
    const endsWith = (end: string) => started.lines.filter((line) => line.endsWith(end)).length
    const setField = async (component: string, field: string, value: FieldValue) => {
      const sent = await page.input.submit(storeInputs().setField({ component, field, value }))
      expect(sent).toMatchObject({ ok: true })
    }
    const generate = (runs: number) =>
      within(
        (async () => {
          const sent = await page.input.submit({ type: 'update/send', payload: { component: G, name: 'generate' } })
          expect(sent).toMatchObject({ ok: true })
          const seq = sent.ok ? sent.seq : -1
          await started.until(
            () =>
              entryOf(G)?.seq === seq &&
              entryOf(G)?.status !== 'working' &&
              endsWith(`the task generate of ${G} ended`) === runs &&
              entryOf(L)?.status !== 'working' &&
              endsWith(`the task changed of ${L} ended`) === runs,
            'the end of generate and of Latest',
            TASK_UNTIL_MS,
          )
        })(),
        TASK_MS,
        'generate',
      )

    // One wish. The scripted agent adds a component type.
    const wish = newWishId()
    const wished = await page.input.submit(agentInputs.wish({ wish, text: 'make a fox' }))
    expect(wished).toMatchObject({ ok: true })
    const wishEntry = (): WishEntry | undefined =>
      (page.output.read().agent as AgentPart).wishes.find((entry) => entry.wish === wish)
    await started.until(() => wishEntry()?.status === 'done', 'the end of the wish', LINE_MS)

    // A generation of 2 images, and a second generation of 1 image.
    await setField(G, F_BATCH, 2)
    await generate(1)
    expect(outputs()).toHaveLength(2)
    await setField(G, F_BATCH, 1)
    await setField(G, F_PROMPT_SETTING, 'a small blue fox')
    await generate(2)
    expect(outputs()).toHaveLength(3)

    // An import of the bytes of the swapped file, a rename, a select of the first candidate, and an undo.
    const imported = await page.input.submit({
      type: 'product/add-asset',
      payload: {
        asset: {
          id: A_IMPORTED,
          components: [{ id: C_IMPORTED, type: CT_IMAGE, fields: { [F_IMAGE_BYTES]: hashOf(FAKE_PNGS[2]) } }],
        },
      },
    })
    expect(imported).toMatchObject({ ok: true })
    const renamed = await page.input.submit(storeInputs('product').setAssetName({ asset: A_RING, name: 'Ring' }))
    expect(renamed).toMatchObject({ ok: true })
    const [first = ''] = outputs()
    await setField(G, F_PICKED, first)
    await started.until(() => entryOf(L)?.status !== 'working', 'the end of Latest', TASK_UNTIL_MS)
    const undone = await page.input.submit(agentInputs.undo({ wish }))
    expect(undone, JSON.stringify(undone)).toMatchObject({ ok: true })
    await untilLines(19, 'the lines of the actions')

    const any = expect.any(Number) as unknown
    const seqOf = (kind: string) => (actions().find((line) => line.kind === kind) as { seq?: number } | undefined)?.seq
    const hash = (n: number) => hashOf(FAKE_PNGS[n])
    const fromTask = { kind: 'picture', store: 'product', by: 'task', from: expect.any(String) as unknown }
    expect(actions().map(({ at, ...line }) => (typeof at === 'string' ? line : undefined))).toMatchObject([
      { kind: 'asset-change', seq: any, asset: A_RING, input: 'product/set-field', by: 'storage' },
      { kind: 'picture', store: 'product', asset: A_RING, hash: hash(2), by: 'storage' },
      { kind: 'image-call', wish: session.wish, tool: 'putImage', hash: keptHash },
      { kind: 'picture', store: 'product', hash: keptHash, by: 'agent', wish: session.wish },
      { kind: 'wish', seq: seqOf('wish'), wish },
      { kind: 'generation', seq: any, generator: G, images: 2 },
      { kind: 'picture', store: 'workbench', by: 'task' },
      { kind: 'picture', store: 'workbench', by: 'task' },
      { kind: 'asset-change', input: 'tasks/result', by: 'task' },
      fromTask,
      { kind: 'regeneration', seq: any, generator: G, images: 1 },
      { kind: 'picture', store: 'workbench', by: 'task' },
      { kind: 'asset-change', input: 'tasks/result', by: 'task' },
      fromTask,
      { kind: 'import', seq: any, asset: A_IMPORTED },
      { kind: 'picture', store: 'product', asset: A_IMPORTED, hash: hash(2), by: 'page' },
      { kind: 'asset-change', seq: any, asset: A_RING, input: 'product/set-asset-name', by: 'page' },
      { kind: 'select', seq: any, asset: first },
      { kind: 'undo', seq: any },
    ])
    expect(actions().every((line) => typeof (line as { at?: unknown }).at === 'string')).toBe(true)

    // The record of the hub has no time.
    for (const input of hub.record()) {
      expect(Object.keys(input).sort()).toEqual(['payload', 'seq', 'source', 'type'])
    }
  })

  it('writes no folder with no sessions option', { timeout: SHORT_TEST_MS }, async () => {
    const folders = makeFolders()
    guide = await within(
      startGuide(folders, { agent: createScriptedAdapter({ calls: [], reply: 'Done.' }) }),
      START_MS,
      'the start',
    )
    expect(guide.lines.filter((line) => line.includes('session log'))).toEqual([])
    expect(filesUnder(root).filter((file) => file.endsWith('.jsonl'))).toEqual([])
    expect(existsSync(join(root, 'sessions'))).toBe(false)
    // The route of the shown errors is not served.
    const origin = new URL(guide.workbench.pageUrl).origin
    const answer = await within(postError(origin, '{"text":"No log."}'), CALL_MS, 'the post')
    expect(answer.status).toBe(404)
  })

  it('adds one error line for a post to the route of the shown errors', { timeout: SHORT_TEST_MS }, async () => {
    const folders = makeFolders()
    const sessions = join(root, 'sessions')
    guide = await within(
      startGuide(folders, { sessions, agent: createScriptedAdapter({ calls: [], reply: 'Done.' }) }),
      START_MS,
      'the start',
    )
    const files = sessionFiles(sessions)
    expect(files).toHaveLength(1)
    const path = join(sessions, files[0])
    const origin = new URL(guide.workbench.pageUrl).origin
    const refused = await within(postError('http://other.example', '{"text":"Foreign."}'), CALL_MS, 'the refused post')
    expect(refused.status).toBe(403)
    const answer = await within(postError(origin, '{"text":"The asset is not added."}'), CALL_MS, 'the post')
    expect(answer.status).toBe(204)
    expect(linesOf(path).filter((line) => line.kind === 'error')).toEqual([
      { kind: 'error', text: 'The asset is not added.', at: expect.any(String) as unknown },
    ])
  })

  it.skipIf(process.getuid?.() === 0)(
    'prints one line for a sessions folder that is read-only, and the page loads',
    { timeout: SHORT_TEST_MS },
    async () => {
      const folders = makeFolders()
      const sessions = join(root, 'sessions')
      mkdirSync(sessions)
      chmodSync(sessions, 0o500)
      guide = await within(
        startGuide(folders, { sessions, agent: createScriptedAdapter({ calls: [], reply: 'Done.' }) }),
        START_MS,
        'the start',
      )
      expect(guide.lines.filter((line) => line.includes('session log'))).toEqual([
        expect.stringMatching(READ_ONLY_LINE) as unknown,
      ])
      const page = await within(fetch(guide.workbench.pageUrl), CALL_MS, 'the page')
      expect(page.status).toBe(200)
      expect(readdirSync(sessions)).toEqual([])
    },
  )
})
