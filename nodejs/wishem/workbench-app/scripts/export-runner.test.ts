// @vitest-environment node
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { createHub, type Hub, type Port } from '@thrashplay/wishem-hub'
import { BuildError, type BuildProductOptions, type ProductBuild } from '@thrashplay/wishem-product-build'
import { ExportError, type ExportWindowsOptions } from '@thrashplay/wishem-windows-export'
import {
  createExportState,
  EXPORT_ID,
  EXPORT_RUNNER_ID,
  exportInputs,
  type ExportPart,
  type ExportState,
} from '@thrashplay/wishem-windows-export/part'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachExportRunner, type ExportRunner } from './export-runner.ts'

const ROOT = '/home/ana/games/my-game'
const WAIT_MS = 5_000
const TEST_MS = 20_000

interface Held<Options, Value> {
  options: Options
  resolve: (value: Value) => void
  reject: (error: unknown) => void
}

/**
 * A stub that holds each call until the test resolves it.
 */
const heldStub = <Options, Value>() => {
  const calls: Held<Options, Value>[] = []
  const waiting: (() => void)[] = []
  const stub = (options: Options) =>
    new Promise<Value>((resolve, reject) => {
      calls.push({ options, resolve, reject })
      waiting.splice(0).forEach((listener) => {
        listener()
      })
    })
  const call = async (index = 0): Promise<Held<Options, Value>> => {
    if (calls.length <= index) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error('the stub was not called'))
        }, WAIT_MS)
        waiting.push(() => {
          clearTimeout(timer)
          resolve()
        })
      })
    }
    return calls[index]
  }
  return { calls, stub, call }
}

const built: ProductBuild = { folder: 'f', archive: 'a', modules: { page: [], run: [], construct: [] } }
const exported = { file: 'f', bytes: 1 }

const runners: ExportRunner[] = []
const folders: string[] = []

afterEach(async () => {
  vi.unstubAllEnvs()
  for (const runner of runners.splice(0)) {
    await runner.close()
  }
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true })
  }
})

const makeRig = () => {
  const hub = createHub({ subsystems: [createExportState()] })
  const page = hub.attach({ id: 'page', kind: 'input' })
  const reader = hub.attach({ id: 'test-reader', kind: 'output' })
  hub.start()
  const part = () => hub.read()[EXPORT_ID] as ExportPart
  const until = (check: (state: ExportState) => boolean) =>
    new Promise<ExportState>((resolve, reject) => {
      const timer = setTimeout(() => {
        off()
        reject(new Error(`the state did not come: ${JSON.stringify(part().state)}`))
      }, WAIT_MS)
      const done = () => {
        if (check(part().state)) {
          clearTimeout(timer)
          off()
          resolve(part().state)
        }
      }
      const off = reader.subscribe(done)
      done()
    })
  const build = heldStub<BuildProductOptions, ProductBuild>()
  const zip = heldStub<ExportWindowsOptions, { file: string; bytes: number }>()
  return { hub, page, part, until, build, zip }
}

type Rig = ReturnType<typeof makeRig>

const attach = (rig: Rig): ExportRunner => {
  const runner = attachExportRunner({
    hub: rig.hub,
    root: ROOT,
    project: 'my-game',
    product: `${ROOT}/product/model`,
    productScripts: `${ROOT}/product/scripts`,
    productViews: `${ROOT}/product/views/react`,
    build: rig.build.stub,
    exportWindows: rig.zip.stub,
  })
  runners.push(runner)
  return runner
}

const start = async () => {
  const rig = makeRig()
  const runner = attach(rig)
  expect((await rig.page.submit(exportInputs.start())).ok).toBe(true)
  const build = await rig.build.call()
  return { rig, runner, build, temp: dirname(build.options.out) }
}

const ended = (state: ExportState) => state.status === 'done' || state.status === 'failed'

describe('the export runner', { timeout: TEST_MS }, () => {
  it('builds the product of the project into a new temporary folder', async () => {
    const { rig, build, temp } = await start()
    expect(rig.build.calls).toHaveLength(1)
    expect(build.options).toEqual({
      product: `${ROOT}/product/model`,
      productScripts: `${ROOT}/product/scripts`,
      productViews: `${ROOT}/product/views/react`,
      name: 'my-game',
      stepMs: 50,
      out: join(temp, 'my-game'),
      replace: false,
    })
    expect(dirname(temp)).toBe(tmpdir())
    expect(basename(temp)).toMatch(/^wishem-export-/)
    expect(existsSync(temp)).toBe(true)
    build.resolve(built)
    const zip = await rig.zip.call()
    zip.resolve(exported)
  })

  it('exports that build to build/<project>-windows.zip with replace', async () => {
    const { rig, build } = await start()
    build.resolve(built)
    const zip = await rig.zip.call()
    const { onStep, ...rest } = zip.options
    expect(rest).toEqual({
      build: build.options.out,
      out: join(ROOT, 'build', 'my-game-windows.zip'),
      name: 'my-game',
      replace: true,
      release: undefined,
    })
    expect(onStep).toBeTypeOf('function')
    zip.resolve(exported)
  })

  it('gives the release of WISHEM_TEST_ELECTRON_RELEASE to the export', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'wishem-export-runner-test-'))
    folders.push(folder)
    const release = { version: '1', fileName: 'x.zip', url: 'file:///x.zip', sha256: 'ab' }
    writeFileSync(join(folder, 'release.json'), JSON.stringify(release))
    vi.stubEnv('WISHEM_TEST_ELECTRON_RELEASE', join(folder, 'release.json'))
    const { rig, build } = await start()
    build.resolve(built)
    const zip = await rig.zip.call()
    expect(zip.options.release).toEqual(release)
    zip.resolve(exported)
  })

  it('reports the steps build, electron, and zip, then done with the file', async () => {
    const { rig, build } = await start()
    expect(rig.part().state).toMatchObject({ status: 'running', step: 'build' })
    build.resolve(built)
    const zip = await rig.zip.call()
    zip.options.onStep?.('electron')
    await rig.until((state) => state.status === 'running' && state.step === 'electron')
    zip.options.onStep?.('zip')
    await rig.until((state) => state.status === 'running' && state.step === 'zip')
    zip.resolve(exported)
    expect(await rig.until(ended)).toEqual({ status: 'done', file: 'build/my-game-windows.zip' })
  })

  it('removes the temporary folder after a pass', async () => {
    const { rig, runner, build, temp } = await start()
    writeFileSync(join(temp, 'left-by-the-build'), 'x')
    build.resolve(built)
    ;(await rig.zip.call()).resolve(exported)
    await rig.until(ended)
    await runner.close()
    expect(existsSync(temp)).toBe(false)
  })

  it('reports the lines of a BuildError with the root and the temporary folder removed', async () => {
    const { rig, runner, build, temp } = await start()
    build.reject(
      new BuildError(
        'product-scripts',
        `wishem: the product scripts ${ROOT}/product/scripts cannot be loaded: boom`,
        `wishem: in ${temp}/my-game of ${ROOT}`,
      ),
    )
    expect(await rig.until(ended)).toEqual({
      status: 'failed',
      lines: ['wishem: the product scripts product/scripts cannot be loaded: boom', 'wishem: in my-game of .'],
    })
    await runner.close()
    expect(rig.zip.calls).toHaveLength(0)
    expect(existsSync(temp)).toBe(false)
  })

  it('reports the lines of an ExportError with the root and the temporary folder removed', async () => {
    const { rig, runner, build, temp } = await start()
    build.resolve(built)
    ;(await rig.zip.call()).reject(
      new ExportError('zip', [`wishem: ${temp}/my-game is not a product build`, `wishem: ${ROOT}/build in ${temp}`]),
    )
    expect(await rig.until(ended)).toEqual({
      status: 'failed',
      lines: ['wishem: my-game is not a product build', 'wishem: build in .'],
    })
    await runner.close()
    expect(existsSync(temp)).toBe(false)
  })

  it('reports an error with no lines as one wishem line, and removes the temporary folder', async () => {
    const { rig, runner, build, temp } = await start()
    build.reject(new Error('boom'))
    expect(await rig.until(ended)).toEqual({ status: 'failed', lines: ['wishem: boom'] })
    await runner.close()
    expect(existsSync(temp)).toBe(false)
  })

  it('removes the root from the message of an error with no lines', async () => {
    const { rig, build } = await start()
    build.reject(new Error(`no access to ${ROOT}/product`))
    expect(await rig.until(ended)).toEqual({ status: 'failed', lines: ['wishem: no access to product'] })
  })

  it('refuses a second start during an export and runs the stubs one time', async () => {
    const { rig, runner, build } = await start()
    expect((await rig.page.submit(exportInputs.start())).ok).toBe(false)
    build.resolve(built)
    const zip = await rig.zip.call()
    expect((await rig.page.submit(exportInputs.start())).ok).toBe(false)
    zip.resolve(exported)
    await rig.until(ended)
    await runner.close()
    expect(rig.build.calls).toHaveLength(1)
    expect(rig.zip.calls).toHaveLength(1)
  })

  it('runs a second export after the first one', async () => {
    const { rig, build, temp } = await start()
    build.reject(new Error('boom'))
    await rig.until(ended)
    await rig.page.submit(exportInputs.start())
    const second = await rig.build.call(1)
    expect(dirname(second.options.out)).not.toBe(temp)
    second.resolve(built)
    ;(await rig.zip.call()).resolve(exported)
    expect(await rig.until((state) => state.status === 'done')).toMatchObject({ file: 'build/my-game-windows.zip' })
  })

  it('reports the stopped line for a part that runs at the attach', async () => {
    const rig = makeRig()
    await rig.page.submit(exportInputs.start())
    attach(rig)
    expect(await rig.until(ended)).toEqual({
      status: 'failed',
      lines: ['wishem: the workbench stopped during the export. Export again.'],
    })
    expect(rig.build.calls).toHaveLength(0)
  })

  it('waits in close() for an export that runs', async () => {
    const { rig, runner, build } = await start()
    build.resolve(built)
    const zip = await rig.zip.call()
    let closed = false
    const closing = runner.close().then(() => {
      closed = true
    })
    // A turn of the event loop. The stub holds, so only the resolve lets the close end.
    await new Promise((resolve) => setImmediate(resolve))
    expect(closed).toBe(false)
    zip.resolve(exported)
    await closing
    expect(rig.part().state.status).toBe('done')
  })

  it('leaves its ID free when the ID of its reader is in use', () => {
    const rig = makeRig()
    rig.hub.attach({ id: `${EXPORT_RUNNER_ID}-reader`, kind: 'output' })
    expect(() => attach(rig)).toThrow()
    expect(() => rig.hub.attach({ id: EXPORT_RUNNER_ID, kind: 'input' })).not.toThrow()
  })
})
