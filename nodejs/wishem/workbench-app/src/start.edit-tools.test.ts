// @vitest-environment node
// The tool editView of the start script changes one part of a view of the base workbench, and keeps a hand edit.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import type { Construct } from '@thrashplay/wishem-host-nodejs'
import { startWorkbench } from '../scripts/start.js'

const hostModule = vi.hoisted(() => ({ startConstruct: vi.fn() }))

vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  hostModule.startConstruct.mockImplementation(actual.startConstruct)
  return { ...actual, startConstruct: hostModule.startConstruct }
})

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const appBarViews = join(import.meta.dirname, 'views')
const START_LIMIT_MS = 16000
const STEP_LIMIT_MS = 16000

const CODE =
  "import type { Props } from './AppBar.view.gen.js'\n\nconst AppBarView = ({ title }: Props) => <p>{title}</p>\n\nexport default AppBarView\n"

const within = <T>(promise: Promise<T>, ms: number, what: string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

describe('editView through the tool server of the start script', () => {
  let folder = ''
  const closers: (() => Promise<void> | void)[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-write-tools-'))
    cpSync(baseModel, join(folder, 'model'), { recursive: true })
    mkdirSync(join(folder, 'views'))
    for (const name of ['AppBar.tsx', 'AppBar.view.json', 'AppBar.view.gen.ts']) {
      cpSync(join(appBarViews, name), join(folder, 'views', name))
    }
  })

  afterEach(async () => {
    for (const close of closers.splice(0).reverse()) {
      await close()
    }
    rmSync(folder, { recursive: true, force: true })
  })

  const startWith = async (options: { writeViews?: boolean }) => {
    const workbench = await within(
      startWorkbench({
        model: join(folder, 'model'),
        views: join(folder, 'views'),
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: () => undefined,
        ...options,
      }),
      START_LIMIT_MS,
      'the start of the workbench',
    )
    closers.push(() => workbench.close())
    const construct = (await hostModule.startConstruct.mock.results.at(-1)?.value) as Construct
    const wish = newWishId()
    const session = workbench.tools.openSession(wish)
    const client = new Client({ name: 'test', version: '1.0.0' })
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
    const call = (name: string, args: Record<string, unknown>) =>
      within(client.callTool({ name, arguments: args }), STEP_LIMIT_MS, `the call of ${name}`)
    return { construct, wish, call }
  }

  it('editView changes one part of a view, and keeps a hand edit', { timeout: 60000 }, async () => {
    const { construct, wish, call } = await startWith({})
    const file = join(folder, 'views', 'AppBar.tsx')
    writeFileSync(file, `${CODE}// hand edit\n`)
    await vi.waitFor(
      async () => {
        const read = await call('readView', { target: 'workbench', name: 'AppBar' })
        expect(JSON.stringify(read.content)).toContain('// hand edit')
      },
      { timeout: STEP_LIMIT_MS, interval: 200 },
    )

    const result = await call('editView', {
      target: 'workbench',
      name: 'AppBar',
      edits: [
        { old: '<p>', new: '<h1>' },
        { old: '</p>', new: '</h1>' },
      ],
    })

    expect(result.isError).not.toBe(true)
    expect(result.structuredContent).toMatchObject({ ok: true })
    await vi.waitFor(
      () => {
        const code = readFileSync(file, 'utf8')
        expect(code).toContain('// hand edit')
        expect(code).toContain('<h1>{title}</h1>')
      },
      { timeout: STEP_LIMIT_MS, interval: 200 },
    )
    expect(construct.hub.record().filter((input) => input.source === wish)).toHaveLength(1)
  })

  it('editView refuses a view that the state does not have', { timeout: 60000 }, async () => {
    const { construct, wish, call } = await startWith({})
    const records = construct.hub.record().length

    const result = await call('editView', {
      target: 'workbench',
      name: 'Missing',
      edits: [{ old: '<p>', new: '<h1>' }],
    })

    expect(result.isError).toBe(true)
    expect(JSON.stringify(result.content)).toContain(
      'The view Missing has no code in the state, so it was not changed. Use writeView for a new view.',
    )
    expect(construct.hub.record().length).toBe(records)
    expect(construct.hub.record().filter((input) => input.source === wish)).toEqual([])
  })
})
