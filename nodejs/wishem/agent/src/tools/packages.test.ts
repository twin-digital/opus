import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  PACKAGES_FILES_ID,
  createCode,
  createPackages,
  createStore,
  packageNameProblem,
  packagesInputs,
  rangeProblem,
  sideProblem,
} from '@thrashplay/wishem-core'
import type { InstalledVersions } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, Input, Port, RecordedInput, SubmitResult } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CodeChecker } from '../check/checker.js'
import { installPackage } from '../check/packages-test-support.js'
import { MODEL, waitFor, within } from '../test-support.js'
import { AGENT_RUNNER_ID } from '../wishes/ids.js'
import { agentInputs, createWishList } from '../wishes/wish-list.js'
import type { AgentPart, PackageRequest } from '../wishes/wish-list.js'
import { MCP_TOOL_TIMEOUT_MS } from '../adapters/claude.js'
import { SESSION_CLOSED } from './change.js'
import { CALL_LIMIT_MS, addPackage, removePackage } from './packages.js'
import { addPackageSchema, removePackageSchema } from './schemas.js'
import type { PackageView, ToolContext, ToolResult, ViewResult } from './types.js'

const DECLARATION = 'export declare function step(): number\n'
const NOISE_TYPES = 'product/node_modules/noise/index.d.ts'
const ARGS = { name: 'noise', range: '^1.0.0', side: 'product' } as const
const WAIT_MS = 10_000
const TEST_TIMEOUT = 30_000
const PENDING_WAITING = 'The person has not answered yet. Call addPackage again with the same input to keep waiting.'
const PENDING_INSTALLING = 'The install has not ended yet. Call addPackage again with the same input to keep waiting.'

const OK_VIEW: ViewResult = {
  ok: true,
  version: '1.0.0',
  size: 120,
  dependencies: 0,
  installScript: false,
  published: null,
}

interface Options {
  dependencies?: Record<string, string>
  callLimitMs?: number
  installLimitMs?: number
  /**
   * No part `packages`.
   */
  noPart?: boolean
  /**
   * No project packages.
   */
  noView?: boolean
  code?: Record<string, string>
  view?: ViewResult
  /**
   * What the checker gives for the specifiers. Default: the types file of `noise` for each.
   */
  resolved?: (root: string, specifiers: readonly string[]) => (string | null)[]
  declaration?: string
  installed?: InstalledVersions
  exports?: unknown
  /**
   * The kind of the fixture package `noise`.
   */
  kind?: 'typed' | 'plain'
}

interface Harness {
  hub: Hub
  root: string
  wish: string
  context: ToolContext
  page: Port
  runner: Port
  storage: Port
  view: ReturnType<typeof vi.fn<PackageView['view']>>
  resolvePackage: ReturnType<typeof vi.fn<CodeChecker['resolvePackage']>>
  close(): void
  inputs(type: string): RecordedInput[]
  part(): AgentPart
  request(seq: number): PackageRequest | undefined
  /**
   * Waits until an `agent/ask` of the wish is in the record, and gives its `seq`.
   */
  asked(count?: number): Promise<number>
  /**
   * Waits until a `packages/add` or `packages/remove` is in the record.
   */
  changed(type: 'packages/add' | 'packages/remove', count?: number): Promise<RecordedInput>
  answer(seq: number, answer: 'allow' | 'deny'): Promise<void>
  reportInstalled(installed?: InstalledVersions): Promise<void>
  reportFailed(): Promise<void>
}

const harnesses: Harness[] = []
const dirs: string[] = []

afterEach(() => {
  for (const harness of harnesses.splice(0)) {
    harness.close()
    harness.hub.stop()
  }
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

const manifest = (name: string, dependencies: Record<string, string>): string =>
  `${JSON.stringify({ name, private: true, dependencies }, null, 2)}\n`

const start = async (options: Options = {}): Promise<Harness> => {
  const root = mkdtempSync(join(tmpdir(), 'wishem-package-tools-'))
  dirs.push(root)
  writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - product\n  - workbench\n')
  for (const side of ['product', 'workbench']) {
    mkdirSync(join(root, side, 'scripts'), { recursive: true })
  }
  installPackage(root, 'product', 'noise', options.kind ?? 'typed', options.declaration ?? DECLARATION)
  if (options.exports !== undefined) {
    const folder = join(root, 'product', 'node_modules', 'noise')
    writeFileSync(
      join(folder, 'package.json'),
      JSON.stringify({ name: 'noise', version: '1.0.0', exports: options.exports }),
    )
  }
  const hub = createHub({
    subsystems: [
      createStore({ model: MODEL }),
      createStore({ id: 'product', model: MODEL }),
      createCode({ id: 'code' }),
      createCode({ id: 'product-code', files: options.code ?? {} }),
      createWishList(),
      ...(options.noPart === true ?
        []
      : [
          createPackages({
            files: {
              'workbench/package.json': manifest('workbench', {}),
              'product/package.json': manifest('product', options.dependencies ?? {}),
              'pnpm-lock.yaml': null,
            },
            ...(options.installed === undefined ? {} : { installed: options.installed }),
          }),
        ]),
    ],
  })
  hub.start()
  const wish = `wish-3b9f1d2e-6a4c-4e7b-8d05-${String(harnesses.length + 1).padStart(12, '0')}`
  const page = hub.attach({ id: 'page', kind: 'input' })
  const runner = hub.attach({ id: AGENT_RUNNER_ID, kind: 'input' })
  const storage = hub.attach({ id: PACKAGES_FILES_ID, kind: 'input' })
  await page.submit(agentInputs.wish({ wish, text: 'count with noise' }))
  const port = hub.attach({ id: wish, kind: 'input' })
  let isOpen = true
  let closeSession: () => void = () => undefined
  const whenClosed = new Promise<void>((resolve) => {
    closeSession = resolve
  })
  const view = vi.fn<PackageView['view']>(() => Promise.resolve(options.view ?? OK_VIEW))
  const resolvePackage = vi.fn<CodeChecker['resolvePackage']>((_files, specifiers) =>
    Promise.resolve(
      options.resolved === undefined ?
        specifiers.map(() => join(root, NOISE_TYPES))
      : options.resolved(root, specifiers),
    ),
  )
  const checker: CodeChecker = {
    checkCode: () => Promise.reject(new Error('unused')),
    checkHelper: () => Promise.reject(new Error('unused')),
    resolvePackage,
    close: () => Promise.resolve(),
  }
  const context: ToolContext = {
    port,
    wish,
    stores: { workbench: 'store', product: 'product' },
    folders: {
      workbench: { scripts: join(root, 'workbench', 'scripts') },
      product: { scripts: join(root, 'product', 'scripts') },
    },
    bytes: {},
    byteIndexes: { workbench: 'bytes', product: 'product-bytes' },
    codeParts: { workbench: 'code', product: 'product-code' },
    guideFolder: '',
    packagesPart: 'packages',
    ...(options.noView === true ? {} : { packages: { root, view } }),
    checker,
    whenClosed,
    session: {},
    ...(options.callLimitMs === undefined ? {} : { callLimitMs: options.callLimitMs }),
    ...(options.installLimitMs === undefined ? {} : { installLimitMs: options.installLimitMs }),
    isOpen: () => isOpen,
    record: () => hub.record(),
    setAnswer: () => undefined,
  }
  const inputs = (type: string) => hub.record().filter((input) => input.type === type)
  const part = () => hub.read().agent as AgentPart
  const request = (seq: number) =>
    part()
      .wishes.find((entry) => entry.wish === wish)
      ?.requests?.find((item) => item.seq === seq)
  const harness: Harness = {
    hub,
    root,
    wish,
    context,
    page,
    runner,
    storage,
    view,
    resolvePackage,
    close: () => {
      isOpen = false
      closeSession()
    },
    inputs,
    part,
    request,
    asked: (count = 1) =>
      within(
        waitFor(page, () => (inputs('agent/ask').length >= count ? inputs('agent/ask')[count - 1]?.seq : undefined)),
        WAIT_MS,
      ),
    changed: (type, count = 1) =>
      within(
        waitFor(page, () => (inputs(type).length >= count ? inputs(type)[count - 1] : undefined)),
        WAIT_MS,
      ),
    answer: async (seq, answer) => {
      const result = await page.submit(agentInputs.approve({ wish, seq, answer }))
      expect(result.ok).toBe(true)
    },
    reportInstalled: async (installed = { workbench: {}, product: { noise: '1.0.0' } }) => {
      const result = await storage.submit(packagesInputs.report({ install: { status: 'installed' }, installed }))
      expect(result.ok).toBe(true)
    },
    reportFailed: async () => {
      const result = await storage.submit(
        packagesInputs.report({
          install: {
            status: 'failed',
            message: 'The tarball is missing.',
            lines: ['ERR_PNPM_TARBALL_FETCH', 'line 2'],
          },
          installed: { workbench: {}, product: {} },
        }),
      )
      expect(result.ok).toBe(true)
    },
  }
  harnesses.push(harness)
  return harness
}

const text = (result: ToolResult): string => (result.ok ? (result.text ?? JSON.stringify(result.value)) : result.text)

const failure = (result: ToolResult): Extract<ToolResult, { ok: false }> => {
  if (result.ok) {
    throw new Error('The result is not an error.')
  }
  return result
}

const success = (result: ToolResult): Extract<ToolResult, { ok: true }> => {
  if (!result.ok) {
    throw new Error(`The result is an error: ${result.text}`)
  }
  return result
}

const idle = (h: Harness): RecordedInput[] => h.hub.record().filter((input) => input.source === h.wish)

describe('the schemas', () => {
  it('addPackage takes name, range, and side as text', () => {
    expect(addPackageSchema.safeParse(ARGS).success).toBe(true)
    expect(addPackageSchema.safeParse({ name: 'noise', range: '^1.0.0' }).success).toBe(false)
    expect(addPackageSchema.safeParse({ ...ARGS, name: 3 }).success).toBe(false)
  })

  it('removePackage takes name and side as text', () => {
    expect(removePackageSchema.safeParse({ name: 'noise', side: 'product' }).success).toBe(true)
    expect(removePackageSchema.safeParse({ name: 'noise' }).success).toBe(false)
  })
})

describe('addPackage: the checks before any process starts', () => {
  const NAMES = ['--registry=http://evil', '-x', '', 'a b', 'UPPER', '../up', 'a;b', '@scope', 'x'.repeat(300)]
  const RANGES = [
    '',
    'file:../x',
    'git+https://example.com/x.git',
    'npm:other@1.0.0',
    '--registry=x',
    'link:../x',
    'latest;rm',
  ]

  it.each(NAMES)('refuses the name %j with the problem of core, and sends no input', async (name) => {
    const h = await start()
    const problem = packageNameProblem(name)
    expect(problem).toBeDefined()
    const before = h.hub.record().length
    const result = failure(await addPackage(h.context, { ...ARGS, name }))
    expect(result.text).toBe(problem)
    expect(h.view).not.toHaveBeenCalled()
    expect(h.hub.record()).toHaveLength(before)
  })

  it.each(RANGES)('refuses the range %j with the problem of core, and sends no input', async (range) => {
    const h = await start()
    const problem = rangeProblem(range)
    expect(problem).toBeDefined()
    const before = h.hub.record().length
    const result = failure(await addPackage(h.context, { ...ARGS, range }))
    expect(result.text).toBe(problem)
    expect(h.view).not.toHaveBeenCalled()
    expect(h.hub.record()).toHaveLength(before)
  })

  it('refuses a side that core refuses', async () => {
    const h = await start()
    const problem = sideProblem('staging')
    expect(problem).toBeDefined()
    const result = failure(await addPackage(h.context, { ...ARGS, side: 'staging' }))
    expect(result.text).toBe(problem)
    expect(h.view).not.toHaveBeenCalled()
    expect(idle(h)).toEqual([])
  })

  it('gives the error of a workbench with no part packages', async () => {
    const h = await start({ noPart: true })
    const result = failure(await addPackage(h.context, ARGS))
    expect(result.text).toBe('This workbench has no packages. Start it with wishem workbench in a project.')
    expect(h.view).not.toHaveBeenCalled()
  })

  it('gives the same error for a workbench with no project packages', async () => {
    const h = await start({ noView: true })
    const result = failure(await addPackage(h.context, ARGS))
    expect(result.text).toBe('This workbench has no packages. Start it with wishem workbench in a project.')
  })

  it('gives SESSION_CLOSED for a closed session', async () => {
    const h = await start()
    h.close()
    expect(failure(await addPackage(h.context, ARGS)).text).toBe(SESSION_CLOSED)
    expect(h.view).not.toHaveBeenCalled()
  })
})

describe('addPackage: the metadata', () => {
  it('reads the metadata with the name and the range', async () => {
    const h = await start()
    const call = addPackage(h.context, ARGS)
    await h.asked()
    expect(h.view).toHaveBeenCalledTimes(1)
    expect(h.view.mock.calls[0]?.[0]).toMatchObject({ name: 'noise', range: '^1.0.0' })
    expect(h.view.mock.calls[0]?.[0].signal).toBeInstanceOf(AbortSignal)
    h.close()
    await call
  })

  it('sends the metadata in agent/ask with the source of the wish', async () => {
    const h = await start({ view: { ...OK_VIEW, version: '1.2.3', size: 4096, dependencies: 2, installScript: true } })
    const call = addPackage(h.context, ARGS)
    const seq = await h.asked()
    const ask = h.inputs('agent/ask')[0]
    expect(ask.source).toBe(h.wish)
    expect(ask.payload).toEqual({
      wish: h.wish,
      name: 'noise',
      range: '^1.0.0',
      side: 'product',
      version: '1.2.3',
      size: 4096,
      dependencies: 2,
      installScript: true,
    })
    expect(h.request(seq)?.status).toBe('waiting')
    h.close()
    await call
  })

  it('gives the error of the registry and sends no input when the view fails', async () => {
    const h = await start({ view: { ok: false, reason: 'ERR_PNPM_FETCH_404 not found' } })
    const result = failure(await addPackage(h.context, { ...ARGS, name: 'missing' }))
    expect(result.text).toBe(
      'The workbench could not read missing@^1.0.0 from the registry. ERR_PNPM_FETCH_404 not found',
    )
    expect(h.inputs('agent/ask')).toEqual([])
    expect(h.part().wishes[0]?.requests ?? []).toEqual([])
  })

  it('gives the error of a young version and sends no input', async () => {
    const h = await start({
      view: { ok: false, reason: 'No version of fresh in ^1.0.0 is older than 24 hours.', young: true },
    })
    const result = failure(await addPackage(h.context, { ...ARGS, name: 'fresh' }))
    expect(result.text).toBe(
      'No version of fresh in ^1.0.0 is older than 24 hours, so the install refuses it. Ask for an older range.',
    )
    expect(h.inputs('agent/ask')).toEqual([])
  })

  it('aborts the view when the session closes', async () => {
    const h = await start()
    h.view.mockImplementation(
      ({ signal }) =>
        new Promise((resolve) => {
          signal.addEventListener('abort', () => {
            resolve({ ok: false, reason: 'The view was stopped.' })
          })
        }),
    )
    const call = addPackage(h.context, ARGS)
    await vi.waitFor(() => {
      expect(h.view).toHaveBeenCalled()
    })
    h.close()
    expect(failure(await within(call, WAIT_MS)).text).toBe(SESSION_CLOSED)
    expect(h.inputs('agent/ask')).toEqual([])
  })
})

describe('addPackage: the answer of the designer', () => {
  it(
    'sends packages/add after agent/approve, and gives the version, the entry points, and the types',
    async () => {
      const h = await start()
      const call = addPackage(h.context, ARGS)
      const seq = await h.asked()
      expect(h.inputs('packages/add')).toEqual([])
      await h.answer(seq, 'allow')
      const add = await h.changed('packages/add')
      expect(add.source).toBe(h.wish)
      expect(add.payload).toEqual({ name: 'noise', range: '^1.0.0', side: 'product' })
      expect(add.seq).toBeGreaterThan(h.inputs('agent/approve')[0]?.seq ?? Infinity)
      expect(h.hub.read().packages).toMatchObject({
        files: { 'product/package.json': expect.stringContaining('"noise": "^1.0.0"') },
      })
      await h.reportInstalled()
      const result = success(await within(call, WAIT_MS))
      expect(result.value).toEqual({
        ok: true,
        seq: add.seq,
        name: 'noise',
        side: 'product',
        version: '1.0.0',
        install: 'installed',
        entryPoints: [{ specifier: 'noise', types: NOISE_TYPES }],
        types: 'package',
        typesText: DECLARATION,
      })
      expect(h.resolvePackage).toHaveBeenCalledTimes(1)
      expect(h.resolvePackage.mock.calls[0]?.[0]).toMatchObject({ folder: join(h.root, 'product', 'scripts') })
      expect(h.resolvePackage.mock.calls[0]?.[1]).toEqual(['noise'])
      expect(h.context.session.openRequest).toBeUndefined()
    },
    TEST_TIMEOUT,
  )

  it('adds to the workbench side with the workbench scripts folder', async () => {
    const h = await start()
    installPackage(h.root, 'workbench', 'noise', 'typed', DECLARATION)
    const call = addPackage(h.context, { ...ARGS, side: 'workbench' })
    await h.answer(await h.asked(), 'allow')
    expect((await h.changed('packages/add')).payload).toEqual({ name: 'noise', range: '^1.0.0', side: 'workbench' })
    await h.reportInstalled({ workbench: { noise: '1.0.0' }, product: {} })
    const result = success(await within(call, WAIT_MS))
    expect(result.value).toMatchObject({ side: 'workbench', version: '1.0.0' })
    expect(h.resolvePackage.mock.calls[0]?.[0]).toMatchObject({ folder: join(h.root, 'workbench', 'scripts') })
  })

  it('gives the error of a denial and sends no packages/add', async () => {
    const h = await start()
    const call = addPackage(h.context, { ...ARGS, name: 'with-script' })
    await h.answer(await h.asked(), 'deny')
    const result = failure(await within(call, WAIT_MS))
    expect(result.text).toBe(
      'The designer denied with-script. It was not added. Do not ask again in this wish. Say in your reply what needs it.',
    )
    expect(result.value).toEqual({ ok: false, answer: 'denied' })
    expect(h.inputs('packages/add')).toEqual([])
    expect(h.context.session.openRequest).toBeUndefined()
  })

  it('gives the error of an expired request when the runner expires it', async () => {
    const h = await start()
    const call = addPackage(h.context, ARGS)
    const seq = await h.asked()
    await h.runner.submit(agentInputs.approve({ wish: h.wish, seq, answer: 'expired' }))
    const result = failure(await within(call, WAIT_MS))
    expect(result.text).toBe(
      'The designer did not answer in 10 minutes, so noise was not added. Say in your reply what needs it.',
    )
    expect(result.value).toEqual({ ok: false, answer: 'expired' })
    expect(h.inputs('packages/add')).toEqual([])
  })

  it('gives the text of a closed session when the wish stops', async () => {
    const h = await start()
    const call = addPackage(h.context, ARGS)
    const seq = await h.asked()
    await h.page.submit(agentInputs.stop(h.wish))
    expect(h.request(seq)?.status).toBe('stopped')
    const result = failure(await within(call, WAIT_MS))
    expect(result.text).toBe(SESSION_CLOSED)
    expect(result.value).toEqual({ ok: false, answer: 'stopped' })
    expect(h.inputs('packages/add')).toEqual([])
  })

  it('ends with SESSION_CLOSED when the session closes during the wait, and sends no packages/add', async () => {
    const h = await start()
    const call = addPackage(h.context, ARGS)
    await h.asked()
    h.close()
    expect(failure(await within(call, WAIT_MS)).text).toBe(SESSION_CLOSED)
    expect(h.inputs('packages/add')).toEqual([])
  })

  it('refuses a request for a different package while one waits', async () => {
    const h = await start()
    const first = addPackage(h.context, ARGS)
    await h.asked()
    const result = failure(await addPackage(h.context, { ...ARGS, name: 'png' }))
    expect(result.text).toBe(
      'The workbench refused the request. - A package request waits for the designer. Wait for its answer.',
    )
    expect(h.inputs('agent/ask')).toHaveLength(1)
    h.close()
    await first
  })

  it('warns about the install script that did not run', async () => {
    const h = await start({ view: { ...OK_VIEW, installScript: true } })
    const call = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    await h.reportInstalled()
    const result = success(await within(call, WAIT_MS))
    expect(result.value.warnings).toEqual(['The install script of noise did not run. The package can fail.'])
  })

  it('does not warn when the package has no install script', async () => {
    const h = await start()
    const call = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    await h.reportInstalled()
    expect(success(await within(call, WAIT_MS)).value).not.toHaveProperty('warnings')
  })
})

describe('addPackage: the same range', () => {
  it('gives an unchanged result with no view, no request, and no input', async () => {
    const h = await start({
      dependencies: { noise: '^1.0.0' },
      installed: { workbench: {}, product: { noise: '1.0.0' } },
    })
    const before = h.hub.record().length
    const result = success(await addPackage(h.context, ARGS))
    expect(result.value).toEqual({
      ok: true,
      unchanged: true,
      name: 'noise',
      side: 'product',
      version: '1.0.0',
      entryPoints: [{ specifier: 'noise', types: NOISE_TYPES }],
      types: 'package',
      typesText: DECLARATION,
    })
    expect(h.view).not.toHaveBeenCalled()
    expect(h.hub.record()).toHaveLength(before)
  })

  it('reads the version from the installed package when the part has none', async () => {
    const h = await start({ dependencies: { noise: '^1.0.0' } })
    expect(success(await addPackage(h.context, ARGS)).value).toMatchObject({ unchanged: true, version: '1.0.0' })
  })

  it('asks for a different range of a package that the side has', async () => {
    const h = await start({ dependencies: { noise: '^0.9.0' } })
    const call = addPackage(h.context, ARGS)
    await h.asked()
    expect(h.view).toHaveBeenCalledTimes(1)
    h.close()
    await call
  })

  it('gives an unchanged result and no packages/add when a person adds the package during the wait', async () => {
    const h = await start({ installed: { workbench: {}, product: { noise: '1.0.0' } } })
    const call = addPackage(h.context, ARGS)
    const seq = await h.asked()
    expect((await h.page.submit(packagesInputs.add(ARGS))).ok).toBe(true)
    await h.answer(seq, 'allow')
    const result = success(await within(call, WAIT_MS))
    expect(result.value).toMatchObject({ ok: true, unchanged: true, name: 'noise', version: '1.0.0' })
    expect(h.inputs('packages/add').filter((input) => input.source === h.wish)).toEqual([])
    expect(h.context.session.openRequest).toBeUndefined()
  })
})

describe('addPackage: the install', () => {
  it('gives an error with the message and the lines when the install fails, and the add stays', async () => {
    const h = await start()
    const call = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    await h.reportFailed()
    const result = failure(await within(call, WAIT_MS))
    expect(result.value).toEqual({
      ok: false,
      install: 'failed',
      message: 'The tarball is missing.',
      lines: ['ERR_PNPM_TARBALL_FETCH', 'line 2'],
    })
    expect(result.text).toContain('The tarball is missing.')
    expect(result.text).toContain('ERR_PNPM_TARBALL_FETCH')
    expect(h.hub.read().packages).toMatchObject({
      files: { 'product/package.json': expect.stringContaining('"noise"') },
    })
  })

  it('ends the wait with the error of a hand edit during the install, and the add stays', async () => {
    const h = await start()
    const call = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    const edited = manifest('product', { noise: '^1.0.0', other: '^2.0.0' })
    expect((await h.storage.submit(packagesInputs.setFiles({ 'product/package.json': edited }))).ok).toBe(true)
    const result = failure(await within(call, WAIT_MS))
    expect(result.text).toBe(
      'A person changed the package files during the install, so the install of noise did not end for this add. Check the Packages panel.',
    )
    expect(h.hub.read().packages).toMatchObject({
      files: { 'product/package.json': expect.stringContaining('"noise"') },
    })
  })

  it('does not count the needed state of an input before the add', async () => {
    const h = await start()
    await h.storage.submit(
      packagesInputs.setFiles({ 'workbench/package.json': manifest('workbench', { early: '^1.0.0' }) }),
    )
    const call = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    await h.reportInstalled()
    expect(success(await within(call, WAIT_MS)).value).toMatchObject({ install: 'installed' })
  })

  it('gives the error of the install limit', async () => {
    const h = await start({ installLimitMs: 300 })
    const call = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    const result = failure(await within(call, WAIT_MS))
    expect(result.text).toBe('The install did not end in 360 seconds. The package stays in product/package.json.')
    expect(h.context.session.openRequest).toBeUndefined()
  })
})

describe('addPackage: the result of the types', () => {
  const install = async (h: Harness): Promise<Extract<ToolResult, { ok: true }>> => {
    const call = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    await h.reportInstalled()
    return success(await within(call, WAIT_MS))
  }

  it('gives types none, a null types file, and a text that names @types and declare module', async () => {
    const h = await start({ kind: 'plain', resolved: (_root, specifiers) => specifiers.map(() => null) })
    const result = await install(h)
    expect(result.value).toMatchObject({ types: 'none', entryPoints: [{ specifier: 'noise', types: null }] })
    expect(result.value).not.toHaveProperty('typesText')
    expect(result.text).toContain(
      'The package has no types. Add @types/noise with addPackage. When no types package exists, a script cannot import the package: say this in your reply, and suggest a package that has types.',
    )
  })

  it('gives types-package for a file under @types', async () => {
    const h = await start({
      resolved: (root) => [join(root, 'product', 'node_modules', '@types', 'noise', 'index.d.ts')],
    })
    mkdirSync(join(h.root, 'product', 'node_modules', '@types', 'noise'), { recursive: true })
    writeFileSync(
      join(h.root, 'product', 'node_modules', '@types', 'noise', 'index.d.ts'),
      'export declare const a: 1\n',
    )
    const result = await install(h)
    expect(result.value).toMatchObject({
      types: 'types-package',
      entryPoints: [{ specifier: 'noise', types: 'product/node_modules/@types/noise/index.d.ts' }],
      typesText: 'export declare const a: 1\n',
    })
  })

  it('gives one entry point for each subpath of exports', async () => {
    const h = await start({
      exports: {
        '.': './index.js',
        './sub': './sub.js',
        './features/*': './f/*.js',
        './package.json': './package.json',
      },
      resolved: (root, specifiers) =>
        specifiers.map((specifier) => (specifier.includes('*') ? null : join(root, NOISE_TYPES))),
    })
    const result = await install(h)
    expect(h.resolvePackage.mock.calls[0]?.[1]).toEqual([
      'noise',
      'noise/sub',
      'noise/features/*',
      'noise/package.json',
    ])
    expect(result.value.entryPoints).toEqual([
      { specifier: 'noise', types: NOISE_TYPES },
      { specifier: 'noise/sub', types: NOISE_TYPES },
      { specifier: 'noise/features/*', types: null },
      { specifier: 'noise/package.json', types: NOISE_TYPES },
    ])
  })

  it.each([
    ['a text', './index.js'],
    ['an object of conditions', { import: './index.mjs', default: './index.js' }],
  ])('gives the entry point . for exports as %s', async (_name, exports) => {
    const h = await start({ exports })
    await install(h)
    expect(h.resolvePackage.mock.calls[0]?.[1]).toEqual(['noise'])
  })

  it('cuts typesText to 16384 characters and names the characters that remain', async () => {
    const declaration = `${'x'.repeat(19_999)}\n`
    const h = await start({ declaration })
    const result = await install(h)
    const shown = result.value.typesText as string
    expect(shown.startsWith('x'.repeat(16_384))).toBe(true)
    expect(shown).toBe(`${declaration.slice(0, 16_384)}\n// The file has 3616 more characters.`)
  })

  it('does not cut a file of exactly 16384 characters', async () => {
    const declaration = 'y'.repeat(16_384)
    const h = await start({ declaration })
    expect((await install(h)).value.typesText).toBe(declaration)
  })

  it('gives no typesText for a types file that links out of the project', async () => {
    const h = await start()
    const outside = mkdtempSync(join(tmpdir(), 'wishem-package-tools-outside-'))
    dirs.push(outside)
    writeFileSync(join(outside, 'secret.d.ts'), 'export declare const secret: string\n')
    const folder = join(h.root, 'node_modules', '.pnpm', 'noise@1.0.0', 'node_modules', 'noise')
    rmSync(join(folder, 'index.d.ts'))
    symlinkSync(join(outside, 'secret.d.ts'), join(folder, 'index.d.ts'))
    const result = await install(h)
    expect(result.value).not.toHaveProperty('typesText')
    expect(JSON.stringify(result.value)).not.toContain('secret')
  })

  it('gives no entry points and types none for a package folder that links out of the project', async () => {
    const h = await start()
    const outside = mkdtempSync(join(tmpdir(), 'wishem-package-tools-outside-'))
    dirs.push(outside)
    writeFileSync(join(outside, 'package.json'), JSON.stringify({ name: 'noise', version: '9.9.9' }))
    const link = join(h.root, 'product', 'node_modules', 'noise')
    rmSync(link)
    symlinkSync(outside, link, 'dir')
    const result = await install(h)
    expect(result.value).toMatchObject({ entryPoints: [], types: 'none' })
    expect(result.value).not.toHaveProperty('typesText')
    expect(h.resolvePackage).not.toHaveBeenCalled()
  })

  it('gives each types file as null when the checker gives none, and no typesText', async () => {
    const h = await start({ resolved: (_root, specifiers) => specifiers.map(() => null) })
    const result = await install(h)
    expect(result.value).toMatchObject({ types: 'none' })
  })

  it('gives the text of the error of the checker, and the add stays', async () => {
    const h = await start()
    const { CodeCheckError } = await import('../check/checker.js')
    h.resolvePackage.mockRejectedValue(
      new CodeCheckError('busy', 'Five checks run or wait. Wait for their results, and check again.'),
    )
    const call = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    await h.reportInstalled()
    expect(failure(await within(call, WAIT_MS)).text).toBe(
      'Five checks run or wait. Wait for their results, and check again.',
    )
  })
})

describe('addPackage: the limit of a call', () => {
  it('has a call limit of 240 s, below the limit of an MCP tool call by more than the 30 s of the view', () => {
    expect(CALL_LIMIT_MS).toBe(240_000)
    expect(CALL_LIMIT_MS + 30_000).toBeLessThan(MCP_TOOL_TIMEOUT_MS)
  })

  it('gives pending with the stage waiting, and the request still waits', async () => {
    const h = await start({ callLimitMs: 300 })
    const result = success(await addPackage(h.context, ARGS))
    const seq = h.inputs('agent/ask')[0]?.seq
    expect(result.value).toEqual({ ok: false, pending: true, stage: 'waiting', seq, name: 'noise', side: 'product' })
    expect(result.text).toBe(PENDING_WAITING)
    expect(h.request(seq)?.status).toBe('waiting')
    expect(h.context.session.openRequest).toMatchObject({ seq, stage: 'waiting' })
  })

  it('joins the request with the same input: one agent/ask and one packages/add', async () => {
    const h = await start({ callLimitMs: 300 })
    const first = success(await addPackage(h.context, ARGS))
    expect(first.value.pending).toBe(true)
    const second = addPackage(h.context, ARGS)
    await h.answer(h.inputs('agent/ask')[0]?.seq, 'allow')
    await h.changed('packages/add')
    await h.reportInstalled()
    expect(success(await within(second, WAIT_MS)).value).toMatchObject({ version: '1.0.0', install: 'installed' })
    expect(h.inputs('agent/ask')).toHaveLength(1)
    expect(h.inputs('packages/add')).toHaveLength(1)
    expect(h.view).toHaveBeenCalledTimes(1)
  })

  it('gives the error of a denial that came between two calls, with one agent/ask', async () => {
    const h = await start({ callLimitMs: 300 })
    expect(success(await addPackage(h.context, ARGS)).value.pending).toBe(true)
    await h.answer(h.inputs('agent/ask')[0]?.seq, 'deny')
    const second = failure(await addPackage(h.context, ARGS))
    expect(second.value).toEqual({ ok: false, answer: 'denied' })
    expect(h.inputs('agent/ask')).toHaveLength(1)
    expect(h.context.session.openRequest).toBeUndefined()
  })

  it('gives the install result at once for an allow that came between two calls', async () => {
    const h = await start({ callLimitMs: 300 })
    expect(success(await addPackage(h.context, ARGS)).value.pending).toBe(true)
    await h.answer(h.inputs('agent/ask')[0]?.seq, 'allow')
    const second = addPackage(h.context, ARGS)
    await h.changed('packages/add')
    await h.reportInstalled()
    expect(success(await within(second, WAIT_MS)).value).toMatchObject({ install: 'installed' })
    expect(h.inputs('agent/ask')).toHaveLength(1)
    expect(h.inputs('packages/add')).toHaveLength(1)
  })

  it('gives the error of expired to a call that joins an expired request', async () => {
    const h = await start({ callLimitMs: 300 })
    expect(success(await addPackage(h.context, ARGS)).value.pending).toBe(true)
    await h.runner.submit(agentInputs.approve({ wish: h.wish, seq: h.inputs('agent/ask')[0]?.seq, answer: 'expired' }))
    const second = failure(await addPackage(h.context, ARGS))
    expect(second.value).toEqual({ ok: false, answer: 'expired' })
    expect(second.text).toBe(
      'The designer did not answer in 10 minutes, so noise was not added. Say in your reply what needs it.',
    )
    expect(h.inputs('agent/ask')).toHaveLength(1)
  })

  it.each([
    ['range', { ...ARGS, range: '^2.0.0' }],
    ['side', { ...ARGS, side: 'workbench' }],
  ])('does not join a waiting request that has a different %s', async (_field, other) => {
    const h = await start({ callLimitMs: 300 })
    expect(success(await addPackage(h.context, ARGS)).value.pending).toBe(true)
    const result = failure(await addPackage(h.context, other))
    expect(result.text).toBe(
      'The workbench refused the request. - A package request waits for the designer. Wait for its answer.',
    )
    expect(h.inputs('agent/ask')).toHaveLength(1)
    expect(h.context.session.openRequest).toMatchObject({ range: ARGS.range, side: ARGS.side })
  })

  it('ends with SESSION_CLOSED when the session closes during the install after Allow', async () => {
    const h = await start()
    const call = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    h.close()
    expect(failure(await within(call, WAIT_MS)).text).toBe(SESSION_CLOSED)
  })

  it('gives pending with the stage installing while the install runs, and the join gives the final result', async () => {
    const h = await start({ callLimitMs: 300 })
    const first = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    const add = await h.changed('packages/add')
    const pending = success(await within(first, WAIT_MS))
    expect(pending.value).toEqual({
      ok: false,
      pending: true,
      stage: 'installing',
      seq: add.seq,
      name: 'noise',
      side: 'product',
    })
    expect(pending.text).toBe(PENDING_INSTALLING)
    expect(h.context.session.openRequest).toMatchObject({ stage: 'installing', addSeq: add.seq })
    const second = addPackage(h.context, ARGS)
    await h.reportInstalled()
    expect(success(await within(second, WAIT_MS)).value).toMatchObject({
      version: '1.0.0',
      install: 'installed',
      seq: add.seq,
    })
    expect(h.inputs('packages/add')).toHaveLength(1)
    expect(h.inputs('agent/ask')).toHaveLength(1)
    expect(h.view).toHaveBeenCalledTimes(1)
  })

  it('gives the install result at once when the install ended between two calls', async () => {
    const h = await start({ callLimitMs: 300 })
    const first = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    expect(success(await within(first, WAIT_MS)).value.pending).toBe(true)
    await h.reportInstalled()
    expect(success(await addPackage(h.context, ARGS)).value).toMatchObject({ install: 'installed' })
    expect(h.inputs('packages/add')).toHaveLength(1)
  })

  it('gives the failed install at once when it ended between two calls', async () => {
    const h = await start({ callLimitMs: 300 })
    const first = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    expect(success(await within(first, WAIT_MS)).value.pending).toBe(true)
    await h.reportFailed()
    expect(failure(await addPackage(h.context, ARGS)).value).toMatchObject({ install: 'failed' })
  })

  it('gives the error of the install limit on the next call when the install passes its limit', async () => {
    const h = await start({ callLimitMs: 300, installLimitMs: 300 })
    const first = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    expect(success(await within(first, WAIT_MS)).value).toMatchObject({ pending: true, stage: 'installing' })
    const second = failure(await within(addPackage(h.context, ARGS), WAIT_MS))
    expect(second.text).toBe('The install did not end in 360 seconds. The package stays in product/package.json.')
    expect(h.inputs('packages/add')).toHaveLength(1)
    expect(h.context.session.openRequest).toBeUndefined()
  })

  it('asks again for a different package after the open request ended', async () => {
    const h = await start({ callLimitMs: 300 })
    expect(success(await addPackage(h.context, ARGS)).value.pending).toBe(true)
    await h.answer(h.inputs('agent/ask')[0]?.seq, 'deny')
    const other = addPackage(h.context, { ...ARGS, name: 'png' })
    await h.asked(2)
    expect(h.inputs('agent/ask')[1]?.payload).toMatchObject({ name: 'png' })
    expect(h.context.session.openRequest).toMatchObject({ name: 'png' })
    h.close()
    await other
  })

  it('ends a waiting call at the close of the session, and does not give pending', async () => {
    const h = await start({ callLimitMs: 60_000 })
    const call = addPackage(h.context, ARGS)
    await h.asked()
    h.close()
    expect(failure(await within(call, WAIT_MS)).text).toBe(SESSION_CLOSED)
  })

  it('gives pending with the stage waiting when the view ends after the limit of the call', async () => {
    const h = await start({ callLimitMs: 100 })
    let release: () => void = () => undefined
    h.view.mockImplementation(
      ({ signal }) =>
        new Promise<ViewResult>((resolve) => {
          release = () => {
            resolve(OK_VIEW)
          }
          signal.addEventListener('abort', () => {
            resolve({ ok: false, reason: 'The view was stopped.' })
          })
        }),
    )
    const call = addPackage(h.context, ARGS)
    await vi.waitFor(() => {
      expect(h.view).toHaveBeenCalled()
    })
    // eslint-disable-next-line wishem/no-fixed-wait -- holds the call past its limit, which has no event
    await new Promise((resolve) => setTimeout(resolve, 150))
    release()
    const result = success(await within(call, WAIT_MS))
    const seq = await h.asked()
    expect(result.value).toEqual({ ok: false, pending: true, stage: 'waiting', seq, name: 'noise', side: 'product' })
    expect(h.inputs('agent/ask')).toHaveLength(1)
    expect(h.request(seq)?.status).toBe('waiting')
  })

  it('joins a call that starts while the first call reads the view', async () => {
    const h = await start({ callLimitMs: 60_000 })
    const first = addPackage(h.context, ARGS)
    const second = addPackage(h.context, ARGS)
    await h.answer(await h.asked(), 'allow')
    await h.changed('packages/add')
    await h.reportInstalled()
    const expected = { version: '1.0.0', install: 'installed' }
    expect(success(await within(first, WAIT_MS)).value).toMatchObject(expected)
    expect(success(await within(second, WAIT_MS)).value).toMatchObject(expected)
    expect(h.inputs('agent/ask')).toHaveLength(1)
    expect(h.inputs('packages/add')).toHaveLength(1)
    expect(h.view).toHaveBeenCalledTimes(1)
  })

  it('gives the same result to two calls that join after pending', async () => {
    const h = await start({ callLimitMs: 300 })
    expect(success(await addPackage(h.context, ARGS)).value.pending).toBe(true)
    const second = addPackage(h.context, ARGS)
    const third = addPackage(h.context, ARGS)
    await h.answer(h.inputs('agent/ask')[0]?.seq, 'allow')
    await h.changed('packages/add')
    await h.reportInstalled()
    const expected = { version: '1.0.0', install: 'installed' }
    expect(success(await within(second, WAIT_MS)).value).toMatchObject(expected)
    expect(success(await within(third, WAIT_MS)).value).toMatchObject(expected)
    expect(h.inputs('agent/ask')).toHaveLength(1)
    expect(h.inputs('packages/add')).toHaveLength(1)
  })

  it('sends one packages/add for two joins of one answer and a join while the send is held', async () => {
    const h = await start({ callLimitMs: 300 })
    expect(success(await addPackage(h.context, ARGS)).value.pending).toBe(true)
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const hold = vi.fn((_tool: string) => gate)
    const context = { ...h.context, callLimitMs: WAIT_MS, holdBeforeSubmit: hold }
    const second = addPackage(context, ARGS)
    const third = addPackage(context, ARGS)
    await h.answer(h.inputs('agent/ask')[0]?.seq, 'allow')
    await vi.waitFor(() => {
      expect(hold).toHaveBeenCalled()
    })
    const fourth = addPackage(context, ARGS)
    // One timer turn, so that a join with no guard ends while the send is held.
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: a join with no guard ends in it
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(h.inputs('packages/add')).toEqual([])
    release()
    await h.changed('packages/add')
    await h.reportInstalled()
    const expected = { version: '1.0.0', install: 'installed' }
    expect(success(await within(second, WAIT_MS)).value).toMatchObject(expected)
    expect(success(await within(third, WAIT_MS)).value).toMatchObject(expected)
    expect(success(await within(fourth, WAIT_MS)).value).toMatchObject(expected)
    expect(hold).toHaveBeenCalledTimes(1)
    expect(h.inputs('packages/add')).toHaveLength(1)
  })

  it('forgets an ended request at a call for a different package that sends no ask', async () => {
    const h = await start({ callLimitMs: 300 })
    expect(success(await addPackage(h.context, ARGS)).value.pending).toBe(true)
    await h.answer(h.inputs('agent/ask')[0]?.seq, 'deny')
    h.view.mockResolvedValueOnce({ ok: false, reason: 'No network.' })
    failure(await addPackage(h.context, { ...ARGS, name: 'png' }))
    expect(success(await addPackage(h.context, ARGS)).value.pending).toBe(true)
    expect(h.inputs('agent/ask')).toHaveLength(2)
  })

  it.each([
    ['not-running', 'The workbench is stopping, so the change was not made.'],
    ['not-permitted', 'The wish session is closed.'],
    ['invalid', 'The store refused the change.\n- No.'],
    ['no-subsystem', 'The hub refused the change.\n- No.'],
  ])('gives the text of a packages/add that the hub refuses with %s', async (reason, expected) => {
    const h = await start()
    const refusal = { ok: false, reason, problems: [{ message: 'No.' }] } as unknown as SubmitResult
    const port: Port = Object.assign(Object.create(h.context.port) as Port, {
      submit: (input: Input) =>
        input.type === 'packages/add' ? Promise.resolve(refusal) : h.context.port.submit(input),
    })
    const call = addPackage({ ...h.context, port }, ARGS)
    await h.answer(await h.asked(), 'allow')
    expect(failure(await within(call, WAIT_MS)).text).toBe(expected)
  })

  it.each([
    ['not-running', 'The workbench is stopping, so the change was not made.'],
    ['not-permitted', 'The wish session is closed.'],
  ])('gives the text of an agent/ask that the hub refuses with %s', async (reason, expected) => {
    const h = await start()
    const refusal = { ok: false, reason, problems: [] } as unknown as SubmitResult
    const port: Port = Object.assign(Object.create(h.context.port) as Port, {
      submit: () => Promise.resolve(refusal),
    })
    expect(failure(await addPackage({ ...h.context, port }, ARGS)).text).toBe(expected)
  })

  it('holds before agent/ask until the test releases the hold', async () => {
    const h = await start()
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const hold = vi.fn((_tool: string) => gate)
    const call = addPackage({ ...h.context, holdBeforeSubmit: hold }, ARGS)
    await vi.waitFor(() => {
      expect(hold).toHaveBeenCalledWith('addPackage')
    })
    expect(h.inputs('agent/ask')).toEqual([])
    release()
    await h.asked()
    h.close()
    await call
  })
})

describe('removePackage', () => {
  const ARGS_REMOVE = { name: 'noise', side: 'product' } as const

  it('sends packages/remove with the source of the wish and no request', async () => {
    const h = await start({ dependencies: { noise: '^1.0.0' } })
    const call = removePackage(h.context, ARGS_REMOVE)
    const remove = await h.changed('packages/remove')
    expect(remove.source).toBe(h.wish)
    expect(remove.payload).toEqual({ name: 'noise', side: 'product' })
    await h.reportInstalled({ workbench: {}, product: {} })
    const result = success(await within(call, WAIT_MS))
    expect(result.value).toEqual({ ok: true, seq: remove.seq, name: 'noise', side: 'product', install: 'installed' })
    expect(h.inputs('agent/ask')).toEqual([])
    expect(h.view).not.toHaveBeenCalled()
  })

  it('removes a devDependency too', async () => {
    const h = await start()
    await h.storage.submit(
      packagesInputs.setFiles({
        'product/package.json': `${JSON.stringify({ name: 'product', devDependencies: { noise: '^1.0.0' } })}\n`,
      }),
    )
    const call = removePackage(h.context, ARGS_REMOVE)
    await h.changed('packages/remove')
    await h.reportInstalled({ workbench: {}, product: {} })
    expect(success(await within(call, WAIT_MS)).value).toMatchObject({ ok: true, install: 'installed' })
  })

  it('names each script that imports the package, in the order of the paths', async () => {
    const h = await start({
      dependencies: { noise: '^1.0.0' },
      code: {
        'scripts/Count.ts': "import { step } from 'noise'\nexport default {}\n",
        'scripts/Alpha.ts': "import noise from 'noise/sub'\n",
        'scripts/Other.ts': "import { x } from 'other'\n",
        'views/Count.tsx': "import { step } from 'noise'\n",
        'scripts/Count.script.json': '{}',
      },
    })
    const call = removePackage(h.context, ARGS_REMOVE)
    await h.changed('packages/remove')
    await h.reportInstalled({ workbench: {}, product: {} })
    const result = success(await within(call, WAIT_MS))
    expect(result.value.warnings).toEqual([
      'scripts/Alpha.ts imports noise. It fails to load after Stop and Run, or after a restart of the workbench.',
      'scripts/Count.ts imports noise. It fails to load after Stop and Run, or after a restart of the workbench.',
    ])
  })

  it('does not name a kept play-test or a view that holds the name of the package', async () => {
    const h = await start({
      dependencies: { noise: '^1.0.0' },
      code: {
        'scripts/Count.ts': "import { step } from 'noise'\nexport default {}\n",
        'tests/count-adds-one.playtest.json': `{"rule":"import { x } from 'noise'"}\n`,
      },
    })
    const call = removePackage(h.context, ARGS_REMOVE)
    await h.changed('packages/remove')
    await h.reportInstalled({ workbench: {}, product: {} })
    const result = success(await within(call, WAIT_MS))
    expect(result.value.warnings).toEqual([
      'scripts/Count.ts imports noise. It fails to load after Stop and Run, or after a restart of the workbench.',
    ])
  })

  it('gives no warnings key when no script imports the package', async () => {
    const h = await start({ dependencies: { noise: '^1.0.0' }, code: { 'scripts/Count.ts': 'export default {}\n' } })
    const call = removePackage(h.context, ARGS_REMOVE)
    await h.changed('packages/remove')
    await h.reportInstalled({ workbench: {}, product: {} })
    expect(success(await within(call, WAIT_MS)).value).not.toHaveProperty('warnings')
  })

  it('gives the error of a package that the side does not have, and sends no input', async () => {
    const h = await start()
    const result = failure(await removePackage(h.context, ARGS_REMOVE))
    expect(result.text).toBe('The product has no package noise.')
    expect(h.inputs('packages/remove')).toEqual([])
  })

  it('gives the error of the workbench side', async () => {
    const h = await start({ dependencies: { noise: '^1.0.0' } })
    expect(failure(await removePackage(h.context, { name: 'noise', side: 'workbench' })).text).toBe(
      'The workbench has no package noise.',
    )
  })

  it.each(['--registry=http://evil', '', 'a b', '../up'])('refuses the name %j and sends no input', async (name) => {
    const h = await start({ dependencies: { noise: '^1.0.0' } })
    const before = h.hub.record().length
    expect(failure(await removePackage(h.context, { name, side: 'product' })).text).toBe(packageNameProblem(name))
    expect(h.hub.record()).toHaveLength(before)
  })

  it('refuses a side that core refuses', async () => {
    const h = await start()
    expect(failure(await removePackage(h.context, { name: 'noise', side: 'staging' })).text).toBe(
      sideProblem('staging'),
    )
  })

  it('gives the error of a workbench with no part packages', async () => {
    const h = await start({ noPart: true })
    expect(failure(await removePackage(h.context, ARGS_REMOVE)).text).toBe(
      'This workbench has no packages. Start it with wishem workbench in a project.',
    )
  })

  it('gives an error with the message and the lines when the install fails', async () => {
    const h = await start({ dependencies: { noise: '^1.0.0' } })
    const call = removePackage(h.context, ARGS_REMOVE)
    await h.changed('packages/remove')
    await h.reportFailed()
    const result = failure(await within(call, WAIT_MS))
    expect(result.value).toMatchObject({ ok: false, install: 'failed', message: 'The tarball is missing.' })
  })

  it('ends the wait with the error of a hand edit during the install', async () => {
    const h = await start({ dependencies: { noise: '^1.0.0' } })
    const call = removePackage(h.context, ARGS_REMOVE)
    await h.changed('packages/remove')
    await h.storage.submit(
      packagesInputs.setFiles({ 'product/package.json': manifest('product', { edited: '^1.0.0' }) }),
    )
    expect(failure(await within(call, WAIT_MS)).text).toBe(
      'A person changed the package files during the install, so the install of noise did not end for this removal. Check the Packages panel.',
    )
  })

  it('gives SESSION_CLOSED when the session closes during the install', async () => {
    const h = await start({ dependencies: { noise: '^1.0.0' } })
    const call = removePackage(h.context, ARGS_REMOVE)
    await h.changed('packages/remove')
    h.close()
    expect(failure(await within(call, WAIT_MS)).text).toBe(SESSION_CLOSED)
  })

  it('gives the error of the install limit', async () => {
    const h = await start({ dependencies: { noise: '^1.0.0' }, installLimitMs: 300 })
    const result = failure(await within(removePackage(h.context, ARGS_REMOVE), WAIT_MS))
    expect(result.text).toBe('The install did not end in 360 seconds. noise is removed from product/package.json.')
  })
})
