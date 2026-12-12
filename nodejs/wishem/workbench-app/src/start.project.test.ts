// @vitest-environment node
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { BUILD_ID, buildInputs, type BuildPart, type BuildState } from '@thrashplay/wishem-product-build/part'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { optionsFromValues, startWorkbench, StartError, type Workbench } from '../scripts/start.js'

const here = import.meta.dirname
const fixture = join(here, '..', 'tests', 'fixtures', 'project-build', 'my-game')

const START_MS = 60_000
const BUILD_MS = 120_000
const CLOSE_MS = 30_000
const REMOVE_MS = 20_000
const TEST_MS = 300_000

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

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-start-project-'))
    root = join(folder, 'my-game')
    cpSync(fixture, root, { recursive: true })
    lines = []
  })

  afterEach(
    async () => {
      if (workbench !== undefined) {
        await within('close', workbench.close(), CLOSE_MS)
        workbench = undefined
      }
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

  it('has no part build without a project', async () => {
    workbench = await within('start', startWorkbench(options({ product: join(root, 'product', 'model') })), START_MS)
    expect(Object.hasOwn(workbench.hub.read(), BUILD_ID)).toBe(false)
  })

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
