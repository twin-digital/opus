// @vitest-environment node
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Hub } from '@thrashplay/wishem-hub'
import { buildProductInChild, type BuildProductOptions } from '@thrashplay/wishem-product-build'
import { BUILD_ID, buildInputs, type BuildPart, type BuildState } from '@thrashplay/wishem-product-build/part'
import { EXPORT_ID, exportInputs, type ExportPart, type ExportState } from '@thrashplay/wishem-windows-export/part'
import { writeFakeRelease } from '@thrashplay/wishem-windows-export/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EXPORT_DOWNLOAD_PATH } from '../scripts/export-routes.js'
import { optionsFromValues, startWorkbench, StartError, type Workbench } from '../scripts/start.js'
import { GUIDE_PATH } from './tools/page-parts.js'

const here = import.meta.dirname
const fixture = join(here, '..', 'tests', 'fixtures', 'project-build', 'my-game')

const START_MS = 90_000
const BUILD_MS = 120_000
const EXPORT_MS = 60_000
// An export of the workbench is one build and one zip.
const EXPORT_RUN_MS = BUILD_MS + EXPORT_MS
const HOLD_MS = 30_000
const FETCH_MS = 30_000
// `close()` waits for a build or an export that runs.
const CLOSE_MS = EXPORT_RUN_MS
const REMOVE_MS = 20_000
const TEST_MS = 300_000
const BOTH_TEST_MS = (START_MS + HOLD_MS + EXPORT_RUN_MS + BUILD_MS) * 1.2

/**
 * A promise that rejects when the wait is longer than `ms`.
 */
const within = <T>(what: string, promise: Promise<T>, ms: number) =>
  new Promise<T>((resolvePromise, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`no ${what} in ${String(ms)} ms`))
    }, ms)
    promise.then(resolvePromise, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/**
 * Resolves with the state of the part `id` when it is `done` or `failed`.
 */
const ended = <State extends BuildState | ExportState>(hub: Hub, id: string, ms: number) => {
  const reader = hub.attach({ id: `test-reader-${id}`, kind: 'output' })
  let off: () => void = () => undefined
  return within(
    `end of the part ${id}`,
    new Promise<State>((resolvePromise) => {
      const check = () => {
        const { state } = hub.read()[id] as { state: State }
        if (state.status === 'done' || state.status === 'failed') {
          resolvePromise(state)
        }
      }
      off = reader.subscribe(check)
      check()
    }),
    ms,
  ).finally(() => {
    off()
    reader.close()
  })
}

describe('the option --project', { timeout: TEST_MS }, () => {
  it('is read from the values and resolved', () => {
    const options = optionsFromValues({ product: 'my-game/product/model', project: 'my-game' })
    expect(options.project).toEqual({ root: resolve(process.env.INIT_CWD ?? process.cwd(), 'my-game') })
  })

  it('is absent when the value is absent', () => {
    expect(optionsFromValues({}).project).toBeUndefined()
  })

  it('needs a folder', () => {
    expect(() => optionsFromValues({ project: '' })).toThrow('--project must be a folder')
  })
})

describe('the workbench with a project', { timeout: TEST_MS }, () => {
  let folder = ''
  let root = ''
  let lines: string[] = []
  let workbench: Workbench | undefined
  // Ends each held build, so that `close()` does not wait for a test that failed.
  let release: () => void = () => undefined

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-start-project-'))
    root = join(folder, 'my-game')
    cpSync(fixture, root, { recursive: true })
    lines = []
  })

  afterEach(
    async () => {
      release()
      release = () => undefined
      if (workbench !== undefined) {
        await within('close', workbench.close(), CLOSE_MS)
        workbench = undefined
      }
      vi.unstubAllEnvs()
      rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: REMOVE_MS / 100 })
    },
    CLOSE_MS + REMOVE_MS + 10_000,
  )

  const options = (extra: Parameters<typeof startWorkbench>[0] = {}) => ({
    noScripts: true,
    port: 0,
    hubPort: 0,
    viewTypes: false,
    cacheDir: join(folder, 'cache'),
    secretsFile: join(folder, 'secrets.json'),
    log: (line: string) => lines.push(line),
    ...extra,
  })

  const withProject = () =>
    options({
      product: join(root, 'product', 'model'),
      productScripts: join(root, 'product', 'scripts'),
      productViews: join(root, 'product', 'views', 'react'),
      project: { root },
    })

  it('refuses --project with no --product and serves no page', async () => {
    await expect(startWorkbench(options({ project: { root } }))).rejects.toThrow(StartError)
    await expect(startWorkbench(options({ project: { root } }))).rejects.toThrow('--project needs --product')
    expect(lines.filter((line) => line === 'wishem: --project needs --product')).toHaveLength(2)
    expect(lines.some((line) => line.startsWith('wishem: workbench at'))).toBe(false)
  })

  it('has no part build and no part export without a project', async () => {
    workbench = await within('start', startWorkbench(options({ product: join(root, 'product', 'model') })), START_MS)
    expect(Object.hasOwn(workbench.hub.read(), BUILD_ID)).toBe(false)
    expect(Object.hasOwn(workbench.hub.read(), EXPORT_ID)).toBe(false)
  })

  const startWithProject = async (extra: Parameters<typeof startWorkbench>[0] = {}) =>
    within('start', startWorkbench({ ...withProject(), ...extra }), START_MS).catch((error: unknown) => {
      throw new Error(`${String(error)} ${lines.join(' / ')}`)
    })

  const useFakeRelease = async () => {
    const file = join(folder, 'release.json')
    writeFileSync(file, JSON.stringify(await writeFakeRelease(join(folder, 'release'))))
    vi.stubEnv('WISHEM_TEST_ELECTRON_RELEASE', file)
    vi.stubEnv('WISHEM_ELECTRON_CACHE', join(folder, 'electron-cache'))
  }

  it('serves PROJECT-GUIDE.md of the project root at the guide path, and the new text after a change', async () => {
    writeFileSync(join(root, 'PROJECT-GUIDE.md'), '# The guide of my-game\nfirst\n')
    workbench = await startWithProject()
    const url = new URL(GUIDE_PATH, workbench.pageUrl)
    const first = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS) })
    expect(first.status).toBe(200)
    expect(first.headers.get('content-type')).toBe('text/plain; charset=utf-8')
    expect(await first.text()).toBe('# The guide of my-game\nfirst\n')
    writeFileSync(join(root, 'PROJECT-GUIDE.md'), '# The guide of my-game\nsecond\n')
    const second = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS) })
    expect(await second.text()).toBe('# The guide of my-game\nsecond\n')
  })

  it('answers 404 at the guide path with no --project', async () => {
    workbench = await within('start', startWorkbench(options({ product: join(root, 'product', 'model') })), START_MS)
    const response = await fetch(new URL(GUIDE_PATH, workbench.pageUrl), { signal: AbortSignal.timeout(FETCH_MS) })
    expect(response.status).toBe(404)
    expect(await response.text()).toBe('This project has no PROJECT-GUIDE.md. A project that wishem new makes has one.')
  })

  const zipFile = () => join(root, 'build', 'my-game-windows.zip')

  it('has the part export, and an export writes build/my-game-windows.zip that the page can download', async () => {
    await useFakeRelease()
    workbench = await startWithProject()
    const { hub, pageUrl } = workbench
    expect((hub.read()[EXPORT_ID] as ExportPart).state).toEqual({ status: 'idle' })

    const page = hub.attach({ id: 'test-page', kind: 'input' })
    expect((await page.submit(exportInputs.start())).ok).toBe(true)
    expect(await ended<ExportState>(hub, EXPORT_ID, EXPORT_RUN_MS)).toEqual({
      status: 'done',
      file: 'build/my-game-windows.zip',
    })
    const bytes = readFileSync(zipFile())
    expect(bytes.includes('my-game/my-game.exe')).toBe(true)
    expect(
      hub
        .record()
        .filter((input) => input.type === 'export/step')
        .map((input) => (input.payload as { step: string }).step),
    ).toEqual(['electron', 'zip'])
    expect(existsSync(join(root, 'build', 'my-game'))).toBe(false)

    const response = await fetch(new URL(EXPORT_DOWNLOAD_PATH, pageUrl), { signal: AbortSignal.timeout(FETCH_MS) })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/zip')
    expect(Buffer.from(await response.arrayBuffer()).equals(bytes)).toBe(true)
    page.close()
  })

  it(
    'runs an export while a build of the page runs, and each writes only its own files',
    async () => {
      await useFakeRelease()
      const held = new Promise<void>((resolvePromise) => {
        release = resolvePromise
      })
      let entered: () => void = () => undefined
      const called = new Promise<void>((resolvePromise) => {
        entered = resolvePromise
      })
      const calls: BuildProductOptions[] = []
      workbench = await startWithProject({
        build: async (buildOptions) => {
          if (calls.push(buildOptions) === 1) {
            entered()
            await held
          }
          return buildProductInChild(buildOptions)
        },
      })
      const { hub } = workbench
      const page = hub.attach({ id: 'test-page', kind: 'input' })
      expect((await page.submit(buildInputs.start())).ok).toBe(true)
      await within('build call', called, HOLD_MS)

      expect((await page.submit(exportInputs.start())).ok).toBe(true)
      expect(await ended<ExportState>(hub, EXPORT_ID, EXPORT_RUN_MS)).toEqual({
        status: 'done',
        file: 'build/my-game-windows.zip',
      })
      expect((hub.read()[BUILD_ID] as BuildPart).state.status).toBe('running')
      expect(existsSync(join(root, 'build', 'my-game'))).toBe(false)
      const bytes = readFileSync(zipFile())

      release()
      expect(await ended<BuildState>(hub, BUILD_ID, BUILD_MS)).toEqual({ status: 'done', folder: 'build/my-game' })
      expect(calls).toHaveLength(2)
      expect(existsSync(join(root, 'build', 'my-game', 'product.json'))).toBe(true)
      expect(readFileSync(zipFile()).equals(bytes)).toBe(true)
      page.close()
    },
    BOTH_TEST_MS,
  )

  it('has the part build with the project name, and a build writes build/my-game with the real buildProduct', async () => {
    workbench = await within('start', startWorkbench(withProject()), START_MS).catch((error: unknown) => {
      throw new Error(`${String(error)} ${lines.join(' / ')}`)
    })
    const { hub } = workbench
    expect((hub.read()[BUILD_ID] as BuildPart).project).toBe('my-game')
    expect((hub.read()[BUILD_ID] as BuildPart).state).toEqual({ status: 'idle' })

    const page = hub.attach({ id: 'test-page', kind: 'input' })
    const reader = hub.attach({ id: 'test-reader', kind: 'output' })
    const ended = within(
      'the end of the build',
      new Promise<BuildState>((resolvePromise) => {
        const check = () => {
          const { state } = hub.read()[BUILD_ID] as BuildPart
          if (state.status === 'done' || state.status === 'failed') {
            off()
            resolvePromise(state)
          }
        }
        const off = reader.subscribe(check)
      }),
      BUILD_MS,
    )
    expect((await page.submit(buildInputs.start())).ok).toBe(true)
    expect(await ended).toEqual({ status: 'done', folder: 'build/my-game' })
    expect(existsSync(join(root, 'build', 'my-game', 'product.json'))).toBe(true)
    expect(lines.some((line) => line.startsWith('wishem: workbench at'))).toBe(true)
    page.close()
    reader.close()
  })
})
