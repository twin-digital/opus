// @vitest-environment node
// Steps 1 to 6 of the test guide of the change 973: a list of images through `startWorkbench`, the tool server, and a
// link client. The workbench starts the script process of the fixture scripts.
// Limits: start 15 s, connect 5 s, tool call 5 s, wait for a file 5 s, rewind 5 s, close 10 s.
// The expected time of each step is less than 1 second. The timeout of each test is the sum of its limits plus 20 %.
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { storeInputs, type ImageItem, type Model } from '@thrashplay/wishem-core'
import { hubInputs, openLink, webSocketChannel, type RecordedInput, type RemoteLink } from '@thrashplay/wishem-hub'
import { startWorkbench, type Workbench } from '../scripts/start.js'
import { H1, H2 } from './test/start-bytes-guide.js'

const wishem = join(import.meta.dirname, '..', '..')
const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'image-list')

const START_LIMIT_MS = 15_000
const STEP_LIMIT_MS = 5_000
const CLOSE_LIMIT_MS = 10_000
const HOOK_MS = 30_000

const FIRST = 'a_1fffffff-0000-4000-8000-000000000001'
const SECOND = 'a_2fffffff-0000-4000-8000-000000000002'
const STILL_COMPONENT = 'c_5fffffff-0000-4000-8000-000000000005'
const SNAP_ENTITY = 'e_6fffffff-0000-4000-8000-0000000000e6'
const SNAP = 'c_6fffffff-0000-4000-8000-000000000006'
const SELECT_ENTITY = 'e_7fffffff-0000-4000-8000-0000000000e7'
const SELECT = 'c_7fffffff-0000-4000-8000-000000000007'
const IMAGES = 'fld_d4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f7a'
const TARGET = 'fld_e5f6a7b8-c9d0-4e1f-8a2b-3c4d5e6f7a8b'
const PIXELS = { palette: { a: '#336699', b: '#cc9933' }, rows: ['ab', 'ba'] }
const NO_HASH = `sha256-${'0'.repeat(64)}`

/**
 * Rejects when the promise does not settle in `ms`.
 */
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

type Fields = Record<string, unknown>

interface State {
  entities: { id: string; components: { id: string; fields: Fields }[] }[]
  assets: { id: string; components: { id: string; fields: Fields }[] }[]
}

/**
 * The IDs of the processes that hold `text` in their command line.
 */
const processesOf = (text: string): number[] =>
  spawnSync('pgrep', ['-f', text], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((line) => line !== '')
    .map(Number)

describe('the test guide of a list of images', () => {
  let folder = ''
  let model = ''
  let product = ''
  let scripts = ''
  const closers: (() => Promise<void> | void)[] = []
  const lines: string[] = []
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of [...listeners]) {
      listener()
    }
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-image-list-guide-'))
    model = join(folder, 'model')
    product = join(folder, 'product')
    scripts = join(folder, 'scripts')
    cpSync(join(wishem, 'workbench', 'model'), model, { recursive: true })
    cpSync(join(fixture, 'model'), model, { recursive: true })
    cpSync(join(wishem, 'sample-product', 'model'), product, { recursive: true })
    cpSync(join(fixture, 'scripts'), scripts, { recursive: true })
    lines.length = 0
  })

  // The hook closes each workbench, client, and link. No process of the folder stays.
  afterEach(async () => {
    try {
      for (const close of closers.splice(0).reverse()) {
        await close()
      }
      // The assertion of the result reports a passed time limit.
      await vi
        .waitFor(
          () => {
            if (processesOf(folder).length > 0) {
              throw new Error('not yet')
            }
          },
          { timeout: STEP_LIMIT_MS, interval: 50 },
        )
        .catch(() => undefined)
      expect(processesOf(folder)).toEqual([])
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  }, HOOK_MS)

  /**
   * Resolves when `check` holds: now, after each write of the storage, and after each event of a link.
   */
  const eventually = (check: () => boolean, what: string, ms = STEP_LIMIT_MS) =>
    within(
      new Promise<void>((resolve) => {
        const test = () => {
          let held = false
          try {
            held = check()
          } catch {
            // A file is not there yet.
          }
          if (held) {
            listeners.delete(test)
            resolve()
          }
        }
        listeners.add(test)
        test()
      }),
      ms,
      what,
    ).finally(() => {
      listeners.clear()
    })

  const startAll = async () => {
    let writes = 0
    const workbench: Workbench = await within(
      startWorkbench({
        model,
        product,
        scripts,
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: (line) => {
          lines.push(line)
        },
        onAssetWrite: (store) => {
          if (store === 'store') {
            writes += 1
          }
        },
        onStorageIdle: notify,
      }),
      START_LIMIT_MS,
      'the start of the workbench',
    )
    let closed = false
    const close = async () => {
      if (!closed) {
        closed = true
        await within(workbench.close(), CLOSE_LIMIT_MS, 'the close of the workbench')
      }
    }
    closers.push(close)
    const session = workbench.tools.openSession(newWishId())
    const client = new Client({ name: 'image-list-guide', version: '1.0.0' })
    await within(
      client.connect(
        new StreamableHTTPClientTransport(new URL(session.url), {
          requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
        }),
      ),
      STEP_LIMIT_MS,
      'the connect of the client',
    )
    closers.push(() => client.close())
    const call = async (tool: string, args: Record<string, unknown>) => {
      const result = await within(
        client.callTool({ name: tool, arguments: args }),
        STEP_LIMIT_MS,
        `the call of ${tool}`,
      )
      const content = result.content as { type: string; text?: string }[]
      return {
        isError: result.isError === true,
        text: content.map((part) => part.text ?? '').join('\n'),
        structured: result.structuredContent as Record<string, unknown>,
      }
    }
    const link: RemoteLink = await within(
      webSocketChannel(new WebSocket(workbench.linkUrl)).then((channel) =>
        openLink(channel, [{ id: 'guide', kind: 'input' }]),
      ),
      STEP_LIMIT_MS,
      'the link of the guide',
    )
    closers.push(() => {
      link.close()
    })
    const port = link.ports.guide
    const applied: RecordedInput[] = []
    port.subscribe((event) => {
      if (event.type === 'applied') {
        applied.push(event.input)
      }
      notify()
    })
    const submit = (input: Parameters<typeof port.submit>[0]) =>
      within(port.submit(input), STEP_LIMIT_MS, `the submit of ${input.type}`) as Promise<{
        ok: boolean
        problems?: { message?: string }[]
      }>
    const storePart = () => port.read().store as Model
    const bytesPart = () => port.read().bytes as Record<string, unknown>
    return { workbench, call, port, applied, submit, storePart, bytesPart, close, writes: () => writes }
  }

  type Started = Awaited<ReturnType<typeof startAll>>

  const stateText = () => readFileSync(join(model, 'state.json'), 'utf8')
  const stateOf = () => JSON.parse(stateText()) as State
  const fieldsInFile = (component: string) =>
    stateOf()
      .entities.flatMap((entity) => entity.components)
      .find((item) => item.id === component)?.fields
  const imagesInFile = (component: string) => fieldsInFile(component)?.[IMAGES] as ImageItem[] | undefined
  const imagesInPart = (started: Started, component: string) =>
    started
      .storePart()
      .entities.flatMap((entity) => entity.components)
      .find((item) => item.id === component)?.fields[IMAGES] as ImageItem[] | undefined
  const blobOf = (hash: string) => join(model, '.wishem', 'blobs', hash)
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  /**
   * Writes `state.json` with the image of the first item of `snap` set to `hash`.
   */
  const editImage = (hash: string) => {
    const state = stateOf()
    const items = state.entities.flatMap((entity) => entity.components).find((item) => item.id === SNAP)?.fields[IMAGES]
    ;(items as ImageItem[] as { image: string }[])[0].image = hash
    writeFileSync(join(model, 'state.json'), `${JSON.stringify(state, null, 2)}\n`)
  }
  const setImages = (started: Started, value: unknown) =>
    started.call('setField', { target: 'workbench', component: SNAP, field: IMAGES, value })

  /**
   * Step 1 and step 2: the start, `putImage`, and a `setField` with one item.
   */
  const stepTwo = async (started: Started) => {
    const assetsBefore = readdirSync(join(model, 'assets')).sort()
    const filesBefore = readFileSync(join(model, 'asset-files.json'), 'utf8')
    const put = await started.call('putImage', { target: 'workbench', name: 'third', pixels: PIXELS })
    expect(put.isError).toBe(false)
    const hash3 = put.structured.hash as string
    expect(hash3).toMatch(/^sha256-[0-9a-f]{64}$/)
    expect([H1, H2]).not.toContain(hash3)
    await eventually(() => existsSync(blobOf(hash3)), 'the blob of the third image')
    expect(readFileSync(blobOf(hash3)).subarray(1, 4).toString()).toBe('PNG')
    expect(readdirSync(join(model, 'assets')).sort()).toEqual(assetsBefore)
    const before = started.applied.filter((input) => input.type === 'store/set-field').length
    const notes = { changed: 3 }
    const set = await setImages(started, [{ image: hash3, candidate: FIRST, notes }])
    expect(set.isError).toBe(false)
    const item = { image: hash3, candidate: FIRST, notes }
    await eventually(() => same(imagesInFile(SNAP), [item]), 'the item in state.json')
    expect(started.applied.filter((input) => input.type === 'store/set-field')).toHaveLength(before + 1)
    expect(readdirSync(join(model, 'assets')).sort()).toEqual(assetsBefore)
    expect(readFileSync(join(model, 'asset-files.json'), 'utf8')).toBe(filesBefore)
    return { hash3, item }
  }

  // Sum: start 15, connect 5, link 5, 1 file wait 5. Timeout: 30 s plus 20 %.
  it('step 1: a start with the images of the items', { timeout: 36_000 }, async () => {
    const started = await startAll()
    const items = (component: string) => imagesInPart(started, component)
    expect(items(SNAP)).toHaveLength(2)
    expect(items(SELECT)).toHaveLength(1)
    expect(Object.keys(started.bytesPart()).sort()).toEqual([H1, H2].sort())
    expect(lines.filter((line) => line.includes('snap'))).toEqual([])
    expect(lines.filter((line) => /warn/i.test(line))).toEqual([])
    expect(started.storePart().entities.map((entity) => entity.id)).toContain(SNAP_ENTITY)
    expect(started.storePart().entities.map((entity) => entity.id)).toContain(SELECT_ENTITY)
  })

  // The sum and the timeout are those of step 1.
  it('step 1: the images of the items alone give the entries of their hashes', { timeout: 36_000 }, async () => {
    // No `bytes` value names H1 or H2, and only the byte files hold their bytes.
    const state = stateOf()
    const assetComponents = state.assets.flatMap((asset) => asset.components)
    const still = state.entities.flatMap((entity) => entity.components).filter((item) => item.id === STILL_COMPONENT)
    for (const component of [...assetComponents, ...still]) {
      component.fields = {}
    }
    writeFileSync(join(model, 'state.json'), `${JSON.stringify(state, null, 2)}\n`)
    mkdirSync(join(model, 'bytes'))
    renameSync(join(model, 'assets', 'first.png'), join(model, 'bytes', `${H1}.png`))
    renameSync(join(model, 'assets', 'second.png'), join(model, 'bytes', `${H2}.png`))
    rmSync(join(model, 'asset-files.json'))
    const started = await startAll()
    expect(Object.keys(started.bytesPart()).sort()).toEqual([H1, H2].sort())
    expect(lines.filter((line) => /warn/i.test(line))).toEqual([])
  })

  // Sum: step 1 (30), 2 calls 10, 2 file waits 10. Timeout: 50 s plus 20 %.
  it('step 2: putImage keeps the blob, and setField sets the items', { timeout: 60_000 }, async () => {
    const started = await startAll()
    const { hash3 } = await stepTwo(started)
    expect(imagesInPart(started, SNAP)?.map((item) => item.image)).toEqual([hash3])
    expect(Object.keys(started.bytesPart())).toContain(hash3)
  })

  // Sum: step 2 (50), 4 calls 20, 1 submit 5. Timeout: 75 s plus 20 %.
  it('step 3: setField refuses a wrong item, and removeAsset refuses a used asset', { timeout: 90_000 }, async () => {
    const started = await startAll()
    await stepTwo(started)
    const inputs = started.applied.length
    const text = stateText()
    const wrongHash = await setImages(started, [{ image: NO_HASH, notes: {} }])
    expect(wrongHash.isError).toBe(true)
    expect(wrongHash.text).toContain(NO_HASH)
    const noNotes = await setImages(started, [{ image: H1 }])
    expect(noNotes.isError).toBe(true)
    expect(noNotes.text).toContain('setField')
    // The schema of the tool refuses the item first, so the link gives it to the store.
    const stored = await started.submit(
      storeInputs().setField({ component: SNAP, field: IMAGES, value: [{ image: H1 }] as unknown as ImageItem[] }),
    )
    expect(stored.ok).toBe(false)
    expect(JSON.stringify(stored.problems)).toContain('has no \\"notes\\" object')
    const wrongCandidate = await setImages(started, [{ image: H1, candidate: SELECT_ENTITY, notes: {} }])
    expect(wrongCandidate.isError).toBe(true)
    expect(wrongCandidate.text).toContain('a_')
    expect(started.applied).toHaveLength(inputs)
    expect(stateText()).toBe(text)
    const removed = await started.call('removeAsset', { target: 'workbench', asset: FIRST })
    expect(removed.isError).toBe(true)
    expect(removed.text).toContain(SNAP_ENTITY.slice(0, 10))
    expect(removed.text).toContain('images')
    expect(removed.text).toMatch(/\b0\b/)
    expect(started.applied).toHaveLength(inputs)
    expect(stateText()).toBe(text)
  })

  // Sum: step 2 (50), submit 5, wait 5, rewind 5, 2 waits 10. Timeout: 75 s plus 20 %.
  it(
    'step 4: a handler writes the list through a reference, and a rewind restores it',
    { timeout: 90_000 },
    async () => {
      const started = await startAll()
      const { hash3, item } = await stepTwo(started)
      const original = [{ image: H2, candidate: SECOND, notes: {} }]
      expect(imagesInPart(started, SELECT)).toEqual(original)
      const sent = await started.submit({ type: 'update/send', payload: { component: SNAP, name: 'push' } })
      expect(sent.ok).toBe(true)
      await eventually(() => same(imagesInPart(started, SELECT), [item]), 'the list of select in the part')
      await eventually(() => same(imagesInFile(SELECT), [item]), 'the list of select in state.json')
      expect(imagesInPart(started, SELECT)?.[0]?.image).toBe(hash3)
      const input = started.applied.find((applied) => applied.type === 'update/send')
      expect(input).toBeDefined()
      const rewound = await started.submit(hubInputs.rewind((input?.seq ?? 0) - 1))
      expect(rewound.ok).toBe(true)
      await eventually(() => same(imagesInPart(started, SELECT), original), 'the list of select after the rewind')
      await eventually(() => same(imagesInFile(SELECT), original), 'state.json after the rewind')
    },
  )

  // Sum: step 2 (50), 2 calls 10, 1 submit 5. Timeout: 65 s plus 20 %.
  it('step 5: a target without the field is a warning, and a send is rejected', { timeout: 78_000 }, async () => {
    const started = await startAll()
    await stepTwo(started)
    const set = await started.call('setField', {
      target: 'workbench',
      component: SNAP,
      field: TARGET,
      value: STILL_COMPONENT,
    })
    expect(set.isError).toBe(false)
    const queried = await started.call('query', { target: 'workbench' })
    expect(queried.isError).toBe(false)
    expect(JSON.stringify(queried.structured.warnings)).toContain('\\"images\\" of the type \\"image-list\\"')
    await eventually(() => fieldsInFile(SNAP)?.[TARGET] === STILL_COMPONENT, 'the target in state.json')
    const store = JSON.stringify(started.storePart())
    const sent = await started.submit({ type: 'update/send', payload: { component: SNAP, name: 'push' } })
    expect(sent.ok).toBe(false)
    const problem = JSON.stringify(sent)
    expect(problem).toContain('The script Step cannot write through the reference \\"target\\"')
    expect(problem).toContain(
      `the component ${STILL_COMPONENT} of the type \\"Still\\" has no field \\"images\\" of the type \\"image-list\\".`,
    )
    expect(JSON.stringify(started.storePart())).toBe(store)
  })

  // Sum: 3 starts 45, 3 closes 30, step 2 without a start (20), link 15, 8 waits 40. Timeout: 150 s plus 20 %.
  it('step 6: a restart, an edit of state.json, and a missing blob', { timeout: 180_000 }, async () => {
    const first = await startAll()
    const { hash3 } = await stepTwo(first)
    const bytes3 = readFileSync(blobOf(hash3))
    await first.close()

    // A restart reads the hash of the item from `.wishem/blobs/`.
    const second = await startAll()
    expect(Object.keys(second.bytesPart())).toContain(hash3)
    const response = await within(
      fetch(`${second.workbench.pageUrl}bytes/${hash3}`, { signal: AbortSignal.timeout(STEP_LIMIT_MS) }),
      STEP_LIMIT_MS,
      'the bytes of the third image',
    )
    expect(response.status).toBe(200)
    expect(Buffer.from(await response.arrayBuffer()).equals(bytes3)).toBe(true)
    await second.close()

    // An edit of the file while the workbench is stopped.
    editImage(H2)
    const third = await startAll()
    expect(imagesInPart(third, SNAP)?.[0]?.image).toBe(H2)

    // An edit of the file while the workbench runs: the restart held no entry for the hash.
    const from = third.applied.length
    editImage(hash3)
    await eventually(
      () => third.applied.slice(from).some((input) => input.type === 'store/replace-model'),
      'the replace of the model',
    )
    const types = third.applied.slice(from).map((input) => input.type)
    const add = types.findIndex((type) => type === 'bytes/add')
    expect(add).toBeGreaterThanOrEqual(0)
    expect(add).toBeLessThan(types.indexOf('store/replace-model'))
    expect(JSON.stringify(third.applied[from + add]?.payload)).toContain(hash3)
    await third.close()

    // A missing blob and byte file: a warning, no entry, and an accepted write of another field.
    renameSync(blobOf(hash3), join(folder, 'moved-blob'))
    renameSync(join(model, 'bytes', `${hash3}.png`), join(folder, 'moved-byte-file'))
    lines.length = 0
    const fourth = await startAll()
    const warning = lines.filter((line) => line.includes(hash3) && line.includes('wishem: warning in'))
    expect(warning).toHaveLength(1)
    expect(warning[0]).toContain(`wishem: warning in ${join(model, 'state.json')}: `)
    expect(warning[0]).toContain(SNAP_ENTITY)
    expect(warning[0]).toContain('for the field "images"')
    expect(warning[0]).toContain('at the index 0')
    expect(Object.keys(fourth.bytesPart())).not.toContain(hash3)
    await eventually(() => fourth.writes() > 0, 'the first write job')
    // The value differs from the stored one, so the setField changes the store and starts a write job.
    expect(fieldsInFile(SNAP)?.[TARGET]).not.toBe(STILL_COMPONENT)
    const set = await fourth.call('setField', {
      target: 'workbench',
      component: SNAP,
      field: TARGET,
      value: STILL_COMPONENT,
    })
    expect(set.isError).toBe(false)
    await eventually(() => fieldsInFile(SNAP)?.[TARGET] === STILL_COMPONENT, 'the target in state.json')
    const notWritten = `the hidden store has no bytes for ${hash3}, so its byte file is not written`
    expect(lines.filter((line) => line.includes(notWritten))).toHaveLength(1)
  })
})
