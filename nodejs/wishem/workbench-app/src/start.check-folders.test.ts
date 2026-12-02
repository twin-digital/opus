// @vitest-environment node
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { startWorkbench } from '../scripts/start.js'
import type { WorkbenchOptions } from '../scripts/start.js'

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const baseScripts = join(import.meta.dirname, '..', '..', 'workbench', 'scripts')
const defaultViews = join(import.meta.dirname, 'views')
const START_LIMIT_MS = 20_000
const STEP_LIMIT_MS = 15_000
const TEST_TIMEOUT = 60_000

type Called = Awaited<ReturnType<Client['callTool']>>

const within = <T>(promise: Promise<T>, ms: number, what: string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

const textOf = (result: Called): string => (result.content as { type: string; text: string }[])[0]?.text ?? ''

describe('the folders of the workbench that the tool server gets', () => {
  let folder = ''
  let model = ''
  const closers: (() => Promise<void>)[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-check-folders-'))
    model = join(folder, 'model')
    cpSync(baseModel, model, { recursive: true })
  })

  afterEach(async () => {
    for (const close of closers.splice(0)) {
      await close()
    }
    rmSync(folder, { recursive: true, force: true })
  })

  const open = async (options: WorkbenchOptions) => {
    const workbench = await within(
      startWorkbench({ model, viewTypes: false, port: 0, hubPort: 0, log: () => undefined, ...options }),
      START_LIMIT_MS,
      'the start of the workbench',
    )
    closers.push(() => workbench.close())
    const session = workbench.tools.openSession(newWishId())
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
    return { workbench, call }
  }

  const scriptsCopy = () => {
    const scripts = join(folder, 'wbs')
    cpSync(baseScripts, scripts, { recursive: true })
    return scripts
  }

  it(
    'gives readScript, query, and the removal warnings the scripts of the workbench',
    { timeout: TEST_TIMEOUT },
    async () => {
      const { call } = await open({ scripts: scriptsCopy() })
      const read = await call('readScript', { target: 'workbench', name: 'AppBar' })
      expect(read.isError).not.toBe(true)
      expect(textOf(read)).toContain('AppBar.script.gen.js')
      const queried = await call('query', { target: 'workbench' })
      const types = (queried.structuredContent as { componentTypes: { label: string; scripts: { name: string }[] }[] })
        .componentTypes
      expect(types.find((type) => type.label === 'AppBar')?.scripts.map((script) => script.name)).toEqual(['AppBar'])
      const removed = await call('removeField', {
        target: 'workbench',
        componentType: 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34',
        field: 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45',
      })
      expect(removed.isError).not.toBe(true)
      expect(JSON.stringify((removed.structuredContent as { warnings?: string[] }).warnings)).toContain('AppBar')
    },
  )

  it('gives the default scripts of the base workbench when no model is given', { timeout: TEST_TIMEOUT }, async () => {
    const { call } = await open({ model: undefined })
    const read = await call('readScript', { target: 'workbench', name: 'AppBar' })
    expect(read.isError).not.toBe(true)
  })

  it('gives no scripts folder with --no-scripts', { timeout: TEST_TIMEOUT }, async () => {
    const { call } = await open({ noScripts: true })
    const result = await call('checkScript', { target: 'workbench', name: 'AppBar', code: 'export {}\n' })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toBe('The workbench has no scripts folder.')
  })

  it(
    'checks the default views, which import the page, with the source folder of the page',
    { timeout: TEST_TIMEOUT },
    async () => {
      const { call } = await open({ noScripts: true })
      const code = readFileSync(join(defaultViews, 'AppBar.tsx'), 'utf8')
      const result = await call('checkView', { target: 'workbench', name: 'AppBar', code })
      expect(result.structuredContent).toMatchObject({ passes: true, problems: [] })
    },
  )

  it('gives a views folder of a different place no import root', { timeout: TEST_TIMEOUT }, async () => {
    const views = join(folder, 'views')
    mkdirSync(views)
    cpSync(defaultViews, views, { recursive: true })
    const { call } = await open({ noScripts: true, views })
    const code = readFileSync(join(defaultViews, 'AppBar.tsx'), 'utf8')
    const result = await call('checkView', { target: 'workbench', name: 'AppBar', code })
    expect((result.structuredContent as { passes: boolean }).passes).toBe(false)
  })

  it('gives the option checker to the checker of the tool server', { timeout: TEST_TIMEOUT }, async () => {
    const started: number[] = []
    const { call } = await open({ noScripts: true, checker: { onStarted: (pid) => started.push(pid) } })
    const code = readFileSync(join(defaultViews, 'AppBar.tsx'), 'utf8')
    const result = await call('checkView', { target: 'workbench', name: 'AppBar', code })
    expect(result.isError).not.toBe(true)
    expect(started).toHaveLength(1)
  })
})
