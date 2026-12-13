// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, symlinkSync } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TimePart } from '@thrashplay/wishem-clock'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { packagesInputs, storeInputs, type Model, type PackagesPart } from '@thrashplay/wishem-core'
import type { Construct } from '@thrashplay/wishem-host-nodejs'
import { openLink, webSocketChannel, type Input, type RemoteLink } from '@thrashplay/wishem-hub'
import { addPackage, makeLayout, NOISE, PNG } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { COUNT_FIELD, COUNTER_COMPONENT, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { startWorkbench, type ProjectPackages, type Workbench } from '../scripts/start.js'

const vite = vi.hoisted(() => ({ createServer: vi.fn() }))
const hostModule = vi.hoisted(() => ({ startConstruct: vi.fn() }))
const agentModule = vi.hoisted(() => ({ startToolServer: vi.fn(), attachAgent: vi.fn() }))

vi.mock('@thrashplay/wishem-agent', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-agent')>()
  agentModule.startToolServer.mockImplementation(actual.startToolServer)
  agentModule.attachAgent.mockImplementation(actual.attachAgent)
  return { ...actual, startToolServer: agentModule.startToolServer, attachAgent: agentModule.attachAgent }
})

// `limit` is the test option `readPathsLimit` of the script host.
const readPaths = vi.hoisted((): { limit?: number } => ({}))

vi.mock('@thrashplay/wishem-construct-manager/node', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-construct-manager/node')>()
  return {
    ...actual,
    startScriptHost: (options: Parameters<typeof actual.startScriptHost>[0]) =>
      actual.startScriptHost({
        ...options,
        ...(readPaths.limit === undefined ? {} : { readPathsLimit: readPaths.limit }),
      }),
  }
})

vi.mock('vite', async (importActual) => {
  const actual = await importActual<typeof import('vite')>()
  return { searchForWorkspaceRoot: actual.searchForWorkspaceRoot, createServer: vite.createServer }
})
vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  hostModule.startConstruct.mockImplementation(actual.startConstruct)
  return { ...actual, startConstruct: hostModule.startConstruct }
})

const here = import.meta.dirname
const baseModel = join(here, '..', '..', 'workbench', 'model')
const sample = join(here, '..', '..', 'sample-product')
const startScript = join(here, '..', 'scripts', 'start.ts')
const WORKSPACE_TEXT = 'packages:\n  - workbench\n  - product\n'
const WAIT_MS = 15_000
const TEST_MS = 60_000
// Below WAIT_MS, so the host closes its process before the wait ends.
const HOST_START_MS = 12_000
const STOP_LINE =
  'wishem: a package links out of the project after the install. The workbench stops. Remove the package, then start the workbench again.'

const STEP_NOISE = { ...NOISE, code: 'export const step = () => 2\n' }
const COUNT_PLAIN = `export default { 'time/advance': ({ count }) => ({ count: count + 1 }) }\n`
const COUNT_NOISE = `import { step } from 'noise'
export default { 'time/advance': ({ count }) => ({ count: count + step() }) }
`

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * A promise that rejects when the wait is longer than `ms`.
 */
const within = <T>(what: string, promise: Promise<T>, ms = WAIT_MS) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`no ${what} in ${String(ms)} ms`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

const onDisk = <T>(promise: Promise<T>) => within('a file step', promise)

describe('the part packages of the workbench', { timeout: TEST_MS }, () => {
  let folder = ''
  let project = ''
  let model = ''
  let outside = ''
  let workbench: Workbench | undefined
  let lines: string[]
  let calls: { force: boolean; finish: (run?: Awaited<ReturnType<ProjectPackages['install']>>) => void }[]
  let waiters: (() => void)[]

  const notify = () => {
    for (const waiter of [...waiters]) {
      waiter()
    }
  }

  const until = (check: () => boolean, what: string) =>
    within(
      what,
      new Promise<void>((resolve) => {
        const test = () => {
          if (check()) {
            waiters.splice(waiters.indexOf(test), 1)
            resolve()
          }
        }
        waiters.push(test)
        test()
      }),
    )

  /**
   * The fake install ends when the test calls `finish`. `before` runs when the install starts.
   */
  const fakePackages = (first: ProjectPackages['first'], before?: () => Promise<void>): ProjectPackages => ({
    root: project,
    workspaceText: WORKSPACE_TEXT,
    npmrcText: undefined,
    first,
    view: () => Promise.resolve({ ok: false, reason: 'fake view' }),
    install: ({ force }) =>
      new Promise((resolve) => {
        void (async () => {
          await before?.()
          calls.push({
            force,
            finish: (run = { ok: true }) => {
              resolve(run)
            },
          })
          notify()
        })()
      }),
  })

  const run = async (
    packages?: ProjectPackages,
    options: { scripts?: string; startTimeoutMs?: number; product?: string; productScripts?: string } = {},
  ) => {
    workbench = await within(
      'start of the workbench',
      startWorkbench({
        model,
        viewTypes: false,
        port: 0,
        hubPort: 0,
        ...(options.scripts === undefined ? { noScripts: true } : {}),
        ...options,
        log: (line) => {
          lines.push(line)
          notify()
        },
        ...(packages === undefined ? {} : { packages }),
      }),
    )
    const construct = await (hostModule.startConstruct.mock.results.at(-1)?.value as Promise<Construct>)
    construct.hub.attach({ id: 'watcher', kind: 'input' }).subscribe(notify)
    return construct
  }

  const partOf = (construct: Construct) => construct.hub.read().packages as PackagesPart | undefined

  const client = async (started: Workbench) => {
    const channel = await within('the channel', webSocketChannel(new WebSocket(started.linkUrl)))
    return within('the link', openLink(channel, [{ id: 'page-input', kind: 'input' }]))
  }

  beforeEach(async () => {
    lines = []
    calls = []
    waiters = []
    vite.createServer.mockReset()
    vite.createServer.mockResolvedValue({
      listen: () => Promise.resolve(),
      httpServer: { address: () => ({ port: 5555 }), on: () => undefined },
      close: () => Promise.resolve(),
    })
    hostModule.startConstruct.mockClear()
    agentModule.startToolServer.mockClear()
    agentModule.attachAgent.mockClear()
    folder = mkdtempSync(join(tmpdir(), 'workbench-packages-'))
    project = join(folder, 'project')
    model = join(folder, 'model')
    outside = join(folder, 'outside')
    await onDisk(mkdir(project, { recursive: true }))
    await onDisk(mkdir(outside, { recursive: true }))
    cpSync(baseModel, model, { recursive: true })
    await onDisk(makeLayout(project, [NOISE, PNG]))
  })

  /**
   * The process IDs of the product constructs in the lines of the terminal.
   */
  const playPids = () =>
    lines.flatMap((line) => /^wishem: construct play (?:runs|started again) in the process (\d+)/.exec(line)?.[1] ?? [])

  afterEach(async () => {
    vi.unstubAllEnvs()
    delete readPaths.limit
    try {
      await within('close of the workbench', workbench?.close() ?? Promise.resolve())
      await vi.waitFor(
        () => {
          expect(playPids().map(Number).filter(alive)).toEqual([])
        },
        { timeout: WAIT_MS, interval: 10 },
      )
    } finally {
      workbench = undefined
      for (const pid of playPids().map(Number).filter(alive)) {
        process.kill(pid, 'SIGKILL')
      }
      await onDisk(rm(folder, { recursive: true, force: true }))
    }
  }, 60_000)

  it('prints the warning of too many read paths with no other prefix', async () => {
    readPaths.limit = 1
    workbench = await within(
      'start of the workbench',
      startWorkbench({
        model,
        scripts: join(project, 'workbench', 'scripts'),
        startTimeoutMs: HOST_START_MS,
        viewTypes: false,
        port: 0,
        hubPort: 0,
        log: (line) => lines.push(line),
      }),
    )
    expect(lines.filter((line) => line.includes('read paths'))).toEqual([
      'wishem: warning: the scripts of workbench/ use 1 packages, which are too many read paths for the command line. ' +
        'They read each package of node_modules/.pnpm.',
    ])
  })

  it('has no part packages for a workbench with no packages', async () => {
    const construct = await run()
    expect(partOf(construct)).toBeUndefined()
  })

  it('gives the root and the view of the packages to the tool server', async () => {
    const packages = fakePackages({ ok: true })
    await run(packages)
    expect(agentModule.startToolServer).toHaveBeenCalledTimes(1)
    const options = agentModule.startToolServer.mock.calls[0]?.[0] as { packages?: unknown }
    expect(options.packages).toEqual({ root: project, view: packages.view })
    expect((options.packages as { view: unknown }).view).toBe(packages.view)
  })

  it('gives the project folder and the secret file to the tool server', async () => {
    const secrets = join(project, 'keys', 'store.json')
    vi.stubEnv('WISHEM_SECRETS_FILE', secrets)
    await run(fakePackages({ ok: true }))
    const options = agentModule.startToolServer.mock.calls[0]?.[0] as { project?: unknown }
    expect(options.project).toEqual({ root: project, hidden: [secrets] })
  })

  it('gives no project folder to the tool server for a workbench with no packages', async () => {
    await run()
    const options = agentModule.startToolServer.mock.calls[0]?.[0] as object
    expect(options).not.toHaveProperty('project')
  })

  it('gives the test limits of a call and of a request to the tool server and the agent subsystem', async () => {
    vi.stubEnv('WISHEM_TEST_CALL_LIMIT_MS', '3000')
    vi.stubEnv('WISHEM_TEST_APPROVAL_LIMIT_MS', '7000')
    await run()
    const server = agentModule.startToolServer.mock.calls[0]?.[0] as { callLimitMs?: number }
    const runner = agentModule.attachAgent.mock.calls[0]?.[0] as { approvalLimitMs?: number }
    expect(server.callLimitMs).toBe(3000)
    expect(runner.approvalLimitMs).toBe(7000)
  })

  it('gives no limit to the tool server and the agent subsystem when the test variables are not set', async () => {
    vi.stubEnv('WISHEM_TEST_CALL_LIMIT_MS', '')
    vi.stubEnv('WISHEM_TEST_APPROVAL_LIMIT_MS', 'x')
    await run()
    expect(agentModule.startToolServer.mock.calls[0]?.[0]).not.toHaveProperty('callLimitMs')
    expect(agentModule.attachAgent.mock.calls[0]?.[0]).not.toHaveProperty('approvalLimitMs')
  })

  it('gives no packages to the tool server for a workbench with no packages', async () => {
    await run()
    const options = agentModule.startToolServer.mock.calls[0]?.[0] as object
    expect(options).not.toHaveProperty('packages')
  })

  it('gives the first part after a start install that worked: installed, with the installed versions', async () => {
    const construct = await run(fakePackages({ ok: true }))
    expect(partOf(construct)).toMatchObject({
      install: { status: 'installed' },
      installed: { product: { noise: '1.0.0' }, workbench: { png: '1.0.0' } },
    })
    expect(Object.keys(partOf(construct)?.files ?? {}).sort()).toEqual([
      'pnpm-lock.yaml',
      'product/package.json',
      'workbench/package.json',
    ])
  })

  it('gives the first part after a start install that failed: failed, with the message and the lines', async () => {
    const construct = await run(
      fakePackages({ ok: false, message: 'pnpm ended with the exit code 1.', lines: ['ERR x'] }),
    )
    expect(partOf(construct)?.install).toEqual({
      status: 'failed',
      message: 'pnpm ended with the exit code 1.',
      lines: ['ERR x'],
    })
  })

  it('gives the first part after a start install that a signal stopped: failed, with the stopped message', async () => {
    const construct = await run(fakePackages({ ok: false, stopped: true }))
    expect(partOf(construct)?.install).toEqual({ status: 'failed', message: 'The install was stopped.', lines: [] })
  })

  it('installs for an add of a link client and makes the folders of the read paths after the install', async () => {
    const construct = await run(
      fakePackages({ ok: true }, async () => {
        await rm(join(project, 'workbench', 'node_modules'), { recursive: true, force: true })
      }),
    )
    const link = await client(workbench as Workbench)
    try {
      expect(
        (await link.ports['page-input'].submit(packagesInputs.add({ name: 'png', range: '^1.0.0', side: 'workbench' })))
          .ok,
      ).toBe(true)
      await until(() => calls.length === 1, 'the install call')
      expect(existsSync(join(project, 'workbench', 'node_modules'))).toBe(false)
      calls[0]?.finish()
      await until(() => partOf(construct)?.install.status === 'installed', 'the installed report')
      expect(existsSync(join(project, 'workbench', 'node_modules'))).toBe(true)
    } finally {
      link.close()
    }
  })

  it('gives restart for a package whose version changed', async () => {
    const construct = await run(
      fakePackages({ ok: true }, async () => {
        await rm(join(project, 'product', 'node_modules', 'noise'), { recursive: true, force: true })
        await addPackage(project, { ...NOISE, version: '2.0.0' })
      }),
    )
    const link = await client(workbench as Workbench)
    try {
      await link.ports['page-input'].submit(packagesInputs.install())
      await until(() => calls.length === 1, 'the install call')
      calls[0]?.finish()
      await until(() => partOf(construct)?.install.status === 'installed', 'the installed report')
      expect(partOf(construct)?.install).toEqual({ status: 'installed', restart: [{ side: 'product', name: 'noise' }] })
      expect(partOf(construct)?.installed.product).toEqual({ noise: '2.0.0' })
    } finally {
      link.close()
    }
  })

  it('removes the workbench entry of restart after the restart of the workbench script process', async () => {
    const scripts = join(project, 'workbench', 'scripts')
    const script = join(scripts, 'Probe.ts')
    const code = 'export default {}\n'
    await writeFile(
      join(scripts, 'Probe.script.json'),
      JSON.stringify({ componentType: 'ct_11111111-1111-4111-8111-111111111111', props: {} }),
    )
    await writeFile(script, code)
    const construct = await run(
      fakePackages({ ok: true }, async () => {
        await rm(join(project, 'workbench', 'node_modules', 'png'), { recursive: true, force: true })
        await addPackage(project, { ...PNG, version: '2.0.0' })
      }),
      { scripts, startTimeoutMs: HOST_START_MS },
    )
    const link = await client(workbench as Workbench)
    try {
      await link.ports['page-input'].submit(packagesInputs.install())
      await until(() => calls.length === 1, 'the install call')
      calls[0]?.finish()
      await until(() => partOf(construct)?.install.status === 'installed', 'the installed report')
      expect(partOf(construct)?.install).toEqual({ status: 'installed', restart: [{ side: 'workbench', name: 'png' }] })

      await writeFile(script, code)

      await until(() => {
        const install = partOf(construct)?.install
        return install?.status === 'installed' && install.restart === undefined
      }, 'the report with no restart')
      expect(partOf(construct)?.installed.workbench).toEqual({ png: '2.0.0' })
      expect(lines.filter((line) => line.startsWith('wishem: the workbench scripts started again'))).toHaveLength(1)
    } finally {
      link.close()
    }
  })

  it('removes the workbench entry of restart at a load with no restart after a returned version', async () => {
    const scripts = join(project, 'workbench', 'scripts')
    const script = join(scripts, 'Probe.ts')
    const code = 'export default {}\n'
    await writeFile(
      join(scripts, 'Probe.script.json'),
      JSON.stringify({ componentType: 'ct_11111111-1111-4111-8111-111111111111', props: {} }),
    )
    await writeFile(script, code)
    const versions = ['2.0.0', '1.0.0']
    let next = 0
    const construct = await run(
      fakePackages({ ok: true }, async () => {
        await rm(join(project, 'workbench', 'node_modules', 'png'), { recursive: true, force: true })
        await addPackage(project, { ...PNG, version: versions[next++] ?? '1.0.0' })
      }),
      { scripts, startTimeoutMs: HOST_START_MS },
    )
    const link = await client(workbench as Workbench)
    try {
      for (const [index, version] of versions.entries()) {
        await link.ports['page-input'].submit(packagesInputs.install())
        await until(() => calls.length === index + 1, 'the install call')
        calls[index]?.finish()
        await until(() => {
          const part = partOf(construct)
          return part?.install.status === 'installed' && part.installed.workbench.png === version
        }, 'the installed report')
      }
      expect(partOf(construct)?.install).toEqual({ status: 'installed', restart: [{ side: 'workbench', name: 'png' }] })

      await writeFile(script, code)

      await until(() => {
        const install = partOf(construct)?.install
        return install?.status === 'installed' && install.restart === undefined
      }, 'the report with no restart')
      expect(lines.filter((line) => line.startsWith('wishem: the workbench scripts started again'))).toEqual([])
    } finally {
      link.close()
    }
  })

  describe('with a product construct', () => {
    let scripts = ''
    let links: RemoteLink[] = []

    afterEach(() => {
      for (const link of links) {
        link.close()
      }
    })

    const saveCount = async (code: string) => {
      const part = join(scripts, 'Count.part')
      await onDisk(writeFile(part, code))
      await onDisk(rename(part, join(scripts, 'Count.ts')))
    }

    /**
     * Starts the workbench with the sample product in the project, and then `play` with a paused time.
     */
    const startPlay = async (packages: readonly (typeof NOISE)[], install: () => Promise<void>) => {
      links = []
      await onDisk(rm(project, { recursive: true, force: true }))
      await onDisk(mkdir(project))
      await onDisk(makeLayout(project, packages))
      const product = join(project, 'product', 'model')
      cpSync(join(sample, 'model'), product, { recursive: true })
      scripts = join(project, 'product', 'scripts')
      cpSync(join(sample, 'scripts', 'Count.script.json'), join(scripts, 'Count.script.json'))
      await saveCount(COUNT_PLAIN)
      const construct = await run(fakePackages({ ok: true }, install), { product, productScripts: scripts })
      const page = await client(workbench as Workbench)
      links.push(page)
      const entry = (): ConstructEntry | undefined => (construct.hub.read().constructs as ConstructList).constructs.play
      const submit = async (input: Input) => {
        const result = await within('the result', page.ports['page-input'].submit(input))
        expect(result).toMatchObject({ ok: true })
        return result.ok ? result.seq : -1
      }
      const send = async (input: Input) => {
        const seq = await submit(constructInputs.send('play', input))
        await until(() => entry()?.lastSend?.seq === seq, 'the result of the send')
        expect(entry()?.lastSend?.result).toMatchObject({ ok: true })
      }
      const view = async () => {
        const channel = await within('the channel of play', webSocketChannel(new WebSocket(entry()?.link ?? '')))
        const link = await within('the link of play', openLink(channel, [{ id: 'viewer', kind: 'output' }]))
        links.push(link)
        link.ports.viewer.subscribe(notify)
        return link.ports.viewer
      }
      const finishInstall = async (index: number) => {
        await until(() => calls.length === index + 1, 'the install call')
        calls[index]?.finish()
      }
      await submit(constructInputs.start('play', { running: false }))
      await until(() => entry()?.status === 'running', 'the start of play')
      return { construct, entry, submit, send, view, finishInstall }
    }

    const countOf = (state: Readonly<Record<string, unknown>>) =>
      (state.store as Model).entities
        .find((entity) => entity.id === SAMPLE_ENTITY)
        ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]
    const ticksOf = (state: Readonly<Record<string, unknown>>) => (state.time as TimePart).ticks

    const replace = async (name: 'noise' | 'png', version: string) => {
      const entry = name === 'noise' ? STEP_NOISE : PNG
      await onDisk(rm(join(project, entry.side ?? '', 'node_modules', name), { recursive: true, force: true }))
      await onDisk(addPackage(project, { ...entry, version }))
    }

    it('starts play again for a script that imports an added package', async () => {
      const play = await startPlay([PNG], () => onDisk(addPackage(project, STEP_NOISE)))
      const advance: Input = { type: 'time/advance', payload: { ms: 50 } }
      await play.send(storeInputs().setField({ component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 57 }))
      for (let tick = 0; tick < 3; tick++) {
        await play.send(advance)
      }
      const link = play.entry()?.link
      const [pid] = playPids()
      await play.submit(packagesInputs.add({ name: 'noise', range: '^1.0.0', side: 'product' }))
      await play.finishInstall(0)
      await until(() => partOf(play.construct)?.install.status === 'installed', 'the installed report')

      await saveCount(COUNT_NOISE)
      await until(() => playPids().length === 2, 'the line of the restart')

      const next = playPids()[1]
      expect(next).not.toBe(pid)
      expect(lines).toContain(`wishem: construct play started again in the process ${next} to load noise.`)
      expect(play.entry()?.link).toBe(link)
      const viewer = await play.view()
      expect(countOf(viewer.read())).toBe(60)
      expect(ticksOf(viewer.read())).toBe(3)
      for (const count of [62, 64]) {
        await play.send(advance)
        await until(() => countOf(viewer.read()) === count, `the count ${String(count)}`)
      }
      expect(ticksOf(viewer.read())).toBe(5)
    })

    it.each([
      ['a product and a workbench entry', ['png', 'noise'] as const, [{ side: 'workbench', name: 'png' }]],
      ['only a product entry', ['noise'] as const, undefined],
    ])('removes the product entry of restart after a restart of play, with %s', async (_name, names, left) => {
      const play = await startPlay([STEP_NOISE, PNG], async () => {
        for (const name of names) {
          await replace(name, '2.0.0')
        }
      })
      await play.submit(packagesInputs.install())
      await play.finishInstall(0)
      await until(() => partOf(play.construct)?.install.status === 'installed', 'the installed report')
      expect(partOf(play.construct)?.install).toEqual({
        status: 'installed',
        restart: names.map((name) => ({ side: name === 'noise' ? 'product' : 'workbench', name })),
      })

      await saveCount(`// again\n${COUNT_PLAIN}`)

      await until(() => {
        const install = partOf(play.construct)?.install
        return install?.status === 'installed' && !install.restart?.some((ref) => ref.side === 'product')
      }, 'the report with no product entry')
      expect(partOf(play.construct)?.install).toEqual({
        status: 'installed',
        ...(left === undefined ? {} : { restart: left }),
      })
      expect(playPids()).toHaveLength(2)
    })

    it('removes the product entry of restart at a load after a returned version, with no restart', async () => {
      const versions = ['2.0.0', '1.0.0']
      let next = 0
      const play = await startPlay([STEP_NOISE, PNG], () => replace('noise', versions[next++] ?? '1.0.0'))
      for (const [index, version] of versions.entries()) {
        await play.submit(packagesInputs.install())
        await play.finishInstall(index)
        await until(() => {
          const part = partOf(play.construct)
          return part?.install.status === 'installed' && part.installed.product.noise === version
        }, 'the installed report')
      }
      expect(partOf(play.construct)?.install).toEqual({
        status: 'installed',
        restart: [{ side: 'product', name: 'noise' }],
      })

      await saveCount(`// again\n${COUNT_PLAIN}`)

      await until(() => {
        const install = partOf(play.construct)?.install
        return install?.status === 'installed' && install.restart === undefined
      }, 'the report with no restart')
      expect(playPids()).toHaveLength(1)
    })
  })

  it('prints the two lines and resolves fatal for a link out of the project that an install made', async () => {
    const construct = await run(
      fakePackages({ ok: true }, () => {
        symlinkSync(outside, join(project, 'product', 'node_modules', 'evil'))
        return Promise.resolve()
      }),
    )
    const link = await client(workbench as Workbench)
    try {
      await link.ports['page-input'].submit(packagesInputs.install())
      await until(() => calls.length === 1, 'the install call')
      calls[0]?.finish()
      expect(await within('fatal', (workbench as Workbench).fatal)).toBe(STOP_LINE)
      expect(lines.slice(-2)).toEqual([
        `wishem: warning: the link product/node_modules/evil leads to ${outside}, which is outside the project. The scripts of product/ import no package.`,
        STOP_LINE,
      ])
      expect(partOf(construct)).toBeDefined()
    } finally {
      link.close()
    }
  })

  it('does not resolve fatal when no link leaves the project', async () => {
    const construct = await run(fakePackages({ ok: true }))
    const link = await client(workbench as Workbench)
    try {
      await link.ports['page-input'].submit(packagesInputs.install())
      await until(() => calls.length === 1, 'the install call')
      calls[0]?.finish()
      await until(() => partOf(construct)?.install.status === 'installed', 'the installed report')
      const result = await Promise.race([
        (workbench as Workbench).fatal.then(() => 'fatal'),
        new Promise<string>((resolve) =>
          setImmediate(() => {
            resolve('pending')
          }),
        ),
      ])
      expect(result).toBe('pending')
    } finally {
      link.close()
    }
  })
})

describe('runWorkbench with the packages of a project', { timeout: TEST_MS }, () => {
  const children: ChildProcess[] = []
  let folder = ''
  let project = ''
  let model = ''
  let outside = ''

  beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-packages-run-'))
    project = join(folder, 'project')
    model = join(folder, 'model')
    outside = join(folder, 'outside')
    await onDisk(mkdir(project, { recursive: true }))
    await onDisk(mkdir(outside, { recursive: true }))
    cpSync(baseModel, model, { recursive: true })
    await onDisk(makeLayout(project, [NOISE]))
  })

  afterEach(async () => {
    for (const child of children.splice(0)) {
      try {
        if (child.pid !== undefined) {
          process.kill(-child.pid, 'SIGKILL')
        }
      } catch {
        // The group has ended.
      }
    }
    await onDisk(rm(folder, { recursive: true, force: true }))
  }, 60_000)

  const CODE = `
    import { symlinkSync } from 'node:fs'
    import { join } from 'node:path'
    const { runWorkbench } = await import(process.env.START_SCRIPT)
    const root = process.env.PROJECT
    await runWorkbench({
      port: 0, hubPort: 0, viewTypes: false, noScripts: true, model: process.env.MODEL,
      packages: {
        root, workspaceText: ${JSON.stringify(WORKSPACE_TEXT)}, npmrcText: undefined, first: { ok: true },
        install: async ({ signal }) => {
          if (process.env.MODE === 'link') {
            symlinkSync(process.env.OUTSIDE, join(root, 'product', 'node_modules', 'evil'))
            return { ok: true }
          }
          console.log('fake install holds')
          await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }))
          return { ok: false, stopped: true }
        },
      },
    })`

  const start = (mode: 'link' | 'hold') => {
    const child = spawn('node', ['--input-type=module', '-e', CODE], {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
      env: { ...process.env, START_SCRIPT: startScript, PROJECT: project, MODEL: model, OUTSIDE: outside, MODE: mode },
    })
    children.push(child)
    let text = ''
    const watchers: (() => void)[] = []
    const onData = (chunk: Buffer) => {
      text += chunk.toString()
      watchers.forEach((watcher) => {
        watcher()
      })
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    const line = async (needle: string) => {
      try {
        await within(
          `the line "${needle}"`,
          new Promise<void>((resolve) => {
            const check = () => {
              if (text.includes(needle)) {
                resolve()
              }
            }
            watchers.push(check)
            check()
          }),
        )
      } catch (error) {
        throw new Error(`${String(error)}\n${text}`, { cause: error })
      }
    }
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    return { child, line, exit, output: () => text }
  }

  const trigger = async (output: () => string) => {
    const url = /wishem: link at (ws:\/\/\S+)/.exec(output())?.[1] ?? ''
    const channel = await within('the channel', webSocketChannel(new WebSocket(url)))
    const link = await within('the link', openLink(channel, [{ id: 'page-input', kind: 'input' }]))
    await within('the result', link.ports['page-input'].submit(packagesInputs.install()))
    return link
  }

  const groupEnded = (pid: number) => {
    try {
      process.kill(-pid, 0)
      return false
    } catch {
      return true
    }
  }

  /**
   * Resolves when no process of the group is left. Fails when a process stays.
   */
  const untilGroupEnded = async (pid: number, ms = WAIT_MS) => {
    await vi.waitFor(
      () => {
        if (!groupEnded(pid)) {
          throw new Error(`timeout: the process group ${String(pid)} stays`)
        }
      },
      { timeout: ms, interval: 25 },
    )
  }

  it('ends with the exit code 1 and leaves no process after a link out of the project', async () => {
    const started = start('link')
    await started.line('wishem: workbench at')
    const link = await trigger(started.output)
    try {
      expect(await within('the exit', started.exit)).toBe(1)
    } finally {
      link.close()
    }
    expect(started.output()).toContain(STOP_LINE)
    expect(started.output()).toContain('wishem: warning: the link product/node_modules/evil leads to')
    await untilGroupEnded(started.child.pid ?? 0)
  })

  it.each(['SIGTERM', 'SIGINT'] as const)(
    'ends with the exit code 0 and leaves no process for %s during a held install',
    async (signal) => {
      const started = start('hold')
      await started.line('wishem: workbench at')
      const link = await trigger(started.output)
      try {
        await started.line('fake install holds')
        started.child.kill(signal)
        expect(await within('the exit', started.exit)).toBe(0)
      } finally {
        link.close()
      }
      await untilGroupEnded(started.child.pid ?? 0)
    },
  )
})
