// @vitest-environment node
/**
 * Step 4 of the test guide of the change 1655 (and step 3 of the change 1591): a real workbench undoes and redoes the
 * last change that no wish made. A saved image, a code file, a field of the page, and an added entity go back to the
 * old content through `changes/undo` and forward through `changes/redo`. The construct `play` follows both.
 * Limits: start 20 s (expected 4 s), connect 10 s, each tool call 10 s, each wait 10 s (under 3 s), close 15 s.
 * The timeout of each test is 120 s.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { changesInputs, newWishId, type ChangesPart } from '@thrashplay/wishem-agent'
import { codeInputs, storeInputs, type Model } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel, type RemoteLink } from '@thrashplay/wishem-hub'
import { cpSync } from 'node:fs'
import { startWorkbench, type Workbench } from '../scripts/start.js'
import { RING2 } from './test/start-bytes-guide.js'
import {
  countOf,
  drive,
  makeGuideFolders,
  read,
  removeGuideFolders,
  startGuide,
  untilNoProcess,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')

const START_LIMIT_MS = 20_000
const STEP_LIMIT_MS = 10_000
const CLOSE_LIMIT_MS = 15_000
const HOOK_MS = 30_000
const TEST_LIMIT_MS = 120_000

const PAGE = 'page-0123456789abcdef-input'
const CODE_PAGE = 'page-fedcba9876543210-input'
const NOTE = 'views/Note.tsx'
const NOTE_FIRST = 'export const Note = () => null\n'
const NOTE_SECOND = 'export const Note = () => "second"\n'

const COLOR_COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const FIRST_COLOR = '#1d4ed8'
const SECOND_COLOR = '#b91c1c'

const RED = { palette: { '.': 'transparent', a: '#cc2222' }, rows: ['.a.', 'a.a', '.a.'] }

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

const until = (check: () => boolean, what: string) =>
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
          clearInterval(timer)
          resolve()
        }
      }
      const timer = setInterval(test, 25)
      test()
    }),
    STEP_LIMIT_MS,
    what,
  )

interface State {
  entities: { id: string; components: { id: string; fields: Record<string, unknown> }[] }[]
  assets?: { id: string; components: { fields: Record<string, unknown> }[] }[]
}

describe('the test guide: the undo of the last change in a real workbench', () => {
  let folder = ''
  let model = ''
  let views = ''
  const closers: (() => Promise<void> | void)[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-change-undo-'))
    model = join(folder, 'model')
    views = join(folder, 'views')
    cpSync(baseModel, model, { recursive: true })
    mkdirSync(join(views), { recursive: true })
    writeFileSync(join(views, 'Note.tsx'), NOTE_FIRST)
  })

  afterEach(async () => {
    try {
      for (const close of closers.splice(0).reverse()) {
        await close()
      }
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  }, HOOK_MS)

  const stateOf = () => JSON.parse(readFileSync(join(model, 'state.json'), 'utf8')) as State

  const start = async () => {
    const workbench: Workbench = await within(
      startWorkbench({
        model,
        views,
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: () => undefined,
      }),
      START_LIMIT_MS,
      'the start of the workbench',
    )
    let closed = false
    closers.push(async () => {
      if (!closed) {
        closed = true
        await within(workbench.close(), CLOSE_LIMIT_MS, 'the close of the workbench')
      }
    })
    const session = workbench.tools.openSession(newWishId())
    const client = new Client({ name: 'change-undo-guide', version: '1.0.0' })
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
      expect(result.isError).not.toBe(true)
      return result.structuredContent as Record<string, unknown>
    }
    const link: RemoteLink = await within(
      webSocketChannel(new WebSocket(workbench.linkUrl)).then((channel) =>
        openLink(channel, [{ id: PAGE, kind: 'input' }]),
      ),
      STEP_LIMIT_MS,
      'the link of the page',
    )
    closers.push(() => {
      link.close()
    })
    const port = link.ports[PAGE]
    const changes = () => port.read().changes as ChangesPart
    const submit = async (input: Parameters<typeof port.submit>[0]) => {
      const result = await within(port.submit(input), STEP_LIMIT_MS, `the input ${input.type}`)
      expect(result).toMatchObject({ ok: true })
      return result as { ok: true; seq: number }
    }
    /**
     * Waits for the report of the last change, then sends the undo of it and waits for `done` and for `next`.
     */
    const undoLast = async () => {
      await until(() => changes().last !== undefined, 'the report of the last change')
      const last = changes().last
      const sent = await submit(changesInputs.undo(last?.seq as number))
      await until(
        () => changes().action?.seq === sent.seq && changes().action?.status === 'done',
        'the done of the undo',
      )
      expect(changes().action).toMatchObject({ kind: 'undo', step: last?.seq, status: 'done' })
      await until(() => changes().next?.seq === changes().action?.rewind, 'the next step after the undo')
      return last
    }
    /**
     * Waits for `next`, then sends the redo of it and waits for `done` and for the next step to change.
     */
    const redoNext = async () => {
      await until(() => changes().next !== undefined, 'the report of the next step')
      const next = changes().next
      const sent = await submit(changesInputs.redo(next?.seq as number))
      await until(
        () => changes().action?.seq === sent.seq && changes().action?.status === 'done',
        'the done of the redo',
      )
      expect(changes().action).toMatchObject({ kind: 'redo', step: next?.seq, status: 'done' })
      await until(() => changes().next?.seq !== next?.seq, 'the next step after the redo')
      return next
    }
    return { workbench, call, port, submit, undoLast, redoNext, changes, hub: workbench.hub }
  }

  const addCounter = async (call: Awaited<ReturnType<typeof start>>['call'], initial = 10) => {
    const type = await call('addComponentType', {
      target: 'workbench',
      label: 'Counter',
      fields: [{ label: 'x', type: 'number' }],
    })
    const typeId = type.componentType as string
    const field = (type.fields as string[])[0]
    const entity = await call('addEntity', {
      target: 'workbench',
      components: [{ type: typeId, fields: { [field]: initial } }],
    })
    return { entity: entity.entity as string, component: (entity.components as string[])[0], field, typeId }
  }

  it(
    'undoes an image that a different program saved over gem.png, with two assets of the hash',
    { timeout: TEST_LIMIT_MS },
    async () => {
      const started = await start()
      const type = await started.call('addComponentType', {
        target: 'workbench',
        label: 'Image',
        fields: [{ label: 'image', type: 'bytes', accept: ['image/png'] }],
      })
      const imageField = (type.fields as string[])[0]
      const put = await started.call('putImage', { target: 'workbench', name: 'gem', pixels: RED })
      const red = put.hash as string
      for (let index = 0; index < 2; index += 1) {
        await started.call('addAsset', {
          target: 'workbench',
          components: [{ type: type.componentType as string, fields: { [imageField]: red } }],
        })
      }
      const gem = join(model, 'assets', 'gem.png')
      const holders = () => (stateOf().assets ?? []).map((asset) => asset.components[0]?.fields[imageField])
      await until(() => existsSync(gem) && holders().length === 2 && holders().every((hash) => hash === red), 'the gem')
      const redBytes = readFileSync(gem)
      const green = Buffer.from(RING2, 'base64')
      expect(green.equals(redBytes)).toBe(false)

      const temporary = join(model, 'assets', '.save-gem.png')
      writeFileSync(temporary, green)
      renameSync(temporary, gem)
      // The other asset has its own file, so it keeps the red hash.
      await until(() => holders().length === 2 && holders()[0] !== red, 'the save in state.json')
      expect(holders()[1]).toBe(red)
      expect(readFileSync(join(model, 'assets', 'gem-2.png'))).toEqual(redBytes)

      await started.undoLast()
      await until(() => readFileSync(gem).equals(redBytes), 'the red bytes in gem.png')
      await until(() => holders().every((hash) => hash === red), 'the red hash of both assets')
      const replaced = readdirSync(join(model, '.wishem', 'replaced'), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => readFileSync(join(entry.parentPath, entry.name)))
      expect(replaced.some((bytes) => bytes.equals(green))).toBe(true)
    },
  )

  it('undoes a code file that a page source saved through code/set-files', { timeout: TEST_LIMIT_MS }, async () => {
    const started = await start()
    const note = join(views, 'Note.tsx')
    const code = started.hub.attach({ id: CODE_PAGE, kind: 'input' })
    closers.push(() => {
      code.close()
    })
    const saved = await within(
      code.submit(codeInputs('code').setFiles({ [NOTE]: NOTE_SECOND })),
      STEP_LIMIT_MS,
      'the save of the code file',
    )
    expect(saved).toMatchObject({ ok: true })
    await until(() => readFileSync(note, 'utf8') === NOTE_SECOND, 'the second text in the file')

    await started.undoLast()
    await until(() => readFileSync(note, 'utf8') === NOTE_FIRST, 'the first text in the file')
  })

  it('undoes and redoes a field that a page source set', { timeout: TEST_LIMIT_MS }, async () => {
    const started = await start()
    const { entity, component, field } = await addCounter(started.call)
    const value = () =>
      stateOf()
        .entities.find((item) => item.id === entity)
        ?.components.find((item) => item.id === component)?.fields[field]
    await until(() => value() === 10, 'the first value in state.json')

    await started.submit(storeInputs('store').setField({ component, field, value: 20 }))
    await until(() => value() === 20, 'the second value in state.json')

    await started.undoLast()
    await until(() => value() === 10, 'the first value after the undo')
    await started.redoNext()
    await until(() => value() === 20, 'the second value after the redo')
  })

  it('undoes and redoes three changes of a page source, one press at a time', { timeout: TEST_LIMIT_MS }, async () => {
    const started = await start()
    const { entity, component, field } = await addCounter(started.call, 0)
    const value = () =>
      stateOf()
        .entities.find((item) => item.id === entity)
        ?.components.find((item) => item.id === component)?.fields[field]
    await until(() => value() === 0, 'the start value in state.json')

    for (const next of [10, 20, 30]) {
      await started.submit(storeInputs('store').setField({ component, field, value: next }))
      await until(() => value() === next, `the value ${String(next)} in state.json`)
    }
    for (const expected of [20, 10, 0]) {
      await started.undoLast()
      await until(() => value() === expected, `the value ${String(expected)} after an undo`)
    }
    for (const expected of [10, 20, 30]) {
      await started.redoNext()
      await until(() => value() === expected, `the value ${String(expected)} after a redo`)
    }
    await until(() => started.changes().next === undefined, 'no next step after the last redo')
  })

  it('undoes and redoes an entity that a page source added', { timeout: TEST_LIMIT_MS }, async () => {
    const started = await start()
    const { typeId, field } = await addCounter(started.call)
    const id = `e_${randomUUID()}`
    const has = () => stateOf().entities.some((item) => item.id === id)
    await started.submit(
      storeInputs('store').addEntity({
        id,
        components: [{ id: `c_${randomUUID()}`, type: typeId, enabled: true, fields: { [field]: 5 } }],
      }),
    )
    await until(has, 'the new entity in state.json')

    await started.undoLast()
    await until(() => !has(), 'no new entity after the undo')
    await started.redoNext()
    await until(has, 'the new entity after the redo')
  })
})

describe('the test guide: undo and redo with a product and a code save', () => {
  let folders: GuideFolders
  let guide: Guide | undefined

  beforeEach(() => {
    folders = makeGuideFolders()
  })

  afterEach(async () => {
    try {
      await within(guide?.close() ?? Promise.resolve(), CLOSE_LIMIT_MS, 'the close of the workbench')
    } finally {
      guide = undefined
      const left = await untilNoProcess(folders.root)
      removeGuideFolders(folders)
      expect(left).toEqual([])
    }
  }, HOOK_MS)

  const startProduct = async () => {
    const pending = startGuide(folders)
    try {
      guide = await within(pending, START_LIMIT_MS, 'the start of the workbench')
    } catch (error) {
      // A start that ends late still has to close.
      guide = await pending.catch(() => undefined)
      throw error
    }
    return guide
  }

  const waitFor = (started: Guide, check: () => boolean, what: string) => started.until(check, what, STEP_LIMIT_MS)

  it('undoes and redoes a field while the construct play runs', { timeout: TEST_LIMIT_MS }, async () => {
    const started = await startProduct()
    const driven = await within(drive(started), STEP_LIMIT_MS, 'the start of play')
    const colorIn = (model: Model) =>
      model.entities.flatMap((entity) => entity.components).find((item) => item.id === COLOR_COMPONENT)?.fields[
        COLOR_FIELD
      ]
    const inPlay = () => colorIn(driven.play.output.read().store as Model)
    const inProduct = () => colorIn(driven.workbench.output.read().product as Model)
    const inFile = () => (read(join(folders.model, 'state.json')).includes(SECOND_COLOR) ? SECOND_COLOR : FIRST_COLOR)
    const changes = () => driven.workbench.output.read().changes as ChangesPart
    const press = async (kind: 'undo' | 'redo') => {
      await waitFor(
        started,
        () => (kind === 'undo' ? changes().last : changes().next) !== undefined,
        `the step of the ${kind}`,
      )
      const step = kind === 'undo' ? changes().last : changes().next
      const lastBefore = changes().last
      const input = kind === 'undo' ? changesInputs.undo(step?.seq as number) : changesInputs.redo(step?.seq as number)
      const sent = await within(driven.workbench.input.submit(input), STEP_LIMIT_MS, `the input ${kind}`)
      expect(sent).toMatchObject({ ok: true })
      await waitFor(
        started,
        () => changes().action?.seq === (sent as { seq: number }).seq && changes().action?.status === 'done',
        `the done of the ${kind}`,
      )
      await waitFor(
        started,
        () =>
          kind === 'undo' ?
            changes().next?.seq === changes().action?.rewind
          : changes().last?.seq !== lastBefore?.seq && changes().next?.seq !== step?.seq,
        `the report after the ${kind}`,
      )
    }
    expect(inPlay()).toBe(FIRST_COLOR)

    const sent = await within(
      driven.workbench.input.submit({
        type: 'product/set-field',
        payload: { component: COLOR_COMPONENT, field: COLOR_FIELD, value: SECOND_COLOR },
      }),
      STEP_LIMIT_MS,
      'the change of the color',
    )
    expect(sent).toMatchObject({ ok: true })
    await waitFor(started, () => inPlay() === SECOND_COLOR, 'the second color in play')

    await press('undo')
    await waitFor(started, () => inPlay() === FIRST_COLOR, 'the first color in play after the undo')
    await waitFor(started, () => inFile() === FIRST_COLOR, 'the first color in state.json after the undo')
    await press('redo')
    await waitFor(started, () => inPlay() === SECOND_COLOR, 'the second color in play after the redo')
    await waitFor(started, () => inFile() === SECOND_COLOR, 'the second color in state.json after the redo')

    // The time of the run does not go back.
    expect(await driven.advance()).toBe(1)
    const count = countOf(driven.play)
    await press('undo')
    await waitFor(started, () => inProduct() === FIRST_COLOR, 'the first color in the product after the undo')
    expect(countOf(driven.play)).toBe(count)
    await press('redo')
    await waitFor(started, () => inProduct() === SECOND_COLOR, 'the second color in the product after the redo')
    expect(countOf(driven.play)).toBe(count)
    expect(await driven.advance()).toBe(1)
  })

  it('undoes and redoes a code save through the route of the page', { timeout: TEST_LIMIT_MS }, async () => {
    const started = await startProduct()
    const file = join(folders.scripts, 'Count.ts')
    const base = read(file)
    const code = `${base}\n// saved by the route\n`
    const page = new URL(started.workbench.pageUrl)
    const answer = await within(
      fetch(`${page.origin}/@wishem/code/save`, {
        method: 'POST',
        headers: { Origin: page.origin, 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: 'product', path: 'scripts/Count.ts', code, base }),
      }),
      STEP_LIMIT_MS,
      'the save',
    )
    expect(answer.status).toBe(200)
    await waitFor(started, () => read(file) === code, 'the saved text')

    const client = await started.connect(started.pageLink, 'undo-guide')
    const changes = () => client.output.read().changes as ChangesPart
    await waitFor(started, () => changes().last !== undefined, 'the report of the save')
    const last = changes().last
    expect(last?.label).toBe('save scripts/Count.ts')
    expect(await client.input.submit(changesInputs.undo(last?.seq as number))).toMatchObject({ ok: true })
    await waitFor(started, () => changes().action?.status === 'done', 'the done of the undo')
    await waitFor(started, () => read(file) === base, 'the text before the save')

    await waitFor(started, () => changes().next !== undefined, 'the next step')
    expect(await client.input.submit(changesInputs.redo(changes().next?.seq as number))).toMatchObject({ ok: true })
    await waitFor(
      started,
      () => changes().action?.kind === 'redo' && changes().action?.status === 'done',
      'the done of the redo',
    )
    await waitFor(started, () => read(file) === code, 'the saved text after the redo')
  })
})
