import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCode, createStore } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { CodeCheckError } from '../check/checker.js'
import type { CodeCheck, CodeChecker } from '../check/checker.js'
import { NESTED, TIME2, UNION } from '../check/limit-cases.js'
import { codeSubsystems, connect, sampleProductModel, startFixture, toolContext, wishemPath } from '../test-support.js'
import type { Connection, Fixture } from '../test-support.js'
import { newWishId } from '../wish-id.js'
import { checkScript, checkView } from './check-code.js'

const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const RATE_FIELD = 'fld_0b7c6a54-1d2e-4f30-8a49-5c6d7e8f9a01'
const SCRIPTS = wishemPath('sample-product/scripts')
const VIEWS = wishemPath('sample-product/views/react')
const WB_SCRIPTS = wishemPath('workbench/scripts')
const WB_VIEWS = wishemPath('workbench-app/src/views')
const WB_IMPORT_ROOT = wishemPath('workbench-app/src')
const TEST_TIMEOUT = 60_000

const FOLDERS = {
  workbench: { views: WB_VIEWS, viewsImportRoot: WB_IMPORT_ROOT, scripts: WB_SCRIPTS },
  product: { views: VIEWS, scripts: SCRIPTS },
}

const workbenchModel = async (): Promise<Model> => {
  const folder = wishemPath('workbench/model/')
  const definition = JSON.parse(
    await readFile(join(folder, 'definitions', 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json'), 'utf8'),
  ) as unknown
  return { assets: [], definitions: [definition], entities: [] } as Model
}

const HEAD = "import type { Handlers } from './Color.script.gen.js'\n"
const WRONG = `${HEAD}export default { 'time/advance': () => ({ color: 1 }) } satisfies Handlers\n`

let fixture: Fixture | undefined
const connections: Connection[] = []
const dirs: string[] = []
const hubs: Hub[] = []

afterEach(async () => {
  for (const connection of connections.splice(0)) {
    await connection.close()
  }
  await fixture?.stop()
  fixture = undefined
  for (const hub of hubs.splice(0)) {
    hub.stop()
  }
  for (const dir of dirs.splice(0)) {
    await rm(dir, { recursive: true, force: true })
  }
})

const start = async (options: Parameters<typeof startFixture>[0] = {}) => {
  fixture = await startFixture({
    model: await workbenchModel(),
    product: await sampleProductModel(),
    folders: FOLDERS,
    ...options,
  })
  return fixture
}

const open = async (f: Fixture) => {
  const session = f.server.openSession(newWishId())
  const connection = await connect(session)
  connections.push(connection)
  return { session, connection }
}

type Called = Awaited<ReturnType<Connection['client']['callTool']>>

const call = (connection: Connection, name: string, args: Record<string, unknown>): Promise<Called> =>
  connection.client.callTool({ name, arguments: args })

const textOf = (result: Called): string => (result.content as { type: string; text: string }[])[0]?.text ?? ''

const snapshot = async (folder: string): Promise<Record<string, string>> => {
  const result: Record<string, string> = {}
  for (const name of (await readdir(folder)).sort()) {
    result[name] = await readFile(join(folder, name), 'utf8').catch(() => '')
  }
  return result
}

describe('checkScript through the transport', () => {
  it(
    'passes the code of Color.ts, sends no input, and changes no file',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      const before = await snapshot(SCRIPTS)
      const code = await readFile(join(SCRIPTS, 'Color.ts'), 'utf8')
      const result = await call(connection, 'checkScript', { target: 'product', name: 'Color', code })
      expect(result.isError).not.toBe(true)
      expect(result.structuredContent).toMatchObject({
        passes: true,
        problems: [],
        more: 0,
        warnings: [],
        props: { color: COLOR_FIELD },
      })
      expect(typeof (result.structuredContent as { types: unknown }).types).toBe('string')
      expect(f.hub.record()).toEqual([])
      expect(await snapshot(SCRIPTS)).toEqual(before)
    },
    TEST_TIMEOUT,
  )

  it(
    'passes the code of the script AppBar of the workbench',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      const code = await readFile(join(WB_SCRIPTS, 'AppBar.ts'), 'utf8')
      const result = await call(connection, 'checkScript', { target: 'workbench', name: 'AppBar', code })
      expect(result.structuredContent).toMatchObject({ passes: true, problems: [] })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives a problem with the file, the line, and TS2322 for a wrong type, with isError false',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      const result = await call(connection, 'checkScript', { target: 'product', name: 'Color', code: WRONG })
      expect(result.isError).not.toBe(true)
      const value = result.structuredContent as { passes: boolean; problems: Record<string, unknown>[] }
      expect(value.passes).toBe(false)
      expect(value.problems[0]).toMatchObject({ file: 'Color.ts', line: 2, code: 'TS2322' })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives 50 problems and more 10 for 60 type errors',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      const lines = Array.from(
        { length: 60 },
        (_, index) => `export const a${String(index)}: string = ${String(index)}`,
      )
      const code = `${HEAD}${lines.join('\n')}\nexport default { 'time/advance': () => ({ color: '#fff' }) } satisfies Handlers\n`
      const result = await call(connection, 'checkScript', { target: 'product', name: 'Color', code })
      const value = result.structuredContent as { problems: unknown[]; more: number; passes: boolean }
      expect(value.passes).toBe(false)
      expect(value.problems).toHaveLength(50)
      expect(value.more).toBe(10)
    },
    TEST_TIMEOUT,
  )

  it(
    'checks a new script with the argument sidecar',
    async () => {
      const dir = await mkdtemp(join(tmpdir(), 'wishem-check-code-'))
      dirs.push(dir)
      const f = await start({ folders: { product: { scripts: dir } } })
      const { connection } = await open(f)
      const code =
        "import type { Handlers } from './Flicker.script.gen.js'\nexport default { 'time/advance': () => ({ color: '#fff' }) } satisfies Handlers\n"
      const result = await call(connection, 'checkScript', {
        target: 'product',
        name: 'Flicker',
        code,
        sidecar: { componentType: COLOR },
      })
      expect(result.isError).not.toBe(true)
      expect(result.structuredContent).toMatchObject({ passes: true, props: { color: COLOR_FIELD } })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives an error result for a new script with no sidecar',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      const result = await call(connection, 'checkScript', { target: 'product', name: 'Flicker', code: 'export {}\n' })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toBe(
        'The script Flicker has no sidecar. Give the argument sidecar with the ID of its component type.',
      )
    },
    TEST_TIMEOUT,
  )

  it(
    'uses the argument sidecar and not the file when both exist',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      const code = `${HEAD}export default { 'time/advance': () => ({ rate: 1 }) } satisfies Handlers\n`
      const result = await call(connection, 'checkScript', {
        target: 'product',
        name: 'Color',
        code,
        sidecar: { componentType: COLOR, props: { color: COLOR_FIELD } },
      })
      expect(result.structuredContent).toMatchObject({ passes: false })
    },
    TEST_TIMEOUT,
  )

  it(
    'uses the definitions of the model at the time of the call',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      const code = `${HEAD}export default { 'time/advance': () => ({ rate: 1 }) } satisfies Handlers\n`
      const sidecar = { componentType: COLOR, props: { color: COLOR_FIELD, rate: RATE_FIELD } }
      const added = await call(connection, 'addField', {
        target: 'product',
        componentType: COLOR,
        label: 'rate',
        type: 'number',
      })
      expect(added.isError).not.toBe(true)
      const newField = (added.structuredContent as { field: string }).field
      const result = await call(connection, 'checkScript', {
        target: 'product',
        name: 'Color',
        code,
        sidecar: { componentType: COLOR, props: { color: COLOR_FIELD, rate: newField } },
      })
      expect(result.structuredContent).toMatchObject({ passes: true })
      expect(sidecar.props.rate).toBe(RATE_FIELD)
    },
    TEST_TIMEOUT,
  )
})

describe('checkView through the transport', () => {
  it(
    'passes the views ClearColor, Count, and Sprite of the sample product',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      for (const name of ['ClearColor', 'Count', 'Sprite']) {
        const code = await readFile(join(VIEWS, `${name}.tsx`), 'utf8')
        const result = await call(connection, 'checkView', { target: 'product', name, code })
        expect(result.isError, name).not.toBe(true)
        expect(result.structuredContent, name).toMatchObject({ passes: true, problems: [] })
      }
    },
    TEST_TIMEOUT,
  )

  it(
    'passes the view AppBar of the workbench, which imports a component of the page',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      const code = await readFile(join(WB_VIEWS, 'AppBar.tsx'), 'utf8')
      const result = await call(connection, 'checkView', { target: 'workbench', name: 'AppBar', code })
      expect(result.structuredContent).toMatchObject({ passes: true, problems: [] })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the error result of readView for a name with a path',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      const result = await call(connection, 'checkView', { target: 'product', name: '../secret', code: 'export {}' })
      const read = await call(connection, 'readView', { target: 'product', name: '../secret' })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toBe(textOf(read))
    },
    TEST_TIMEOUT,
  )

  it(
    'gives an error result for a new view with no sidecar',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      const result = await call(connection, 'checkView', { target: 'product', name: 'Flicker', code: 'export {}\n' })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toBe(
        'The view Flicker has no sidecar. Give the argument sidecar with the ID of its component type.',
      )
    },
    TEST_TIMEOUT,
  )
})

describe('the argument errors', () => {
  it(
    'gives an error result for a missing code, a wrong target, and a sidecar with no componentType',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      for (const args of [
        { target: 'product', name: 'Color' },
        { target: 'game', name: 'Color', code: 'export {}' },
        { target: 'product', name: 'Color', code: 'export {}', sidecar: { props: {} } },
        { target: 'product', name: 'Color', code: 'export {}', sidecar: { componentType: COLOR, props: { a: 1 } } },
      ]) {
        const result = await call(connection, 'checkScript', args).catch((error: unknown) => error)
        const failed = result instanceof Error || (result as Called).isError === true
        expect(failed, JSON.stringify(args)).toBe(true)
      }
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the error result of the target for no product and for no folder',
    async () => {
      const f = await start({ product: undefined, folders: { workbench: { views: WB_VIEWS } } })
      const { connection } = await open(f)
      const noProduct = await call(connection, 'checkScript', { target: 'product', name: 'Color', code: 'export {}' })
      expect(textOf(noProduct)).toBe('The workbench has no product.')
      const noFolder = await call(connection, 'checkScript', { target: 'workbench', name: 'AppBar', code: 'export {}' })
      expect(noFolder.isError).toBe(true)
      expect(textOf(noFolder)).toBe('The workbench has no scripts folder.')
    },
    TEST_TIMEOUT,
  )
})

describe('the limits through the transport', () => {
  it('gives the error result of the time limit, and the next check gives its result', async () => {
    const f = await start({ checker: { timeoutMs: 20_000 } })
    const { connection } = await open(f)
    const slow = await call(connection, 'checkScript', { target: 'product', name: 'Color', code: UNION })
    expect(slow.isError).toBe(true)
    expect(textOf(slow)).toMatch(/^The check did not end in 20 seconds, so it was stopped\./)
    const code = await readFile(join(SCRIPTS, 'Color.ts'), 'utf8')
    const next = await call(connection, 'checkScript', { target: 'product', name: 'Color', code })
    expect(next.structuredContent).toMatchObject({ passes: true })
  }, 90_000)

  it(
    'gives the error result of the memory limit',
    async () => {
      const f = await start({ checker: { memoryMb: 128, timeoutMs: 20_000 } })
      const { connection } = await open(f)
      const result = await call(connection, 'checkScript', { target: 'product', name: 'Color', code: TIME2 })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toMatch(/^The check needed more than 128 MB of JavaScript heap, so it was stopped\./)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the error result of the code size, and no process starts',
    async () => {
      const started: number[] = []
      const f = await start({ checker: { onStarted: (pid) => started.push(pid) } })
      const { connection } = await open(f)
      const result = await call(connection, 'checkScript', {
        target: 'product',
        name: 'Color',
        code: 'x'.repeat(262_145),
      })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toBe('The code has 262145 bytes. The limit is 262144 bytes.')
      expect(started).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the error result of the code size before the error of a missing sidecar',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      const result = await call(connection, 'checkScript', {
        target: 'product',
        name: 'Flicker',
        code: 'x'.repeat(262_145),
      })
      expect(textOf(result)).toBe('The code has 262145 bytes. The limit is 262144 bytes.')
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the error result of the sidecar file size',
    async () => {
      const dir = await mkdtemp(join(tmpdir(), 'wishem-check-code-'))
      dirs.push(dir)
      await mkdir(join(dir, 'scripts'))
      await writeFile(join(dir, 'scripts', 'Big.ts'), 'export {}\n')
      await writeFile(join(dir, 'scripts', 'Big.script.json'), ' '.repeat(65_537))
      const f = await start({ folders: { product: { scripts: join(dir, 'scripts') } } })
      const { connection } = await open(f)
      const result = await call(connection, 'checkScript', { target: 'product', name: 'Big', code: 'export {}\n' })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toBe('The file Big.script.json has more than 65536 bytes.')
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the error result of the fault of TypeScript',
    async () => {
      const f = await start()
      const { connection } = await open(f)
      const result = await call(connection, 'checkScript', { target: 'product', name: 'Color', code: NESTED })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toMatch(/^The check failed: /)
    },
    TEST_TIMEOUT,
  )
})

describe('an end during a check', () => {
  it(
    'gives The wish session is closed. when the session closes at the event started',
    async () => {
      let closeSession: () => void = () => undefined
      const f = await start({
        checker: {
          onStarted: () => {
            closeSession()
          },
        },
      })
      const { session, connection } = await open(f)
      closeSession = () => void session.close()
      const code = await readFile(join(SCRIPTS, 'Color.ts'), 'utf8')
      const result = await call(connection, 'checkScript', { target: 'product', name: 'Color', code })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toBe('The wish session is closed.')
      expect(f.hub.record()).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'ends the call with an error and the process before the end of server.close() at the event started',
    async () => {
      const exits: number[] = []
      let closing: Promise<void> | undefined
      let stop: () => Promise<void> = () => Promise.resolve()
      const started: number[] = []
      const f = await start({
        checker: {
          onStarted: (pid) => {
            started.push(pid)
            closing = stop()
          },
          onExit: (pid) => {
            exits.push(pid)
          },
        },
      })
      stop = () => f.server.close()
      const { connection } = await open(f)
      const code = await readFile(join(SCRIPTS, 'Color.ts'), 'utf8')
      const result = await call(connection, 'checkScript', { target: 'product', name: 'Color', code }).catch(
        (error: unknown) => error,
      )
      expect(closing).toBeDefined()
      await closing
      expect(started).toHaveLength(1)
      expect(exits).toEqual(started)
      const failed = result instanceof Error || (result as Called).isError === true
      expect(failed).toBe(true)
    },
    TEST_TIMEOUT,
  )
})

const fakeChecker = (error: Error | CodeCheck): CodeChecker => ({
  checkCode: () => (error instanceof Error ? Promise.reject(error) : Promise.resolve(error)),
  checkHelper: () => (error instanceof Error ? Promise.reject(error) : Promise.resolve(error)),
  resolvePackage: () => Promise.resolve([]),
  close: () => Promise.resolve(),
})

const contextWith = async (checker: CodeChecker) => {
  const hub = createHub({
    subsystems: [
      createStore({ model: await workbenchModel() }),
      createStore({ id: 'product', model: await sampleProductModel() }),
      ...codeSubsystems(FOLDERS),
    ],
  })
  hub.start()
  hubs.push(hub)
  return { ...toolContext(hub, FOLDERS), checker }
}

describe('the error result of each CodeCheckError', () => {
  it.each(['time', 'memory', 'size', 'files', 'busy', 'closed', 'failed'] as const)(
    'gives the message of the reason %s',
    async (reason) => {
      const context = await contextWith(fakeChecker(new CodeCheckError(reason, `Message ${reason}.`)))
      const args = { target: 'product', name: 'Color', code: 'export {}\n' } as const
      expect(await checkScript(context, args)).toEqual({ ok: false, text: `Message ${reason}.` })
      expect(await checkView(context, { ...args, name: 'Count' })).toEqual({ ok: false, text: `Message ${reason}.` })
    },
  )

  it('rethrows an error that is not a CodeCheckError', async () => {
    const context = await contextWith(fakeChecker(new Error('boom')))
    await expect(checkScript(context, { target: 'product', name: 'Color', code: 'export {}\n' })).rejects.toThrow(
      'boom',
    )
  })

  it('gives The wish session is closed. after a check when the session is closed', async () => {
    const context = await contextWith(fakeChecker({ problems: [], more: 0, warnings: [] }))
    const closed = { ...context, isOpen: () => false }
    expect(await checkScript(closed, { target: 'product', name: 'Color', code: 'export {}\n' })).toEqual({
      ok: false,
      text: 'The wish session is closed.',
    })
  })

  it('gives passes: true for a check with no problem', async () => {
    const context = await contextWith(fakeChecker({ problems: [], more: 0, warnings: ['w'] }))
    expect(await checkScript(context, { target: 'product', name: 'Color', code: 'export {}\n' })).toEqual({
      ok: true,
      value: { passes: true, problems: [], more: 0, warnings: ['w'] },
    })
  })
})

describe('checkScript and checkView against the code part', () => {
  const PASSES: CodeCheck = { problems: [], more: 0, warnings: [] }

  const recording = (): { checker: CodeChecker; calls: Parameters<CodeChecker['checkCode']>[] } => {
    const calls: Parameters<CodeChecker['checkCode']>[] = []
    return {
      calls,
      checker: {
        checkCode: (...args) => {
          calls.push(args)
          return Promise.resolve(PASSES)
        },
        checkHelper: () => Promise.resolve(PASSES),
        resolvePackage: () => Promise.resolve([]),
        close: () => Promise.resolve(),
      },
    }
  }

  const withPart = async (
    files: Record<string, string> | undefined,
    checker: CodeChecker,
    folders: Parameters<typeof toolContext>[1] = FOLDERS,
  ) => {
    const hub = createHub({
      subsystems: [
        createStore({ model: await workbenchModel() }),
        createStore({ id: 'product', model: await sampleProductModel() }),
        ...(files === undefined ?
          []
        : [createCode({ id: 'code', files: {} }), createCode({ id: 'product-code', files })]),
      ],
    })
    hub.start()
    hubs.push(hub)
    return { ...toolContext(hub, folders), checker }
  }

  it('uses the sidecar of the part when there is no argument sidecar, also when the disk has no such file', async () => {
    const { checker, calls } = recording()
    const text = JSON.stringify({ componentType: COLOR, props: { color: COLOR_FIELD } })
    const context = await withPart({ 'scripts/Hold.script.json': text, 'scripts/Hold.ts': 'export {}\n' }, checker)
    const result = await checkScript(context, { target: 'product', name: 'Hold', code: 'export {}\n' })
    expect(result.ok).toBe(true)
    expect(calls[0]?.[3]).toBe(text)
  })

  it('uses the sidecar of the argument, with the other keys of the sidecar of the part', async () => {
    const { checker, calls } = recording()
    const text = JSON.stringify({ componentType: 'old', props: { a: 'b' }, wish: 'kept' })
    const context = await withPart({ 'views/Hold.view.json': text, 'views/Hold.tsx': 'export {}\n' }, checker)
    await checkView(context, {
      target: 'product',
      name: 'Hold',
      code: 'export {}\n',
      sidecar: { componentType: COLOR },
    })
    expect(JSON.parse(calls[0]?.[3] ?? '')).toEqual({ wish: 'kept', kind: 'react', componentType: COLOR })
  })

  it('gives the texts of the part to the check in place of the files of the folder', async () => {
    const { checker, calls } = recording()
    const context = await withPart(
      {
        'scripts/Color.script.json': JSON.stringify({ componentType: COLOR }),
        'scripts/helper.ts': 'export const helper = 1\n',
        'views/helper.ts': 'export const other = 1\n',
      },
      checker,
    )
    await checkScript(context, { target: 'product', name: 'Color', code: 'export {}\n' })
    expect(calls[0]?.[5]).toMatchObject({
      folder: SCRIPTS,
      texts: {
        'Color.script.json': JSON.stringify({ componentType: COLOR }),
        'helper.ts': 'export const helper = 1\n',
      },
    })
    expect(Object.keys(calls[0]?.[5].texts ?? {})).not.toContain('other.ts')
  })

  it('gives the map of the toolkit to a check of a workbench view only', async () => {
    const { checker, calls } = recording()
    const viewPackages = { '@thrashplay/wishem-ui': wishemPath('ui') }
    const folders = {
      workbench: { ...FOLDERS.workbench, viewPackages },
      product: { ...FOLDERS.product, viewPackages },
    }
    const context = await withPart({}, checker, folders)
    const sidecar = { componentType: COLOR }
    await checkView(context, { target: 'workbench', name: 'Hold', code: 'export {}\n', sidecar })
    await checkView(context, { target: 'product', name: 'Hold', code: 'export {}\n', sidecar })
    await checkScript(context, { target: 'workbench', name: 'Hold', code: 'export {}\n', sidecar })
    expect(calls.map((call) => call[5].packages)).toEqual([viewPackages, undefined, undefined])
  })

  it('gives the error of a target that keeps no code in the state, and does not check', async () => {
    const { checker, calls } = recording()
    const context = await withPart(undefined, checker)
    const text = 'The product keeps no code in the state.'
    expect(await checkScript(context, { target: 'product', name: 'Color', code: 'export {}\n' })).toEqual({
      ok: false,
      text,
    })
    expect(await checkView(context, { target: 'product', name: 'Count', code: 'export {}\n' })).toEqual({
      ok: false,
      text,
    })
    expect(calls).toEqual([])
  })

  it('gives the error of the sidecar size for a sidecar of the part that is too large', async () => {
    const { checker } = recording()
    const context = await withPart(
      { 'scripts/Big.script.json': ' '.repeat(65_537), 'scripts/Big.ts': 'export {}\n' },
      checker,
    )
    expect(await checkScript(context, { target: 'product', name: 'Big', code: 'export {}\n' })).toEqual({
      ok: false,
      text: 'The file Big.script.json has more than 65536 bytes.',
    })
  })
})

describe('checkScript with sidecar.secrets', () => {
  const FETCHER =
    "import { task } from '@thrashplay/wishem-scripts'\nimport type { Handlers } from './Fetcher.script.gen.js'\n\nexport default {\n  'time/advance': task(async (props) => ({ color: props.color })),\n} satisfies Handlers\n"

  interface Value {
    passes: boolean
    problems: { file: string; message: string }[]
    types: string
  }

  const checkFetcher = async (secrets: unknown): Promise<Value> => {
    const dir = await mkdtemp(join(tmpdir(), 'wishem-check-code-'))
    dirs.push(dir)
    const f = await start({ folders: { product: { scripts: dir } } })
    const { connection } = await open(f)
    const result = await call(connection, 'checkScript', {
      target: 'product',
      name: 'Fetcher',
      code: FETCHER,
      sidecar: { componentType: COLOR, secrets },
    })
    return result.structuredContent as Value
  }

  it(
    'passes a new script with a secret, and its types export Secrets',
    async () => {
      const value = await checkFetcher(['fake-image'])
      expect(value.passes).toBe(true)
      expect(value.types).toContain("export type Secrets = 'fake-image'")
    },
    TEST_TIMEOUT,
  )

  it.each([
    ['a name with a bad form', ['Fake_Image'], 'Fetcher.script.json: the secret name "Fake_Image" is not correct.'],
    [
      'a name two times',
      ['fake-image', 'fake-image'],
      'Fetcher.script.json: the secret "fake-image" is in the list two times',
    ],
    [
      '17 names',
      Array.from({ length: 17 }, (_, index) => `fake-key-${String(index)}`),
      'Fetcher.script.json: the entry "secrets" is not a list of 1 to 16 secret names',
    ],
  ])(
    'gives the problem of the load for Fetcher.script.json for %s',
    async (_label, secrets, text) => {
      const value = await checkFetcher(secrets)
      expect(value.passes).toBe(false)
      expect(value.problems.map((problem) => problem.file)).toContain('Fetcher.script.json')
      expect(value.problems.map((problem) => problem.message).join('\n')).toContain(text)
    },
    TEST_TIMEOUT,
  )

  const recordingChecker = () => {
    const calls: Parameters<CodeChecker['checkCode']>[] = []
    const checker: CodeChecker = {
      checkCode: (...args) => {
        calls.push(args)
        return Promise.resolve({ problems: [], more: 0, warnings: [] })
      },
      checkHelper: () => Promise.resolve({ problems: [], more: 0, warnings: [] }),
      resolvePackage: () => Promise.resolve([]),
      close: () => Promise.resolve(),
    }
    return { checker, calls }
  }

  const partContext = async (files: Record<string, string>, checker: CodeChecker) => {
    const hub = createHub({
      subsystems: [
        createStore({ model: await workbenchModel() }),
        createStore({ id: 'product', model: await sampleProductModel() }),
        createCode({ id: 'code', files: {} }),
        createCode({ id: 'product-code', files }),
      ],
    })
    hub.start()
    hubs.push(hub)
    return { ...toolContext(hub, FOLDERS), checker }
  }

  describe('against the sidecar of the state', () => {
    const state = JSON.stringify({ componentType: COLOR, props: { color: COLOR_FIELD }, secrets: ['fake-image'] })
    const files = { 'scripts/Hold.script.json': state, 'scripts/Hold.ts': 'export {}\n' }
    const sent = async (sidecar: { componentType: string; secrets?: string[] }) => {
      const { checker, calls } = recordingChecker()
      const context = await partContext(files, checker)
      await checkScript(context, { target: 'product', name: 'Hold', code: 'export {}\n', sidecar })
      return JSON.parse(calls[0]?.[3] ?? '') as Record<string, unknown>
    }

    it('keeps the secrets of the state when the argument has none', async () => {
      expect((await sent({ componentType: COLOR })).secrets).toEqual(['fake-image'])
    })

    it('sets the secrets of the argument in their order', async () => {
      expect((await sent({ componentType: COLOR, secrets: ['b-key', 'a-key'] })).secrets).toEqual(['b-key', 'a-key'])
    })

    it('declares no secret for []', async () => {
      expect(await sent({ componentType: COLOR, secrets: [] })).not.toHaveProperty('secrets')
    })
  })
})
