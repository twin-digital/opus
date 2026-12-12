// @vitest-environment node
import { createHub, type Hub, type Port } from '@thrashplay/wishem-hub'
import {
  BUILD_ID,
  buildInputs,
  createBuildState,
  type BuildPart,
  type BuildState,
} from '@thrashplay/wishem-product-build/part'
import { BuildError, type BuildProductOptions, type ProductBuild } from '@thrashplay/wishem-product-build'
import { describe, expect, it } from 'vitest'
import { attachBuildRunner, relativeLines } from './build-runner.ts'

const ROOT = '/home/ana/games/my-game'
const WAIT_MS = 5_000
const TEST_MS = 20_000

interface Deferred {
  resolve: (value: ProductBuild) => void
  reject: (error: unknown) => void
}

interface Rig {
  hub: Hub
  page: Port
  calls: BuildProductOptions[]
  deferreds: Deferred[]
  onCall: (() => void)[]
  part: () => BuildPart
  /**
   * Resolves when the stub build has its first call.
   */
  called: () => Promise<void>
  /**
   * Resolves when the state of the part satisfies the check.
   */
  until: (check: (state: BuildState) => boolean) => Promise<BuildState>
}

const makeRig = (before?: (hub: Hub, page: Port) => Promise<void>): Promise<Rig> => {
  const hub = createHub({ subsystems: [createBuildState({ project: 'my-game' })] })
  const page = hub.attach({ id: 'page', kind: 'input' })
  hub.start()
  const calls: BuildProductOptions[] = []
  const deferreds: Deferred[] = []
  const onCall: (() => void)[] = []
  const part = () => hub.read()[BUILD_ID] as BuildPart
  const reader = hub.attach({ id: 'test-reader', kind: 'output' })
  const until = (check: (state: BuildState) => boolean) =>
    new Promise<BuildState>((resolvePromise, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('the state did not come'))
      }, WAIT_MS)
      const done = () => {
        if (check(part().state)) {
          clearTimeout(timer)
          off()
          resolvePromise(part().state)
          return true
        }
        return false
      }
      const off = reader.subscribe(() => {
        done()
      })
      done()
    })
  const called = () =>
    new Promise<void>((resolvePromise, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('build was not called'))
      }, WAIT_MS)
      onCall.push(() => {
        clearTimeout(timer)
        resolvePromise()
      })
      if (calls.length > 0) {
        onCall.forEach((listener) => {
          listener()
        })
      }
    })
  const rig: Rig = { hub, page, calls, deferreds, onCall, part, called, until }
  return (before?.(hub, page) ?? Promise.resolve()).then(() => rig)
}

const stubBuild = (rig: Pick<Rig, 'calls' | 'deferreds' | 'onCall'>) => (options: BuildProductOptions) => {
  rig.calls.push(options)
  rig.onCall.forEach((listener) => {
    listener()
  })
  return new Promise<ProductBuild>((resolvePromise, reject) => {
    rig.deferreds.push({ resolve: resolvePromise, reject })
  })
}

const attach = (rig: Rig) =>
  attachBuildRunner({
    hub: rig.hub,
    root: ROOT,
    project: 'my-game',
    product: `${ROOT}/product/model`,
    productScripts: `${ROOT}/product/scripts`,
    productViews: `${ROOT}/product/views/react`,
    build: stubBuild(rig),
  })

const built: ProductBuild = {
  folder: `${ROOT}/build/my-game`,
  archive: `${ROOT}/build/my-game.tar.gz`,
  modules: { page: [], run: [], construct: [] },
}

describe('relativeLines', () => {
  it('removes the root and a separator, and turns a lone root into a dot', () => {
    expect(
      relativeLines([`wishem: x ${ROOT}/product/scripts y`, `wishem: in ${ROOT}`, `${ROOT}/a and ${ROOT}/b`], ROOT),
    ).toEqual(['wishem: x product/scripts y', 'wishem: in .', 'a and b'])
  })

  it('also replaces the root text inside a sibling path that starts with the root', () => {
    expect(relativeLines([`${ROOT}-copy/x`], ROOT)).toEqual([`.-copy/x`])
  })
})

describe('the build runner', { timeout: TEST_MS }, () => {
  it('calls build one time with the options of the project', async () => {
    const rig = await makeRig()
    const runner = attach(rig)
    await rig.page.submit(buildInputs.start())
    await rig.until((state) => state.status === 'running')
    await rig.called()
    expect(rig.calls).toEqual([
      {
        product: `${ROOT}/product/model`,
        productScripts: `${ROOT}/product/scripts`,
        productViews: `${ROOT}/product/views/react`,
        name: 'my-game',
        stepMs: 50,
        out: `${ROOT}/build/my-game`,
        replace: true,
      },
    ])
    rig.deferreds[0]?.resolve(built)
    await runner.close()
  })

  it('reports done with the folder relative to the root', async () => {
    const rig = await makeRig()
    const runner = attach(rig)
    await rig.page.submit(buildInputs.start())
    await rig.called()
    rig.deferreds[0]?.resolve(built)
    expect(await rig.until((state) => state.status === 'done')).toEqual({ status: 'done', folder: 'build/my-game' })
    await runner.close()
  })

  it('reports the lines of a BuildError with the root removed', async () => {
    const rig = await makeRig()
    const runner = attach(rig)
    await rig.page.submit(buildInputs.start())
    await rig.called()
    rig.deferreds[0]?.reject(
      new BuildError(
        'product-scripts',
        `wishem: the product scripts ${ROOT}/product/scripts cannot be loaded: boom`,
        `wishem: in ${ROOT}`,
      ),
    )
    expect(await rig.until((state) => state.status === 'failed')).toEqual({
      status: 'failed',
      lines: ['wishem: the product scripts product/scripts cannot be loaded: boom', 'wishem: in .'],
    })
    await runner.close()
  })

  it('reports an error that is not a BuildError as one wishem line', async () => {
    const rig = await makeRig()
    const runner = attach(rig)
    await rig.page.submit(buildInputs.start())
    await rig.called()
    rig.deferreds[0]?.reject(new Error('boom'))
    expect(await rig.until((state) => state.status === 'failed')).toEqual({ status: 'failed', lines: ['wishem: boom'] })
    await runner.close()
  })

  it('refuses a second start during a build and calls build one time', async () => {
    const rig = await makeRig()
    const runner = attach(rig)
    await rig.page.submit(buildInputs.start())
    await rig.called()
    const second = await rig.page.submit(buildInputs.start())
    expect(second.ok).toBe(false)
    expect(rig.calls).toHaveLength(1)
    rig.deferreds[0]?.resolve(built)
    await rig.until((state) => state.status === 'done')
    await runner.close()
    expect(rig.calls).toHaveLength(1)
  })

  it('reports a failed line for a part that runs at the attach', async () => {
    const rig = await makeRig(async (_hub, page) => {
      await page.submit(buildInputs.start())
    })
    const runner = attach(rig)
    expect(await rig.until((state) => state.status === 'failed')).toEqual({
      status: 'failed',
      lines: ['wishem: the workbench stopped during the build. Build again.'],
    })
    expect(rig.calls).toHaveLength(0)
    await runner.close()
  })

  it('waits in close() for a build that runs', async () => {
    const rig = await makeRig()
    const runner = attach(rig)
    await rig.page.submit(buildInputs.start())
    await rig.called()
    await rig.page.submit(buildInputs.start())
    let closed = false
    const closing = runner.close().then(() => {
      closed = true
    })
    // The stub build holds, so the close has no way to end before the resolve.
    await Promise.resolve()
    await Promise.resolve()
    expect(closed).toBe(false)
    rig.deferreds[0]?.resolve(built)
    await closing
    expect(closed).toBe(true)
    expect(rig.calls).toHaveLength(1)
  })
})
