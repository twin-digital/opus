// @vitest-environment node
/**
 * Step 3 of the test guide of the change 1591: a real workbench undoes the last change that no wish made. A saved image,
 * a code file, and a field of the page each go back to the old content through `changes/undo`.
 * Limits: start 20 s (expected 4 s), connect 10 s, each tool call 10 s, each wait 10 s (under 3 s), close 15 s.
 * The timeout of each test is 90 s.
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
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { changesInputs, newWishId, type ChangesPart } from '@thrashplay/wishem-agent'
import { codeInputs, storeInputs } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel, type RemoteLink } from '@thrashplay/wishem-hub'
import { cpSync } from 'node:fs'
import { startWorkbench, type Workbench } from '../scripts/start.js'
import { RING2 } from './test/start-bytes-guide.js'

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')

const START_LIMIT_MS = 20_000
const STEP_LIMIT_MS = 10_000
const CLOSE_LIMIT_MS = 15_000
const HOOK_MS = 30_000
const TEST_LIMIT_MS = 90_000

const PAGE = 'page-0123456789abcdef-input'
const CODE_PAGE = 'page-fedcba9876543210-input'
const NOTE = 'views/Note.tsx'
const NOTE_FIRST = 'export const Note = () => null\n'
const NOTE_SECOND = 'export const Note = () => "second"\n'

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
     * Waits for the report of the last change, then sends the undo of it and waits for `done`.
     */
    const undoLast = async () => {
      await until(() => changes().last !== undefined, 'the report of the last change')
      const last = changes().last
      await submit(changesInputs.undo(last?.seq as number))
      await until(() => changes().undo?.status === 'done', 'the done of the undo')
      expect(changes().undo).toMatchObject({ step: last?.seq, status: 'done' })
      return last
    }
    return { workbench, call, port, submit, undoLast, hub: workbench.hub }
  }

  const addCounter = async (call: Awaited<ReturnType<typeof start>>['call']) => {
    const type = await call('addComponentType', {
      target: 'workbench',
      label: 'Counter',
      fields: [{ label: 'x', type: 'number' }],
    })
    const typeId = type.componentType as string
    const field = (type.fields as string[])[0]
    const entity = await call('addEntity', {
      target: 'workbench',
      components: [{ type: typeId, fields: { [field]: 10 } }],
    })
    return { entity: entity.entity as string, component: (entity.components as string[])[0], field }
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

  it('undoes a field that a page source set', { timeout: TEST_LIMIT_MS }, async () => {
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
  })
})
