// @vitest-environment node
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CodePart } from '@thrashplay/wishem-core'
import type { Construct } from '@thrashplay/wishem-host-nodejs'
import { hubInputs, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import { startWorkbench, type Workbench, type WorkbenchOptions } from '../scripts/start.js'

const watcher = () => {
  const self: Record<string, unknown> = {
    add: () => undefined,
    unwatch: () => undefined,
    on: () => self,
    off: () => self,
  }
  return self
}

const vite = vi.hoisted(() => ({ createServer: vi.fn() }))
const hostModule = vi.hoisted(() => ({ startConstruct: vi.fn() }))
const digestModule = vi.hoisted(() => ({ calls: 0 }))

vi.mock('vite', async (importActual) => {
  const actual = await importActual<typeof import('vite')>()
  return { searchForWorkspaceRoot: actual.searchForWorkspaceRoot, createServer: vite.createServer }
})
vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  hostModule.startConstruct.mockImplementation(actual.startConstruct)
  return { ...actual, startConstruct: hostModule.startConstruct }
})
vi.mock('@thrashplay/wishem-scripts/node', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-scripts/node')>()
  return {
    ...actual,
    codeDigests: (part: CodePart) => {
      digestModule.calls += 1
      return actual.codeDigests(part)
    },
  }
})

const here = import.meta.dirname
const baseModel = join(here, '..', '..', 'workbench', 'model')
const baseScripts = join(here, '..', '..', 'workbench', 'scripts')
const baseViews = join(here, 'views')
const sampleModel = join(here, '..', '..', 'sample-product', 'model')
const sampleScripts = join(here, '..', '..', 'sample-product', 'scripts')
const sampleViews = join(here, '..', '..', 'sample-product', 'views', 'react')
const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const APP_BAR_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'
const WAIT_LIMIT_MS = 15_000
const TEST_LIMIT_MS = 60_000

const TEST_FILE = /\.test\.[cm]?[jt]sx?$/
const keepSources = (source: string) => !TEST_FILE.test(source)

interface Sync {
  store: string
  cause: string
  written: readonly string[]
  taken: readonly string[]
}

describe('the code parts of the workbench construct', { timeout: TEST_LIMIT_MS }, () => {
  let folder = ''
  let dirs: Record<'model' | 'scripts' | 'views' | 'product' | 'pScripts' | 'pViews', string>
  let workbench: Workbench | undefined
  let construct: Promise<Construct> | undefined
  let lines: string[]
  let syncs: Sync[]
  let waiters: (() => void)[]

  const notify = () => {
    for (const waiter of [...waiters]) {
      waiter()
    }
  }

  /**
   * Waits at most `WAIT_LIMIT_MS` until the check is true. The check runs after each line and each job.
   */
  const until = (check: () => boolean, what: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters.splice(waiters.indexOf(test), 1)
        reject(new Error(`no ${what} in ${String(WAIT_LIMIT_MS)} ms`))
      }, WAIT_LIMIT_MS)
      const test = () => {
        if (check()) {
          clearTimeout(timer)
          waiters.splice(waiters.indexOf(test), 1)
          resolve()
        }
      }
      waiters.push(test)
      test()
    })

  const run = async (extra: Partial<WorkbenchOptions> = {}) => {
    workbench = await startWorkbench({
      model: dirs.model,
      views: dirs.views,
      viewTypes: false,
      port: 0,
      hubPort: 0,
      noScripts: true,
      log: (line) => {
        lines.push(line)
        notify()
      },
      onCodeSync: (store, sync) => {
        syncs.push({ store, cause: sync.cause, written: sync.written, taken: sync.taken })
        notify()
      },
      ...extra,
    })
    construct = hostModule.startConstruct.mock.results.at(-1)?.value as Promise<Construct>
    return workbench
  }

  const withProduct = (extra: Partial<WorkbenchOptions> = {}): Partial<WorkbenchOptions> => ({
    product: dirs.product,
    productScripts: dirs.pScripts,
    productViews: dirs.pViews,
    ...extra,
  })

  const hubOf = async () => (await (construct as Promise<Construct>)).hub
  const partOf = async (id: string) => (await hubOf()).read()[id] as CodePart | undefined

  const rewind = async (seq: number) => {
    const hub = await hubOf()
    const port = hub.attach({ id: 'person', kind: 'input' })
    try {
      const outcome = await port.submit(hubInputs.rewind(seq))
      expect(outcome.ok).toBe(true)
    } finally {
      port.close()
    }
  }

  /**
   * The names, the bytes, the inode numbers, and the modification times of the files of a folder.
   */
  const snapshot = (target: string) =>
    readdirSync(target)
      .sort()
      .map((name) => {
        const info = statSync(join(target, name), { bigint: true })
        return `${name}:${readFileSync(join(target, name), 'utf8')}:${String(info.ino)}:${String(info.mtimeNs)}`
      })

  const syncsOf = (store: string) => syncs.filter((sync) => sync.store === store)

  beforeEach(() => {
    lines = []
    syncs = []
    waiters = []
    digestModule.calls = 0
    vite.createServer.mockReset()
    vite.createServer.mockResolvedValue({
      listen: () => Promise.resolve(),
      httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
      close: () => Promise.resolve(),
      watcher: watcher(),
    })
    hostModule.startConstruct.mockClear()
    folder = mkdtempSync(join(tmpdir(), 'workbench-code-'))
    dirs = {
      model: join(folder, 'model'),
      scripts: join(folder, 'scripts'),
      views: join(folder, 'views'),
      product: join(folder, 'product'),
      pScripts: join(folder, 'pscripts'),
      pViews: join(folder, 'pviews'),
    }
    cpSync(baseModel, dirs.model, { recursive: true })
    cpSync(baseScripts, dirs.scripts, { recursive: true })
    cpSync(baseViews, dirs.views, { recursive: true, filter: keepSources })
    cpSync(sampleModel, dirs.product, { recursive: true })
    cpSync(sampleScripts, dirs.pScripts, { recursive: true })
    cpSync(sampleViews, dirs.pViews, { recursive: true, filter: keepSources })
  })

  afterEach(async () => {
    try {
      await workbench?.close()
    } finally {
      workbench = undefined
      construct = undefined
      rmSync(folder, { recursive: true, force: true })
    }
  })

  describe('the parts', () => {
    it('gives a link client the parts code and product-code', async () => {
      const started = await run(withProduct({ scripts: dirs.scripts, noScripts: false }))
      const channel = await webSocketChannel(new WebSocket(started.linkUrl))
      const link = await openLink(channel, [{ id: 'reader', kind: 'output' }])
      try {
        const parts = link.ports.reader.read()
        expect(Object.keys(parts.code as CodePart)).toContain('scripts/AppBar.ts')
        expect(Object.keys(parts.code as CodePart)).toContain('views/AppBar.tsx')
        expect(Object.keys(parts['product-code'] as CodePart).sort()).toEqual(
          expect.arrayContaining(['scripts/Count.ts', 'views/Count.tsx']),
        )
      } finally {
        link.close()
      }
    })

    it('has the part code and no product-code with no product', async () => {
      await run({ scripts: dirs.scripts, noScripts: false })
      const hub = await hubOf()
      expect(Object.keys(hub.read())).toContain('code')
      expect(Object.keys(hub.read())).not.toContain('product-code')
      expect(Object.keys((await partOf('code')) ?? {}).some((path) => path.startsWith('scripts/'))).toBe(true)
    })

    it('holds no script in code with --no-scripts', async () => {
      await run()
      const paths = Object.keys((await partOf('code')) as CodePart)
      expect(paths.length).toBeGreaterThan(0)
      expect(paths.filter((path) => path.startsWith('scripts/'))).toEqual([])
    })

    it('holds only the product scripts when the product has no views folder', async () => {
      await run({ product: dirs.product, productScripts: dirs.pScripts })
      const paths = Object.keys((await partOf('product-code')) as CodePart)
      expect(paths).toContain('scripts/Count.ts')
      expect(paths.filter((path) => !path.startsWith('scripts/'))).toEqual([])
    })

    it('holds only the product views when the product has no scripts folder', async () => {
      await run({ product: dirs.product, productViews: dirs.pViews })
      const paths = Object.keys((await partOf('product-code')) as CodePart)
      expect(paths).toContain('views/Count.tsx')
      expect(paths.filter((path) => !path.startsWith('views/'))).toEqual([])
    })

    it('holds only the product tests when the product has only a tests folder', async () => {
      const tests = join(folder, 'product-tests')
      mkdirSync(tests)
      writeFileSync(join(tests, 'count-adds-one.playtest.json'), '{}\n')
      writeFileSync(join(tests, 'notes.txt'), 'notes')
      await run({ product: dirs.product, productTests: tests })
      expect(Object.keys((await partOf('product-code')) as CodePart)).toEqual(['tests/count-adds-one.playtest.json'])
    })

    it('holds the tests with the scripts and the views of the product, and keeps the workbench code apart', async () => {
      const tests = join(folder, 'product-tests')
      mkdirSync(tests)
      writeFileSync(join(tests, 'count-adds-one.playtest.json'), '{}\n')
      await run(withProduct({ productTests: tests }))
      const paths = Object.keys((await partOf('product-code')) as CodePart)
      expect(paths).toEqual(
        expect.arrayContaining(['scripts/Count.ts', 'views/Count.tsx', 'tests/count-adds-one.playtest.json']),
      )
      expect(Object.keys((await partOf('code')) as CodePart).filter((path) => path.startsWith('tests/'))).toEqual([])
    })

    it('has no product-code with a product that has no code folder', async () => {
      await run({ product: dirs.product })
      expect(Object.keys((await hubOf()).read())).not.toContain('product-code')
    })
  })

  describe('the inputs and the lines', () => {
    it('records a hand edit with the source of its target', async () => {
      await run(withProduct())
      const hub = await hubOf()
      writeFileSync(
        join(dirs.views, 'AppBar.tsx'),
        `${readFileSync(join(dirs.views, 'AppBar.tsx'), 'utf8')}\n// edit\n`,
      )
      writeFileSync(
        join(dirs.pScripts, 'Count.ts'),
        `${readFileSync(join(dirs.pScripts, 'Count.ts'), 'utf8')}\n// edit\n`,
      )
      await until(
        () =>
          syncsOf('store').some((sync) => sync.taken.length > 0) && syncsOf('product').some((s) => s.taken.length > 0),
        'both hand edits',
      )
      const record = hub.record()
      expect(record.find((input) => input.source === 'code-files')?.type).toBe('code/set-files')
      expect(record.find((input) => input.source === 'product-code-files')?.type).toBe('product-code/set-files')
    })

    it('names a file that is not state with the path, and the product after "product:"', async () => {
      symlinkSync('/etc/hostname', join(dirs.views, 'Leak.ts'))
      symlinkSync('/etc/hostname', join(dirs.pViews, 'Leak.ts'))
      await run(withProduct())
      expect(lines).toContain(
        `wishem: ${join(dirs.views, 'Leak.ts')} is not kept in the state: it is not a regular file`,
      )
      expect(lines).toContain(
        `wishem: product: ${join(dirs.pViews, 'Leak.ts')} is not kept in the state: it is not a regular file`,
      )
    })

    it('refuses a view file that is not state, with the path and the reason, and the product after "product:"', async () => {
      symlinkSync('/etc/hostname', join(dirs.views, 'Leak.ts'))
      symlinkSync('/etc/hostname', join(dirs.pViews, 'Leak.ts'))
      await run(withProduct())
      const reason = 'Leak.ts: the file is not state: it is not a regular file'
      expect(lines).toContain(`wishem: ${join(dirs.views, 'Leak.ts')} is refused, so the view does not run: ${reason}`)
      expect(lines).toContain(
        `wishem: product: ${join(dirs.pViews, 'Leak.ts')} is refused, so the view does not run: ${reason}`,
      )
      const config = vite.createServer.mock.calls[0]?.[0] as { plugins: { name: string }[] }
      expect(config.plugins.map((plugin) => plugin.name)).toContain('wishem-view-files')
    })

    it('gives one hash of the scripts for many inputs that change no code', async () => {
      await run({ scripts: dirs.scripts, noScripts: false })
      const hub = await hubOf()
      const port = hub.attach({ id: 'person', kind: 'input' })
      try {
        const before = digestModule.calls
        for (let index = 0; index < 20; index += 1) {
          const outcome = await port.submit({
            type: 'store/set-field',
            payload: { component: APP_BAR_COMPONENT, field: TITLE, value: `Title ${String(index)}` },
          })
          expect(outcome.ok).toBe(true)
        }
        expect(digestModule.calls).toBe(before)
      } finally {
        port.close()
      }
    })
  })

  describe('the repair at the start', () => {
    it('puts back a moved file of each target before the check of the product scripts and the script process', async () => {
      const move = (target: string, name: string) => {
        const path = join(target, name)
        renameSync(path, join(target, `.${name}.1a2b3c4d.wishem-old`))
      }
      const bar = readFileSync(join(dirs.scripts, 'AppBar.ts'), 'utf8')
      const count = readFileSync(join(dirs.pScripts, 'Count.ts'), 'utf8')
      move(dirs.scripts, 'AppBar.ts')
      move(dirs.pScripts, 'Count.ts')
      await run(withProduct({ scripts: dirs.scripts, noScripts: false }))
      expect(readFileSync(join(dirs.scripts, 'AppBar.ts'), 'utf8')).toBe(bar)
      expect(readFileSync(join(dirs.pScripts, 'Count.ts'), 'utf8')).toBe(count)
      const put = lines.findIndex(
        (line) => line === `wishem: ${join(dirs.scripts, 'AppBar.ts')} was put back: a write of it did not end`,
      )
      const productPut = lines.findIndex(
        (line) =>
          line === `wishem: product: ${join(dirs.pScripts, 'Count.ts')} was put back: a write of it did not end`,
      )
      const host = lines.findIndex((line) => line.startsWith('wishem: workbench scripts run in the process'))
      const check = lines.findIndex((line) => line.startsWith('wishem: check:'))
      expect(put).toBeGreaterThanOrEqual(0)
      expect(productPut).toBeGreaterThanOrEqual(0)
      expect(host).toBeGreaterThan(put)
      expect(host).toBeGreaterThan(productPut)
      if (check >= 0) {
        expect(check).toBeGreaterThan(productPut)
      }
      expect(existsSync(join(dirs.scripts, '.AppBar.ts.1a2b3c4d.wishem-old'))).toBe(false)
    })
  })

  describe('a folder of the views that is only read', () => {
    const edited = () => `${readFileSync(join(dirs.views, 'AppBar.tsx'), 'utf8')}\n// edit\n`

    it('keeps a moved file at the start and prints no repair line', async () => {
      const moved = join(dirs.views, '.AppBar.tsx.1a2b3c4d.wishem-old')
      const temporary = join(dirs.views, '.AppBar.tsx.1a2b3c4d.tmp')
      writeFileSync(moved, 'moved')
      writeFileSync(temporary, 'temporary')
      await run({ writeViews: false })
      expect(readFileSync(moved, 'utf8')).toBe('moved')
      expect(readFileSync(temporary, 'utf8')).toBe('temporary')
      expect(lines.filter((line) => line.includes('put back') || line.includes('newer file'))).toEqual([])
    })

    it('follows a hand edit, and a rewind leaves the folder as it is, with one line', async () => {
      await run({ writeViews: false })
      const hub = await hubOf()
      const text = edited()
      writeFileSync(join(dirs.views, 'AppBar.tsx'), text)
      await until(() => syncsOf('store').some((sync) => sync.taken.includes('views/AppBar.tsx')), 'the edit')
      expect((await partOf('code'))?.['views/AppBar.tsx']).toBe(text)
      const after = snapshot(dirs.views)
      const edit = hub.record().find((input) => input.source === 'code-files')
      expect(edit).toBeDefined()
      const jobs = syncsOf('store').length
      await rewind((edit?.seq ?? 1) - 1)
      await until(
        () =>
          syncsOf('store').length > jobs &&
          lines.filter((line) => line.endsWith('is only read, so the state follows its files')).length > 0,
        'the job that takes the file back',
      )
      expect(snapshot(dirs.views)).toEqual(after)
      expect((await partOf('code'))?.['views/AppBar.tsx']).toBe(text)
      expect(
        lines.filter(
          (line) => line === `wishem: the folder ${dirs.views} is only read, so the state follows its files`,
        ),
      ).toHaveLength(1)
    })

    it('rewinds a product view, keeps the edit of the views only read, and keeps it after a restart', async () => {
      await run(withProduct({ writeViews: false }))
      const hub = await hubOf()
      const text = edited()
      const view = readFileSync(join(dirs.pViews, 'Count.tsx'), 'utf8')
      writeFileSync(join(dirs.views, 'AppBar.tsx'), text)
      await until(() => syncsOf('store').some((sync) => sync.taken.includes('views/AppBar.tsx')), 'the edit')
      writeFileSync(join(dirs.pViews, 'Count.tsx'), `${view}\n// edit\n`)
      await until(() => syncsOf('product').some((sync) => sync.taken.includes('views/Count.tsx')), 'the product edit')
      const first = hub.record().find((input) => input.source === 'code-files')
      await rewind((first?.seq ?? 1) - 1)
      await until(() => syncsOf('product').some((sync) => sync.written.includes('views/Count.tsx')), 'the write')
      await until(() => lines.some((line) => line.endsWith('is only read, so the state follows its files')), 'the line')
      expect(readFileSync(join(dirs.pViews, 'Count.tsx'), 'utf8')).toBe(view)
      expect(readFileSync(join(dirs.views, 'AppBar.tsx'), 'utf8')).toBe(text)
      expect((await partOf('code'))?.['views/AppBar.tsx']).toBe(text)
      expect(lines.filter((line) => line.endsWith('is only read, so the state follows its files'))).toHaveLength(1)
      await workbench?.close()
      workbench = undefined
      await run(withProduct({ writeViews: false }))
      expect((await partOf('code'))?.['views/AppBar.tsx']).toBe(text)
    })

    it('writes the file after the same rewind with the default', async () => {
      await run()
      const hub = await hubOf()
      const first = readFileSync(join(dirs.views, 'AppBar.tsx'), 'utf8')
      writeFileSync(join(dirs.views, 'AppBar.tsx'), edited())
      await until(() => syncsOf('store').some((sync) => sync.taken.includes('views/AppBar.tsx')), 'the edit')
      const edit = hub.record().find((input) => input.source === 'code-files')
      await rewind((edit?.seq ?? 1) - 1)
      await until(() => syncsOf('store').some((sync) => sync.written.includes('views/AppBar.tsx')), 'the write')
      expect(readFileSync(join(dirs.views, 'AppBar.tsx'), 'utf8')).toBe(first)
    })

    it('writes a script of the workbench with the views only read', async () => {
      await run({ writeViews: false, scripts: dirs.scripts, noScripts: false })
      const hub = await hubOf()
      const first = readFileSync(join(dirs.scripts, 'AppBar.ts'), 'utf8')
      writeFileSync(join(dirs.scripts, 'AppBar.ts'), `${first}\n// edit\n`)
      await until(() => syncsOf('store').some((sync) => sync.taken.includes('scripts/AppBar.ts')), 'the edit')
      const edit = hub.record().find((input) => input.source === 'code-files')
      await rewind((edit?.seq ?? 1) - 1)
      await until(() => syncsOf('store').some((sync) => sync.written.includes('scripts/AppBar.ts')), 'the write')
      expect(readFileSync(join(dirs.scripts, 'AppBar.ts'), 'utf8')).toBe(first)
    })

    it('writes a product view and a product script with the views of the workbench only read', async () => {
      await run(withProduct({ writeViews: false }))
      const hub = await hubOf()
      const count = readFileSync(join(dirs.pScripts, 'Count.ts'), 'utf8')
      const view = readFileSync(join(dirs.pViews, 'Count.tsx'), 'utf8')
      writeFileSync(join(dirs.pScripts, 'Count.ts'), `${count}\n// edit\n`)
      writeFileSync(join(dirs.pViews, 'Count.tsx'), `${view}\n// edit\n`)
      await until(
        () =>
          syncsOf('product').some((sync) => sync.taken.includes('scripts/Count.ts')) &&
          syncsOf('product').some((sync) => sync.taken.includes('views/Count.tsx')),
        'both edits',
      )
      const edit = hub.record().find((input) => input.source === 'product-code-files')
      await rewind((edit?.seq ?? 1) - 1)
      await until(
        () =>
          syncsOf('product').some((sync) => sync.written.includes('scripts/Count.ts')) &&
          syncsOf('product').some((sync) => sync.written.includes('views/Count.tsx')),
        'both writes',
      )
      expect(readFileSync(join(dirs.pScripts, 'Count.ts'), 'utf8')).toBe(count)
      expect(readFileSync(join(dirs.pViews, 'Count.tsx'), 'utf8')).toBe(view)
    })
  })
})
