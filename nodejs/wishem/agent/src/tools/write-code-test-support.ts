import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCode, createStore, isCodeFileName } from '@thrashplay/wishem-core'
import type { CodePart, CodeRole, Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, ModelSubsystem } from '@thrashplay/wishem-hub'
import { afterAll, afterEach, expect } from 'vitest'
import type { CodeChecker } from '../check/checker.js'
import { agentInputs, createWishList } from '../wishes/wish-list.js'
import type { WishPlace } from '../wishes/wish-list.js'
import { MODEL, sampleProductModel, sharedChecker, toolContext, wishemPath } from '../test-support.js'
import type { ToolContext, ToolResult } from './types.js'

export const TEST_TIMEOUT = 60_000
export const HOLD_LIMIT_MS = 20_000
// The check waits 5 s for its limit; 18 times 5.5 s is below 120 s.
export const LIMIT_TEST_TIMEOUT = 120_000

/**
 * A wait with its own limit, below the timeout of the test.
 */
export const within = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('timeout: the call did not reach the hold'))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })
export const SCRIPTS = wishemPath('sample-product/scripts')
export const VIEWS = wishemPath('sample-product/views/react')
export const WB_VIEWS = wishemPath('workbench-app/src/views')
export const WB_SCRIPTS = wishemPath('workbench/scripts')
export const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
export const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
export const COUNT_COMPONENT = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
export const SPRITE = 'ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93'
export const IMAGE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2'
export const BYTES_FIELD = 'fld_88820135-b958-4773-8066-73a2691fafa5'
export const IMAGE_FIELD = 'fld_f2d89e57-4d4d-40a1-83b6-872b605cb182'

export const COUNT_TEN =
  "import type { Handlers } from './Count.script.gen.js'\n\nexport default {\n  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 10 } : undefined),\n} satisfies Handlers\n"
export const COLOR_WRONG =
  "import type { Handlers } from './Color.script.gen.js'\nexport default { 'time/advance': () => ({ color: 1 }) } satisfies Handlers\n"
export const HOLD =
  "import type { Handlers } from './Hold.script.gen.js'\n\nexport default {\n  'time/advance': () => undefined,\n} satisfies Handlers\n"
export const PULSE =
  "import type { ViewTools } from '@thrashplay/wishem-renderer-react'\n\ninterface Props {\n  count: number | undefined\n  wishem: ViewTools\n}\n\nconst Pulse = ({ count }: Props) => (count === undefined ? null : <p>Pulse {count}</p>)\n\nexport default Pulse\n"
export const PULSE_IMAGE =
  "import type { ViewTools } from '@thrashplay/wishem-renderer-react'\n\ninterface Props {\n  bytes: string | undefined\n  wishem: ViewTools\n}\n\nconst Pulse = ({ bytes }: Props) => <p>Pulse {bytes === undefined ? 'none' : 'image'}</p>\n\nexport default Pulse\n"
export const COUNT_VIEW_WRONG =
  "import type { ViewTools } from '@thrashplay/wishem-renderer-react'\nimport type { Values } from './Count.view.gen.ts'\n\nconst Count = ({ wishem }: { count: number | undefined; wishem: ViewTools<Values> }) => (\n  <button onClick={() => void wishem.setField('count', 'ten')} />\n)\n\nexport default Count\n"

export const hubs: Hub[] = []
export const checkers: CodeChecker[] = []
export const dirs: string[] = []
export const shared = sharedChecker()

afterAll(async () => {
  await shared.close()
})

afterEach(async () => {
  for (const hub of hubs.splice(0)) {
    if (hub.status === 'running') {
      hub.stop()
    }
  }
  for (const checker of checkers.splice(0)) {
    await checker.close()
  }
  for (const dir of dirs.splice(0)) {
    await rm(dir, { recursive: true, force: true })
  }
})

export const load = async (folder: string, role: CodeRole): Promise<Record<string, string>> => {
  const files: Record<string, string> = {}
  for (const name of (await readdir(folder)).sort()) {
    if (isCodeFileName(role, name)) {
      files[`${role}/${name}`] = await readFile(join(folder, name), 'utf8')
    }
  }
  return files
}

export const tempDir = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'wishem-write-code-'))
  dirs.push(dir)
  return dir
}

export interface Setup {
  /**
   * Replaces or removes (null) files of the part `product-code`.
   */
  productFiles?: Record<string, string | null>
  folders?: ToolContext['folders']
  checker?: CodeChecker
  noProduct?: boolean
  isOpen?: () => boolean
  holdBeforeSubmit?: (tool: string) => Promise<void>
  /**
   * Adds the part `agent` with an entry of the wish of the session at this place.
   */
  place?: WishPlace
  wishText?: string
  /**
   * Model subsystems that the hub holds besides the stores and the code parts.
   */
  subsystems?: readonly ModelSubsystem[]
}

export interface Rig {
  hub: Hub
  context: ToolContext
  productCode: () => CodePart
}

export const rig = async (setup: Setup = {}): Promise<Rig> => {
  const product = await load(SCRIPTS, 'scripts')
  Object.assign(product, await load(VIEWS, 'views'))
  for (const [path, text] of Object.entries(setup.productFiles ?? {})) {
    if (text === null) {
      Reflect.deleteProperty(product, path)
    } else {
      product[path] = text
    }
  }
  const workbench = { ...(await load(WB_SCRIPTS, 'scripts')), ...(await load(WB_VIEWS, 'views')) }
  const productModel: Model = await sampleProductModel()
  const hub = createHub({
    subsystems: [
      createStore({ model: MODEL }),
      ...(setup.noProduct === true ? [] : [createStore({ id: 'product', model: productModel })]),
      createCode({ id: 'code', files: workbench }),
      createCode({ id: 'product-code', files: product }),
      ...(setup.place === undefined ? [] : [createWishList()]),
      ...(setup.subsystems ?? []),
    ],
  })
  hub.start()
  hubs.push(hub)
  const checker = setup.checker ?? shared.get()
  const base = toolContext(
    hub,
    setup.folders ?? {
      workbench: { views: WB_VIEWS, scripts: WB_SCRIPTS },
      product: { views: VIEWS, scripts: SCRIPTS },
    },
    checker,
  )
  const context: ToolContext = {
    ...base,
    ...(setup.isOpen === undefined ? {} : { isOpen: setup.isOpen }),
    ...(setup.holdBeforeSubmit === undefined ? {} : { holdBeforeSubmit: setup.holdBeforeSubmit }),
  }
  if (setup.place !== undefined) {
    const page = hub.attach({ id: 'page', kind: 'input' })
    const sent = await page.submit(
      agentInputs.wish({ wish: context.wish, text: setup.wishText ?? 'A wish.', place: setup.place }),
    )
    expect(sent.ok).toBe(true)
  }
  return { hub, context, productCode: () => hub.read()['product-code'] as CodePart }
}

/**
 * A checker that records its calls and uses the real checker.
 */
export const recording = () => {
  const real = shared.get()
  const calls: Parameters<CodeChecker['checkCode']>[] = []
  const checker: CodeChecker = {
    checkCode: (...args) => {
      calls.push(args)
      return real.checkCode(...args)
    },
    resolvePackage: (...args) => real.resolvePackage(...args),
    close: () => real.close(),
  }
  return { checker, calls }
}

export const failing = (error: Error): CodeChecker => ({
  checkCode: () => Promise.reject(error),
  resolvePackage: () => Promise.resolve([]),
  close: () => Promise.resolve(),
})

export const errorText = (result: ToolResult): string => {
  expect(result.ok).toBe(false)
  return result.ok ? '' : result.text
}

export const WISH_SOURCE = /^wish-[0-9a-f-]{36}$/

export const wishInputs = (r: Rig) => r.hub.record().filter((input) => WISH_SOURCE.test(input.source))

export const NO_SET_FILES = (r: Rig) => r.hub.record().filter((input) => input.type.endsWith('/set-files'))
