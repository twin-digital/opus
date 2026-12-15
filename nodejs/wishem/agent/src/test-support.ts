import { randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { createByteIndex, createCode, createStore, isCodeFileName, storeInputs } from '@thrashplay/wishem-core'
import type { CodePart, CodeRole, Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, ModelSubsystem, Port } from '@thrashplay/wishem-hub'
import type { AgentAdapter } from './adapters/types.js'
import { createCodeChecker } from './check/checker.js'
import type { CodeChecker } from './check/checker.js'
import { attachAgent } from './runner/attach.js'
import type { AgentOptions, AgentRunner } from './runner/attach.js'
import { startToolServer } from './tool-server.js'
import type { PlayTestOptions, ToolContext } from './tools/types.js'
import type { ToolServer, ToolServerOptions, WishSession } from './tool-server.js'
import { newWishId } from './wish-id.js'
import { AGENT_ID } from './wishes/ids.js'
import { agentInputs, createWishList } from './wishes/wish-list.js'
import type { AgentPart, WishEntry, WishPayload } from './wishes/wish-list.js'

export const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
export const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'

export const MODEL: Model = {
  assets: [],
  definitions: [{ id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] }],
  entities: [],
}

/**
 * A component type of the workbench with no view. `addTryType` adds it.
 */
export const TRY_TYPE = 'ct_7d1e4b52-3a9c-4f06-b8d2-5c0a9e6f1b47'

/**
 * The arguments of `writeView` for the view `TryCompare` of the workbench.
 */
export const TRY_VIEW = {
  target: 'workbench',
  name: 'TryCompare',
  code: 'const TryCompare = () => <p>try</p>\n\nexport default TryCompare\n',
  sidecar: { componentType: TRY_TYPE },
} as const

/**
 * Adds `TRY_TYPE` to the workbench through a port that is not of a wish.
 */
export const addTryType = async (port: Pick<Port, 'submit'>): Promise<void> => {
  const added = await port.submit(
    storeInputs('store').addComponentType({ componentType: { id: TRY_TYPE, label: 'Try', fields: [] } }),
  )
  if (!added.ok) {
    throw new Error(`The type was not added: ${JSON.stringify(added.problems)}`)
  }
}

const WISHEM = new URL('../../', import.meta.url)

/**
 * The absolute path of a folder of the Wishem packages, for example `sample-product/scripts`.
 */
export const wishemPath = (relative: string): string => fileURLToPath(new URL(relative, WISHEM))

/**
 * The model of a model folder with no asset.
 */
export const modelOf = async (folder: string): Promise<Model> => {
  const names = (await readdir(join(folder, 'definitions'))).sort()
  const definitions = await Promise.all(
    names.map(async (name) => JSON.parse(await readFile(join(folder, 'definitions', name), 'utf8')) as unknown),
  )
  const state = JSON.parse(await readFile(join(folder, 'state.json'), 'utf8')) as { entities: unknown[] }
  return { assets: [], definitions, entities: state.entities } as Model
}

/**
 * The model of the sample product, read from its model folder.
 */
export const sampleProductModel = (): Promise<Model> => modelOf(wishemPath('sample-product/model/'))

const loadRole = (folder: string | undefined, role: CodeRole): Record<string, string> => {
  const files: Record<string, string> = {}
  if (folder === undefined) {
    return files
  }
  for (const name of readdirSync(folder).sort()) {
    if (isCodeFileName(role, name) && lstatSync(join(folder, name)).isFile()) {
      files[`${role}/${name}`] = readFileSync(join(folder, name), 'utf8')
    }
  }
  return files
}

/**
 * The code parts `code` and `product-code`, made from the files of the folders of each target.
 */
export const codeSubsystems = (folders: ToolContext['folders']) =>
  [
    createCode({
      id: 'code',
      files: {
        ...loadRole(folders.workbench?.scripts, 'scripts'),
        ...loadRole(folders.workbench?.views, 'views'),
      },
    }),
    createCode({
      id: 'product-code',
      files: {
        ...loadRole(folders.product?.scripts, 'scripts'),
        ...loadRole(folders.product?.views, 'views'),
        ...loadRole(folders.product?.tests, 'tests'),
      },
    }),
  ] as const

/**
 * A tool context for a hub, with a new input port.
 */
export interface SharedChecker {
  /**
   * The checker of the file. It starts its process at the first check.
   */
  get: () => CodeChecker
  /**
   * The process ID of each check that started.
   */
  started: number[]
  close: () => Promise<void>
}

/**
 * One checker for all tests of a file, with the IDs of its processes. A test that checks a start or an end of the process
 * makes its own checker.
 */
export const sharedChecker = (): SharedChecker => {
  let checker: CodeChecker | undefined
  const started: number[] = []
  return {
    get: () => (checker ??= createCodeChecker({ onStarted: (pid) => started.push(pid) })),
    started,
    close: async () => {
      await checker?.close()
      checker = undefined
    },
  }
}

export const toolContext = (
  hub: Hub,
  folders: ToolContext['folders'] = {},
  checker: CodeChecker = createCodeChecker(),
): ToolContext => {
  const wish = `wish-${randomUUID()}`
  return {
    port: hub.attach({ id: wish, kind: 'input' }),
    wish,
    stores: { workbench: 'store', product: 'product' },
    folders,
    bytes: {},
    byteIndexes: { workbench: 'bytes', product: 'product-bytes' },
    codeParts: { workbench: 'code', product: 'product-code' },
    guideFolder: '',
    packagesPart: 'packages',
    checker,
    whenClosed: new Promise<void>(() => undefined),
    session: {},
    isOpen: () => true,
    record: () => hub.record(),
    setAnswer: () => undefined,
  }
}

export interface Fixture {
  hub: Hub
  server: ToolServer
  guideFolder: string
  stop(): Promise<void>
}

/**
 * The fault that `holdingUpdate` holds for the input `seq`.
 */
export const heldAt = (seq: number) => ({
  script: 'Generator',
  event: 'changed',
  entity: 'e_1',
  component: 'c_1',
  message: 'The byte index "product-bytes" has no bytes with that hash',
  seq,
})

/**
 * A part `update` that holds the fault of the first `product/set-field` input. The held fault has a `reference` too.
 */
export const holdingUpdate = (): ModelSubsystem<{ fault: unknown }> => ({
  id: 'update',
  inputs: ['product/set-field'],
  initial: { fault: null },
  apply: (part, input) => (part.fault === null ? { fault: { ...heldAt(input.seq), reference: 'target' } } : part),
})

/**
 * A hub with a store, code parts, a tool server on port 0, and a guide folder of `mkdtemp`.
 */
export const startFixture = async (
  options: Partial<ToolServerOptions> & {
    model?: Model
    product?: Model
    /**
     * The files of each code part, by the ID of the part.
     */
    code?: Readonly<Record<string, CodePart>>
    /**
     * Model subsystems that the hub holds besides the stores and the code parts.
     */
    subsystems?: readonly ModelSubsystem[]
  } = {},
): Promise<Fixture> => {
  const { model = MODEL, product, code = {}, subsystems = [], ...serverOptions } = options
  const guideFolder = await mkdtemp(join(tmpdir(), 'wishem-agent-'))
  await writeFile(join(guideFolder, 'model-contract.md'), '# Model contract\n\nThe model has entities.\n')
  const stores = [
    createStore({ model }),
    ...(product === undefined ? [] : [createStore({ id: 'product', model: product })]),
    ...(serverOptions.folders === undefined ? [] : codeSubsystems(serverOptions.folders)).filter(
      (part) => !Object.hasOwn(code, part.id),
    ),
    ...Object.entries(code).map(([id, files]) => createCode({ id, files })),
    ...subsystems,
  ]
  const hub = createHub({ subsystems: stores })
  hub.start()
  const server = await startToolServer({ hub, folders: {}, guideFolder, ...serverOptions })
  return {
    hub,
    server,
    guideFolder,
    stop: async () => {
      try {
        await server.close()
        if (hub.status === 'running') {
          hub.stop()
        }
      } finally {
        await rm(guideFolder, { recursive: true, force: true })
      }
    },
  }
}

export interface Connection {
  client: Client
  close(): Promise<void>
}

export const connect = async (session: Pick<WishSession, 'url' | 'token'>): Promise<Connection> => {
  const client = new Client({ name: 'test', version: '0.0.0' })
  const transport = new StreamableHTTPClientTransport(new URL(session.url), {
    requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
  })
  await client.connect(transport)
  return { client, close: () => client.close() }
}

/**
 * The port of a URL.
 */
export const portOf = (url: string): number => Number(new URL(url).port)

export const COUNTER_COMPONENT = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
export const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
export const SPRITE_TYPE = 'ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93'

/**
 * A script of the sample product that adds 10 at each tick.
 */
export const COUNT_TEN =
  "import type { Handlers } from './Count.script.gen.js'\n\nexport default {\n  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 10 } : undefined),\n} satisfies Handlers\n"

/**
 * A new script that does nothing.
 */
export const HOLD =
  "import type { Handlers } from './Hold.script.gen.js'\n\nexport default {\n  'time/advance': () => undefined,\n} satisfies Handlers\n"

/**
 * The call of the tool `writeScript` for the script `Count` of the product.
 */
export const WRITE_COUNT = { tool: 'writeScript', arguments: { target: 'product', name: 'Count', code: COUNT_TEN } }

/**
 * The call of the tool `editScript` that changes `count + 1` to `count + 5` in the script `Count` of the product.
 */
export const EDIT_COUNT = {
  tool: 'editScript',
  arguments: { target: 'product', name: 'Count', edits: [{ old: 'count + 1', new: 'count + 5' }] },
}

/**
 * The call of the tool `writeScript` for the new script `Hold` of the product.
 */
export const WRITE_HOLD = {
  tool: 'writeScript',
  arguments: {
    target: 'product',
    name: 'Hold',
    code: HOLD,
    sidecar: { componentType: SPRITE_TYPE },
    wish: 'The sprite holds still.',
  },
}

/**
 * The call of the tool `setField` for the count of the product.
 */
export const SET_COUNT = {
  tool: 'setField',
  arguments: { target: 'product', component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 5 },
}

/**
 * The flag PF_EXITING of a process: the process closed its files and is ending.
 */
export const PF_EXITING = 0x4

/**
 * Reads the state, the process group, and the flags from the text of `/proc/<pid>/stat`.
 */
export const parseStat = (text: string): { state: string; pgrp: number; flags: number } => {
  const rest = text.slice(text.lastIndexOf(')') + 2).split(' ')
  return { state: rest[0] ?? '', pgrp: Number(rest[2]), flags: Number(rest[6]) }
}

/**
 * A process has ended when its state is Z or its flags have PF_EXITING.
 */
export const processEnded = (text: string): boolean => {
  const { state, flags } = parseStat(text)
  return state === 'Z' || (flags & PF_EXITING) !== 0
}

/**
 * A process has ended when `/proc/<pid>` is gone or `processEnded` is true for its stat text.
 */
export const pidEnded = (pid: number): boolean => {
  try {
    return processEnded(readFileSync(`/proc/${String(pid)}/stat`, 'utf8'))
  } catch {
    return true
  }
}

/**
 * Waits for a promise, and throws when the limit passes.
 */
export const within = <T>(promise: Promise<T>, ms = 30_000): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('within: the limit passed'))
    }, ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })

/**
 * Checks once, and then after each `applied` event of the port, until `check` gives a value that is not `undefined`.
 * Throws when the limit passes.
 */
export const waitFor = <T>(port: Pick<Port, 'subscribe'>, check: () => T | undefined, ms = 30_000): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    let unsubscribe: () => void = () => undefined
    const timer = setTimeout(() => {
      settle(() => {
        reject(new Error('waitFor: the limit passed'))
      })
    }, ms)
    const settle = (finish: () => void): void => {
      unsubscribe()
      clearTimeout(timer)
      finish()
    }
    const test = (): boolean => {
      try {
        const value = check()
        if (value !== undefined) {
          settle(() => {
            resolve(value)
          })
          return true
        }
      } catch (error) {
        settle(() => {
          reject(error instanceof Error ? error : new Error(String(error)))
        })
        return true
      }
      return false
    }
    if (test()) {
      return
    }
    unsubscribe = port.subscribe((event) => {
      if (event.type === 'applied') {
        test()
      }
    })
  })

export interface AgentFixture {
  hub: Hub
  server: ToolServer
  /**
   * A page: an input port that sends `agent/*` inputs.
   */
  page: Port
  /**
   * An input port of a person, with the source `code-storage`.
   */
  person: Port
  runner: AgentRunner
  /**
   * The lines that the agent subsystem wrote to the terminal.
   */
  logs: string[]
  part(): AgentPart
  entry(wish: string): WishEntry | undefined
  /**
   * Sends `agent/wish` with a new wish ID and gives the ID.
   */
  wish(text?: string, extra?: Partial<WishPayload>): Promise<string>
  /**
   * Waits until the entry of the wish has a status that is not `running` or `stopping`, and the subsystem wrote the
   * terminal line of the end.
   */
  ended(wish: string): Promise<WishEntry>
  stop(): Promise<void>
}

export interface AgentFixtureOptions {
  adapter: AgentAdapter
  timeoutMs?: number
  checkpointInterval?: number
  recordLimit?: number
  rewindSources?: readonly string[]
  /**
   * Model subsystems that the hub holds besides the standard ones.
   */
  subsystems?: readonly ModelSubsystem[]
  /**
   * The folder of the kept play-tests of the product. Default: none.
   */
  productTests?: string
  /**
   * The options of the tool `playTest`. Default: none.
   */
  playTest?: PlayTestOptions
  /**
   * The option `onTimes` of the agent subsystem. Default: none.
   */
  onTimes?: AgentOptions['onTimes']
  /**
   * The packages that a view of the workbench imports. Default: none.
   */
  viewPackages?: Readonly<Record<string, string>>
}

/**
 * A hub with the stores, the byte indexes, the code parts of the sample folders, the wish list, a fake construct
 * list, a tool server, and the agent subsystem.
 */
export const startAgentFixture = async (options: AgentFixtureOptions): Promise<AgentFixture> => {
  const folders = {
    workbench: {
      scripts: wishemPath('workbench/scripts'),
      views: wishemPath('workbench-app/src/views'),
      ...(options.viewPackages === undefined ? {} : { viewPackages: options.viewPackages }),
    },
    product: {
      scripts: wishemPath('sample-product/scripts'),
      views: wishemPath('sample-product/views/react'),
      ...(options.productTests === undefined ? {} : { tests: options.productTests }),
    },
  }
  const hub = createHub({
    subsystems: [
      createStore({ model: MODEL }),
      createStore({ id: 'product', model: await sampleProductModel() }),
      createByteIndex({ id: 'bytes' }),
      createByteIndex({ id: 'product-bytes' }),
      ...codeSubsystems(folders),
      { id: 'constructs', inputs: ['constructs/start'], initial: {}, apply: (part: unknown) => part },
      createWishList(),
      ...(options.subsystems ?? []),
    ],
    ...(options.checkpointInterval === undefined ? {} : { checkpointInterval: options.checkpointInterval }),
    ...(options.recordLimit === undefined ? {} : { recordLimit: options.recordLimit }),
    ...(options.rewindSources === undefined ? {} : { rewindSources: options.rewindSources }),
  })
  hub.start()
  const page = hub.attach({ id: 'page', kind: 'input' })
  const person = hub.attach({ id: 'code-storage', kind: 'input' })
  const server = await startToolServer({
    hub,
    folders,
    ...(options.playTest === undefined ? {} : { playTest: options.playTest }),
  })
  const logs: string[] = []
  const logListeners = new Set<() => void>()
  const logged = (wish: string): Promise<void> =>
    new Promise((resolve) => {
      const has = () => logs.some((line) => new RegExp(`wish ${wish} (done|stopped|failed)`).test(line))
      if (has()) {
        resolve()
        return
      }
      const listener = () => {
        if (has()) {
          logListeners.delete(listener)
          resolve()
        }
      }
      logListeners.add(listener)
    })
  const runner = attachAgent({
    hub,
    tools: server,
    adapter: options.adapter,
    log: (line) => {
      logs.push(line)
      for (const listener of [...logListeners]) {
        listener()
      }
    },
    ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
    ...(options.onTimes === undefined ? {} : { onTimes: options.onTimes }),
  })
  const part = () => hub.read()[AGENT_ID] as AgentPart
  const entry = (wish: string) => part().wishes.find((item) => item.wish === wish)
  return {
    hub,
    server,
    page,
    person,
    runner,
    logs,
    part,
    entry,
    wish: async (text = 'make the count faster', extra = {}) => {
      const wish = newWishId()
      const result = await page.submit(agentInputs.wish({ wish, text, ...extra }))
      if (!result.ok) {
        throw new Error(`The wish was rejected: ${JSON.stringify(result.problems)}`)
      }
      return wish
    },
    ended: async (wish) => {
      const found = await waitFor(page, () => {
        const current = entry(wish)
        return current !== undefined && current.status !== 'running' && current.status !== 'stopping' ?
            current
          : undefined
      })
      await within(logged(wish))
      return found
    },
    stop: async () => {
      await runner.close()
      await server.close()
      if (hub.status === 'running') {
        hub.stop()
      }
    },
  }
}
