// @vitest-environment node
import { CodeCheckError } from '@thrashplay/wishem-agent'
import type { CodeCheck, CodeChecker, CodeFiles, CodeKind } from '@thrashplay/wishem-agent'
import {
  PACKAGES_FILES_ID,
  PACKAGES_ID,
  PRODUCT_LOADER_ID,
  PRODUCT_LOAD_ID,
  attachProblemList,
  createCode,
  createModelLoad,
  createPackages,
  createProblems,
  createStore,
  codeInputs,
  holdStore,
  packagesInputs,
  storeInputs,
} from '@thrashplay/wishem-core'
import type { CodePart, ComponentTypeDefinition, Model, ProblemsPart, ProductProblem } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { PRODUCT_CODE_ID, PRODUCT_ID } from '@thrashplay/wishem-host-nodejs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CHECK_PROBLEMS_KEY,
  CHECK_RUNS_TEXT,
  startCodeCheckProblems,
  type CodeCheckProblems,
} from '../scripts/code-check-problems.ts'

const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const SCRIPTS = '/tmp/work-1642/product/scripts'
const VIEWS = '/tmp/work-1642/product/views'
const WAIT = { timeout: 5000, interval: 10 }

const definition = (label: string): ComponentTypeDefinition => ({
  id: COUNTER,
  label,
  fields: [{ id: FIELD, label: 'count', type: 'number' }],
})

const model = (label = 'Counter'): Model => ({ definitions: [definition(label)], entities: [], assets: [] })

const sidecar = `{"componentType":"${COUNTER}"}`

const FILES: CodePart = {
  'scripts/B.ts': 'b0',
  'scripts/B.script.json': sidecar,
  'scripts/A.ts': 'a0',
  'scripts/A.script.json': sidecar,
  'scripts/util.ts': 'u0',
  'views/Z.tsx': 'z0',
  'views/Z.view.json': sidecar,
  'views/V.tsx': 'v0',
  'views/V.view.json': sidecar,
  'scripts/C.ts': 'no sidecar',
  'scripts/1x.ts': 'bad name',
  'scripts/1x.script.json': sidecar,
  'scripts/a-b.ts': 'bad name',
  'scripts/a-b.script.json': sidecar,
  'tests/t.playtest.json': 't0',
}

const PASS: CodeCheck = { problems: [], more: 0, warnings: [] }

interface Held {
  kind: CodeKind
  name: string
  code: string
  sidecar: string
  definitions: readonly ComponentTypeDefinition[]
  files: CodeFiles
  isWanted: (() => boolean) | undefined
  resolve: (check: CodeCheck) => void
  reject: (error: unknown) => void
}

interface Fake {
  checker: CodeChecker
  /**
   * Each call, in order.
   */
  calls: Held[]
  /**
   * The names of the calls, as `<name>`.
   */
  names: () => string[]
  closes: () => number
  maxActive: () => number
  /**
   * Holds each later call.
   */
  hold: () => void
  /**
   * With `auto`, each call, also each held call, resolves at once with `answer(name)`.
   */
  auto: (answer?: (name: string) => CodeCheck | Error) => void
}

const makeChecker = (): Fake => {
  const calls: Held[] = []
  const pending = new Set<Held>()
  let active = 0
  let most = 0
  let closes = 0
  let answer: ((name: string) => CodeCheck | Error) | undefined
  const settle = (held: Held): void => {
    const result = answer?.(held.name) ?? PASS
    if (result instanceof Error) {
      held.reject(result)
    } else {
      held.resolve(result)
    }
  }
  const checker: CodeChecker = {
    checkCode: (kind, name, code, sidecarText, definitions, files, options) =>
      new Promise<CodeCheck>((resolve, reject) => {
        active += 1
        most = Math.max(most, active)
        const done = <T>(finish: (value: T) => void) => {
          return (value: T) => {
            if (pending.delete(held)) {
              active -= 1
            }
            finish(value)
          }
        }
        const held: Held = {
          kind,
          name,
          code,
          sidecar: sidecarText,
          definitions,
          files,
          isWanted: options?.isWanted,
          resolve: done(resolve),
          reject: done(reject),
        }
        calls.push(held)
        pending.add(held)
        if (answer !== undefined) {
          settle(held)
        }
      }),
    resolvePackage: () => Promise.resolve([]),
    close: () => {
      closes += 1
      for (const held of [...pending]) {
        held.reject(new CodeCheckError('closed', 'The tool server is closing.'))
      }
      return Promise.resolve()
    },
  }
  return {
    checker,
    calls,
    names: () => calls.map((call) => call.name),
    closes: () => closes,
    maxActive: () => most,
    hold: () => {
      answer = undefined
    },
    auto: (fn = () => PASS) => {
      answer = fn
      for (const held of [...pending]) {
        settle(held)
      }
    },
  }
}

interface Rig {
  hub: Hub
  form: Port
  fake: Fake
  source: CodeCheckProblems
  part: () => ProblemsPart
  sets: () => number
  log: string[]
}

const open: CodeCheckProblems[] = []

interface RigOptions {
  files?: CodePart
  product?: 'none' | 'held' | 'loaded'
  folders?: { scripts?: string; views?: string }
  start?: boolean
}

const rig = (options: RigOptions = {}): Rig => {
  const product = options.product ?? 'loaded'
  const store = createStore({ id: PRODUCT_ID, model: model() })
  const hub = createHub({
    subsystems: [
      ...(product === 'none' ? []
      : product === 'held' ?
        [
          createModelLoad({ store: PRODUCT_ID, loader: PRODUCT_LOADER_ID, loaded: false }),
          holdStore(store, { load: PRODUCT_LOAD_ID, loader: PRODUCT_LOADER_ID }),
        ]
      : [store]),
      createCode({ id: PRODUCT_CODE_ID, files: options.files ?? FILES }),
      createPackages({
        files: { 'workbench/package.json': null, 'product/package.json': null, 'pnpm-lock.yaml': null },
      }),
      createProblems(),
    ],
    checkpointInterval: 50,
    recordLimit: 1000,
  })
  const list = attachProblemList(hub)
  const form = hub.attach({ id: 'form', kind: 'input' })
  hub.start()
  const fake = makeChecker()
  const log: string[] = []
  const source = startCodeCheckProblems({
    hub,
    list,
    checker: fake.checker,
    folders: options.folders ?? { scripts: SCRIPTS, views: VIEWS },
    log: (line) => log.push(line),
  })
  open.push(source)
  if (options.start !== false) {
    source.start()
  }
  return {
    hub,
    form,
    fake,
    source,
    log,
    part: () => hub.read().problems as ProblemsPart,
    sets: () => hub.record().filter((input) => input.type === 'problems/set').length,
  }
}

afterEach(async () => {
  await Promise.all(open.splice(0).map((source) => source.close()))
})

const waitCalls = (fake: Fake, count: number) =>
  vi.waitFor(() => {
    expect(fake.calls).toHaveLength(count)
  }, WAIT)

const save = (rigged: Rig, files: Record<string, string | null>) =>
  rigged.form.submit(codeInputs(PRODUCT_CODE_ID).setFiles(files))

const check = (rigged: Rig): readonly ProductProblem[] => rigged.part()[CHECK_PROBLEMS_KEY] ?? []

const problem = (file: string, message = 'Odd.'): CodeCheck => ({
  problems: [{ file, message, line: 2, column: 3, code: 'TS2322' }],
  more: 0,
  warnings: [],
})

describe('the files and the order', () => {
  it('checks each script by name and then each view by name, with the input of the agent tools', async () => {
    const { fake, source } = rig()
    fake.auto()
    await source.idle()
    expect(fake.names()).toEqual(['A', 'B', 'V', 'Z'])
    expect(fake.calls.map((call) => call.kind)).toEqual(['script', 'script', 'view', 'view'])
    const [first, , , last] = fake.calls
    expect(first).toMatchObject({ name: 'A', code: 'a0', sidecar })
    expect(first.files.folder).toBe(SCRIPTS)
    expect(first.files.texts).toEqual({
      'B.ts': 'b0',
      'B.script.json': sidecar,
      'A.ts': 'a0',
      'A.script.json': sidecar,
      'util.ts': 'u0',
      'C.ts': 'no sidecar',
      '1x.ts': 'bad name',
      '1x.script.json': sidecar,
      'a-b.ts': 'bad name',
      'a-b.script.json': sidecar,
    })
    expect(first.definitions).toEqual([definition('Counter')])
    expect(first.isWanted?.()).toBe(true)
    expect(last).toMatchObject({ name: 'Z', code: 'z0' })
    expect(last.files.folder).toBe(VIEWS)
    expect(last.files.texts).toEqual({ 'Z.tsx': 'z0', 'Z.view.json': sidecar, 'V.tsx': 'v0', 'V.view.json': sidecar })
  })

  it('checks one file at a time', async () => {
    const { fake, source, form } = rig()
    await waitCalls(fake, 1)
    await form.submit(codeInputs(PRODUCT_CODE_ID).setFiles({ 'scripts/B.ts': 'b1' }))
    expect(fake.calls).toHaveLength(1)
    fake.calls[0]?.resolve(PASS)
    await waitCalls(fake, 2)
    fake.auto()
    fake.calls[1]?.resolve(PASS)
    await source.idle()
    expect(fake.maxActive()).toBe(1)
  })

  it('checks no file of a folder that the source does not get', async () => {
    const { fake, source } = rig({ folders: { views: VIEWS } })
    fake.auto()
    await source.idle()
    expect(fake.names()).toEqual(['V', 'Z'])
  })
})

describe('the first pass', () => {
  it('shows the running row during the first pass and no row after it', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    await waitCalls(fake, 1)
    expect(check(rigged)).toEqual([{ severity: 'message', source: 'script', message: CHECK_RUNS_TEXT }])
    fake.auto()
    fake.calls[0]?.resolve(PASS)
    await source.idle()
    expect(rigged.part()).not.toHaveProperty(CHECK_PROBLEMS_KEY)
  })

  it('keeps the rows of the files that ended under the running row', async () => {
    const rigged = rig()
    const { fake } = rigged
    await waitCalls(fake, 1)
    fake.calls[0]?.resolve(problem('A.ts'))
    await waitCalls(fake, 2)
    await vi.waitFor(() => {
      expect(check(rigged).map((row) => row.severity)).toEqual(['message', 'error'])
    }, WAIT)
    expect(check(rigged)[0]?.message).toBe(CHECK_RUNS_TEXT)
  })

  it('shows no running row for a later check', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    fake.auto()
    await source.idle()
    fake.hold()
    await save(rigged, { 'scripts/A.ts': 'a1' })
    await waitCalls(fake, 5)
    expect(rigged.part()).not.toHaveProperty(CHECK_PROBLEMS_KEY)
    fake.auto()
    await source.idle()
    expect(rigged.part()).not.toHaveProperty(CHECK_PROBLEMS_KEY)
    expect(fake.names()).toEqual(['A', 'B', 'V', 'Z', 'A'])
    const record = rigged.hub.record().filter((input) => input.type === 'problems/set')
    expect(JSON.stringify(record.slice(1))).not.toContain(CHECK_RUNS_TEXT)
  })

  it('shows no row and starts no check for a product with no file to check', async () => {
    const rigged = rig({ files: { 'scripts/util.ts': 'u' } })
    await rigged.source.idle()
    expect(rigged.fake.calls).toHaveLength(0)
    expect(rigged.part()).not.toHaveProperty(CHECK_PROBLEMS_KEY)
    expect(rigged.sets()).toBe(0)
  })
})

describe('the change of the code part', () => {
  const run = async (change: (rigged: Rig) => Promise<unknown>): Promise<string[]> => {
    const rigged = rig()
    rigged.fake.auto()
    await rigged.source.idle()
    const before = rigged.fake.calls.length
    await change(rigged)
    await rigged.source.idle()
    return rigged.fake.names().slice(before)
  }

  it.each([
    ['the text of a checked code file', { 'scripts/B.ts': 'b1' }, ['B']],
    ['the text of a checked view', { 'views/V.tsx': 'v1' }, ['V']],
    ['a sidecar of a script', { 'scripts/B.script.json': `{"componentType":"${COUNTER}","props":{}}` }, ['A', 'B']],
    ['a helper file of the scripts', { 'scripts/util.ts': 'u1' }, ['A', 'B']],
    ['a sidecar of a view', { 'views/Z.view.json': `{"componentType":"${COUNTER}","props":{}}` }, ['V', 'Z']],
    ['a helper file of the views', { 'views/help.ts': 'h' }, ['V', 'Z']],
    ['a file added', { 'scripts/D.ts': 'd', 'scripts/D.script.json': sidecar }, ['A', 'B', 'D']],
    ['a code file removed', { 'scripts/B.ts': null }, ['A']],
    ['a script removed', { 'scripts/B.ts': null, 'scripts/B.script.json': null }, ['A']],
    ['a view removed', { 'views/Z.tsx': null, 'views/Z.view.json': null }, ['V']],
    ['a file that is not a script or a view', { 'tests/t.playtest.json': 't1' }, []],
  ] as [string, Record<string, string | null>, string[]][])('checks %s', async (_name, files, expected) => {
    expect(await run((rigged) => save(rigged, files))).toEqual(expected)
  })

  it('checks each file after a change of the definitions', async () => {
    const names = await run((rigged) => rigged.form.submit(storeInputs(PRODUCT_ID).replaceModel(model('Other label'))))
    expect(names).toEqual(['A', 'B', 'V', 'Z'])
  })

  it('checks each file after a change of the installed packages of the product', async () => {
    const names = await run((rigged) =>
      rigged.hub.attach({ id: PACKAGES_FILES_ID, kind: 'input' }).submit(
        packagesInputs.report({
          install: { status: 'installed' },
          installed: { workbench: {}, product: { left: '1.0.0' } },
        }),
      ),
    )
    expect(names).toEqual(['A', 'B', 'V', 'Z'])
  })

  it('checks no file after a change of the installed packages of the workbench', async () => {
    const names = await run((rigged) =>
      rigged.hub.attach({ id: PACKAGES_FILES_ID, kind: 'input' }).submit(
        packagesInputs.report({
          install: { status: 'installed' },
          installed: { workbench: { right: '1.0.0' }, product: {} },
        }),
      ),
    )
    expect(names).toEqual([])
  })

  it('checks a file one time when the queue holds it', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    await waitCalls(fake, 1)
    await save(rigged, { 'views/Z.tsx': 'z1' })
    await save(rigged, { 'views/Z.tsx': 'z2' })
    await save(rigged, { 'scripts/util.ts': 'u1' })
    fake.auto()
    fake.calls[0]?.resolve(PASS)
    await source.idle()
    expect(fake.names()).toEqual(['A', 'B', 'V', 'Z', 'A'])
    expect(fake.calls.at(3)?.code).toBe('z2')
  })
})

describe('a change during a check', () => {
  it('drops the result of the file and checks it again', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    await waitCalls(fake, 1)
    await save(rigged, { 'scripts/A.ts': 'a1' })
    fake.auto((name) => (name === 'A' ? problem('A.ts', 'New.') : PASS))
    fake.calls[0]?.resolve(problem('A.ts', 'Old.'))
    await source.idle()
    expect(fake.names()).toEqual(['A', 'B', 'V', 'Z', 'A'])
    expect(fake.calls[4]?.code).toBe('a1')
    expect(check(rigged).map((row) => row.message)).toEqual(['TS2322 New.'])
  })

  it('drops the result of a file that a change of a helper file touched', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    await waitCalls(fake, 1)
    await save(rigged, { 'scripts/util.ts': 'u1' })
    fake.auto()
    fake.calls[0]?.resolve(problem('A.ts', 'Old.'))
    await source.idle()
    expect(fake.names()).toEqual(['A', 'B', 'V', 'Z', 'A'])
    expect(rigged.part()).not.toHaveProperty(CHECK_PROBLEMS_KEY)
  })
})

describe('a removed script', () => {
  it('loses its rows at once', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    fake.auto((name) => (name === 'B' ? problem('B.ts') : PASS))
    await source.idle()
    expect(check(rigged).map((row) => row.file)).toEqual(['B.ts'])
    fake.auto(undefined)
    fake.calls.length = 0
    await save(rigged, { 'scripts/B.ts': null, 'scripts/B.script.json': null })
    await waitCalls(fake, 1)
    expect(fake.calls[0]?.name).toBe('A')
    expect(check(rigged)).toEqual([])
    fake.auto()
    fake.calls[0]?.resolve(PASS)
    await source.idle()
  })

  it('drops the result of the removed file that runs', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    await waitCalls(fake, 1)
    await save(rigged, { 'scripts/A.ts': null, 'scripts/A.script.json': null })
    fake.auto()
    fake.calls[0]?.resolve(problem('A.ts'))
    await source.idle()
    expect(rigged.part()).not.toHaveProperty(CHECK_PROBLEMS_KEY)
  })
})

describe('the rows of two checks', () => {
  it('gives one row for the same problem of a helper file', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    fake.auto((name) => (name === 'A' || name === 'B' ? problem('util.ts', 'Same.') : PASS))
    await source.idle()
    expect(check(rigged)).toEqual([
      { severity: 'error', source: 'script', file: 'util.ts', line: 2, column: 3, message: 'TS2322 Same.' },
    ])
  })

  it('keeps two rows for two problems that differ', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    fake.auto((name) => (name === 'A' || name === 'B' ? problem('util.ts', name) : PASS))
    await source.idle()
    expect(check(rigged)).toHaveLength(2)
  })

  it('orders the rows by the scripts and then the views', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    fake.auto((name) => problem(name === 'Z' || name === 'V' ? `${name}.tsx` : `${name}.ts`, name))
    await source.idle()
    expect(check(rigged).map((row) => row.file)).toEqual(['A.ts', 'B.ts', 'V.tsx', 'Z.tsx'])
  })

  it('sets a message row for a check that fails and goes on with the next file', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    fake.auto((name) => (name === 'A' ? new CodeCheckError('time', 'It took too long.') : problem(`${name}.ts`)))
    await source.idle()
    expect(check(rigged).map((row) => [row.severity, row.file])).toEqual([
      ['message', 'A.ts'],
      ['error', 'B.ts'],
      ['error', 'V.ts'],
      ['error', 'Z.ts'],
    ])
    expect(rigged.log).toEqual([])
  })

  it('logs a fault that is not a code check error and sets its message', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    fake.auto((name) => (name === 'A' ? new Error('Boom.') : PASS))
    await source.idle()
    expect(check(rigged)).toMatchObject([{ severity: 'message', file: 'A.ts', message: 'Boom.' }])
    expect(rigged.log.join('\n')).toContain('Boom.')
  })

  it('keeps the thing of the first row of two equal rows', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    fake.auto((name) => (name === 'A' || name === 'B' ? problem('A.ts', 'Same.') : PASS))
    await source.idle()
    expect(check(rigged)).toHaveLength(1)
    expect(check(rigged)[0]?.thing).toMatchObject({ kind: 'script', script: 'A' })
  })
})

describe('the product model', () => {
  it('checks no file and sets no row with no part product', async () => {
    const rigged = rig({ product: 'none' })
    await rigged.source.idle()
    await save(rigged, { 'scripts/A.ts': 'a1' })
    await rigged.source.idle()
    expect(rigged.fake.calls).toHaveLength(0)
    expect(rigged.part()).not.toHaveProperty(CHECK_PROBLEMS_KEY)
    expect(rigged.sets()).toBe(0)
  })

  it('checks no file while the model is not loaded, and starts the first pass at the load', async () => {
    const rigged = rig({ product: 'held' })
    const { fake, source } = rigged
    await source.idle()
    await save(rigged, { 'scripts/A.ts': 'a1' })
    await source.idle()
    expect(fake.calls).toHaveLength(0)
    expect(rigged.part()).not.toHaveProperty(CHECK_PROBLEMS_KEY)
    const loader = rigged.hub.attach({ id: PRODUCT_LOADER_ID, kind: 'input' })
    await loader.submit(storeInputs(PRODUCT_ID).replaceModel(model('Loaded')))
    await waitCalls(fake, 1)
    expect(check(rigged)).toEqual([{ severity: 'message', source: 'script', message: CHECK_RUNS_TEXT }])
    expect(fake.calls[0]?.definitions).toEqual([definition('Loaded')])
    fake.auto()
    fake.calls[0]?.resolve(PASS)
    await source.idle()
    expect(fake.names()).toEqual(['A', 'B', 'V', 'Z'])
    expect(fake.calls[0]?.code).toBe('a1')
  })

  it('starts the first pass at the start when the part product is there', async () => {
    const rigged = rig({ start: false })
    expect(rigged.fake.calls).toHaveLength(0)
    rigged.source.start()
    rigged.source.start()
    await waitCalls(rigged.fake, 1)
    rigged.fake.auto()
    rigged.fake.calls[0]?.resolve(PASS)
    await rigged.source.idle()
    expect(rigged.fake.names()).toEqual(['A', 'B', 'V', 'Z'])
    expect(PACKAGES_ID).toBe('packages')
  })
})

describe('the stop', () => {
  it('closes the checker during a held check and sets no row after it', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    await waitCalls(fake, 1)
    const sets = rigged.sets()
    const closing = source.close()
    expect(source.close()).toBe(closing)
    await closing
    expect(fake.closes()).toBe(1)
    expect(fake.calls[0]?.isWanted?.()).toBe(false)
    await save(rigged, { 'scripts/A.ts': 'a1' })
    await source.idle()
    expect(fake.calls).toHaveLength(1)
    expect(rigged.sets()).toBe(sets)
  })

  it('sets no row for a result that comes after the close', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    await waitCalls(fake, 1)
    const sets = rigged.sets()
    const closing = source.close()
    fake.calls[0]?.resolve(problem('A.ts'))
    await closing
    expect(rigged.sets()).toBe(sets)
    expect(fake.calls).toHaveLength(1)
  })

  it('resolves idle after the last check', async () => {
    const rigged = rig()
    const { fake, source } = rigged
    let idle = false
    void source.idle().then(() => {
      idle = true
    })
    await waitCalls(fake, 1)
    fake.auto()
    expect(idle).toBe(false)
    fake.calls[0]?.resolve(PASS)
    await vi.waitFor(() => {
      expect(idle).toBe(true)
    }, WAIT)
    expect(fake.names()).toEqual(['A', 'B', 'V', 'Z'])
  })
})
