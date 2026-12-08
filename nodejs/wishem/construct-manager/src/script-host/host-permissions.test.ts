import { existsSync, readFileSync } from 'node:fs'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import type { Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { PNG, NOISE, makeLayout } from '../script-packages-support.js'
import { scriptProcessOptions } from '../script-process.js'
import { startScriptHost } from './host.js'
import type { ScriptHost } from './host.js'
import { C1, E1, SIDECAR, context, input, processesOf, send, untilNone } from './host-test-support.js'

const SECRET = 'secret-of-the-test-7f3a'
const SECRET_ENV = 'secret-env-of-the-test-91c2'
const major = Number(process.versions.node.split('.')[0])

describe('the permission model of the workbench script process', () => {
  let root: string
  let outside: string
  let scriptsFolder: string
  let host: ScriptHost
  let server: Server
  let connections = 0

  const handlers = (port: number): string => `
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import { Worker } from 'node:worker_threads'
export default {
  'read-outside': () => ({ title: readFileSync(${JSON.stringify(join(outside, 'secret.txt'))}, 'utf8') }),
  'read-model': () => ({ title: readFileSync(${JSON.stringify(join(root, 'elsewhere', 'state.json'))}, 'utf8') }),
  'read-sibling': () => ({ title: readFileSync(new URL('../model/state.json', import.meta.url), 'utf8') }),
  write: () => {
    writeFileSync(${JSON.stringify(join(root, 'scripts', 'written.txt'))}, 'x')
  },
  spawn: () => {
    spawnSync(process.execPath, ['-e', '0'])
  },
  worker: () => {
    new Worker('0', { eval: true })
  },
  env: () => ({ title: process.env.WISHEM_TEST_SECRET }),
  connect: () => {
    net.connect(${String(port)}, '127.0.0.1').on('error', (error) => {
      globalThis.connectError = error.code
    })
  },
  'connect-result': () => ({ title: globalThis.connectError }),
}
`

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-permissions-'))
    outside = await mkdtemp(join(tmpdir(), 'wishem-permissions-outside-'))
    scriptsFolder = join(root, 'scripts')
    await mkdir(scriptsFolder)
    await mkdir(join(root, 'model'))
    await mkdir(join(root, 'elsewhere'))
    await writeFile(join(root, 'model', 'state.json'), SECRET)
    await writeFile(join(root, 'elsewhere', 'state.json'), SECRET)
    await writeFile(join(outside, 'secret.txt'), SECRET)
    server = createServer((socket) => {
      connections += 1
      socket.destroy()
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as { port: number }).port
    await writeFile(join(scriptsFolder, 'Widget.script.json'), SIDECAR)
    await writeFile(join(scriptsFolder, 'Widget.ts'), handlers(port))
    process.env.WISHEM_TEST_SECRET = SECRET_ENV
    host = await startScriptHost({ folder: scriptsFolder, onLine: () => undefined })
  }, 30_000)

  afterAll(async () => {
    delete process.env.WISHEM_TEST_SECRET
    await host.close()
    expect(await untilNone(root, 9000)).toEqual([])
    await new Promise((resolve) => server.close(resolve))
    await rm(root, { recursive: true, force: true })
    await rm(outside, { recursive: true, force: true })
  }, 20_000)

  const call = (name: string) => {
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    return host.update.apply(started, send(name), context())
  }

  const expectDenied = (name: string) => {
    const part = call(name)
    expect(part.fault).toMatchObject({ script: 'Widget', event: name })
    expect(part.fault?.message).toContain('ERR_ACCESS_DENIED')
    expect(JSON.stringify(part)).not.toContain(SECRET)
    expect(host.state).toBe('running')
  }

  it('denies the read of a file outside the read paths', () => {
    expectDenied('read-outside')
  }, 10_000)

  it('denies the read of the state.json of a model folder', () => {
    expectDenied('read-model')
  }, 10_000)

  it('denies the read of ../model/state.json in the layout of a workbench', () => {
    expectDenied('read-sibling')
  }, 10_000)

  it('denies a write in the scripts folder', () => {
    expectDenied('write')
    expect(existsSync(join(scriptsFolder, 'written.txt'))).toBe(false)
  }, 10_000)

  it('denies spawnSync', () => {
    expectDenied('spawn')
  }, 10_000)

  it('denies a Worker', () => {
    expectDenied('worker')
  }, 10_000)

  it('gives no variable of the workbench process', () => {
    const part = call('env')
    expect(part.fault).toBeNull()
    expect(JSON.stringify(part)).not.toContain(SECRET_ENV)
    expect(process.env.WISHEM_TEST_SECRET).toBe(SECRET_ENV)
  }, 10_000)

  it.skipIf(major < 25)(
    'denies a TCP connection on Node.js 25 or later',
    async () => {
      expect(call('connect').fault).toBeNull()
      await vi.waitFor(
        () => {
          expect(JSON.stringify(call('connect-result'))).toContain('ERR_ACCESS_DENIED')
        },
        { timeout: 5_000 },
      )
      expect(connections).toBe(0)
    },
    10_000,
  )

  it.each(['24.16.0', '26.1.0'])('gives no --allow-net for Node.js %s', (nodeVersion) => {
    const { execArgv } = scriptProcessOptions(scriptsFolder, { link: false, nodeVersion })
    expect(execArgv).toContain('--permission')
    expect(execArgv.some((flag) => flag.startsWith('--allow-net'))).toBe(false)
    expect(execArgv.some((flag) => flag.startsWith('--allow-fs-write'))).toBe(false)
    expect(execArgv).toContain(`--allow-fs-read=${scriptsFolder}`)
  })
})

describe('the packages of the workbench script process of a project', () => {
  let root: string
  let host: ScriptHost

  beforeAll(async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-workbench-packages-')))
    await makeLayout(root, [NOISE, PNG])
    const scripts = join(root, 'workbench', 'scripts')
    await writeFile(join(scripts, 'Widget.script.json'), SIDECAR)
    await writeFile(
      join(scripts, 'Widget.ts'),
      `import { bonus } from 'png'
export default { 'use-png': () => ({ title: 'png-' + String(bonus()) }) }
`,
    )
    host = await startScriptHost({ folder: scripts, onLine: () => undefined })
  }, 30_000)

  afterAll(async () => {
    await host.close()
    expect(await untilNone(root, 9000)).toEqual([])
    await rm(root, { recursive: true, force: true })
  }, 20_000)

  it('imports a package of workbench/package.json', () => {
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    const part = host.update.apply(started, send('use-png'), context())
    expect(part.fault).toBeNull()
    expect(JSON.stringify(part)).toContain('png-7')
  }, 10_000)
})

describe('the workbench script process of a host that runs tasks', () => {
  let root: string
  let scriptsFolder: string
  let host: ScriptHost
  let server: Server
  let connections = 0

  const handlers = (port: number): string => `
import net from 'node:net'
export default {
  connect: () => {
    net.connect(${String(port)}, '127.0.0.1').on('error', (error) => {
      globalThis.connectError = error.code
    })
  },
  'connect-result': () => ({ title: globalThis.connectError }),
  noop: () => ({ title: 'done' }),
}
`

  /**
   * The flags of the command line of a process.
   */
  const flagsOf = (pid: number): string[] =>
    readFileSync(`/proc/${String(pid)}/cmdline`, 'utf8')
      .split('\0')
      .filter((word) => word.startsWith('--'))

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-task-permissions-'))
    scriptsFolder = join(root, 'scripts')
    await mkdir(scriptsFolder)
    server = createServer((socket) => {
      connections += 1
      socket.destroy()
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as { port: number }).port
    await writeFile(join(scriptsFolder, 'Widget.script.json'), SIDECAR)
    await writeFile(join(scriptsFolder, 'Widget.ts'), handlers(port))
    host = await startScriptHost({
      folder: scriptsFolder,
      onLine: () => undefined,
      taskBytes: () => Promise.reject(new Error('The test gives no bytes.')),
    })
  }, 30_000)

  afterAll(async () => {
    await host.close()
    expect(await untilNone(root, 9000)).toEqual([])
    await new Promise((resolve) => server.close(resolve))
    await rm(root, { recursive: true, force: true })
  }, 20_000)

  it('keeps no --allow-net in the script process while the task process has it on Node.js 25 or later', async () => {
    const { digest } = await loadScriptSet(scriptsFolder)
    const outcome = await host.tasks.execute(
      {
        component: C1,
        mark: {
          entity: E1,
          script: 'Widget',
          event: { type: 'noop', values: {} },
          props: {},
          version: 1,
          digest,
          timeLimit: 5,
          seq: 1,
          path: [C1],
          pending: [],
          cycle: null,
          status: 'working',
          error: null,
          progress: null,
          made: null,
          outOfDate: false,
        },
        state: {},
      },
      new AbortController().signal,
      () => undefined,
    )
    expect(outcome).toEqual({ result: { title: 'done' } })
    expect(flagsOf(host.pid)).toContain('--permission')
    expect(flagsOf(host.pid).some((flag) => flag.startsWith('--allow-net'))).toBe(false)
    const taskPids = processesOf(`task-process-entry.js ${scriptsFolder}`)
    expect(taskPids).toHaveLength(1)
    expect(flagsOf(taskPids[0]).some((flag) => flag.startsWith('--allow-net'))).toBe(major >= 25)
  }, 20_000)

  it('denies a TCP connection of a workbench script', async (ctx) => {
    if (major < 25) {
      ctx.skip('Node.js 24 has no network permission.')
    }
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    const connect = host.update.apply(started, send('connect'), context())
    expect(connect.fault).toBeNull()
    await vi.waitFor(
      () => {
        const result = host.update.apply(started, send('connect-result'), context())
        expect(JSON.stringify(result)).toContain('ERR_ACCESS_DENIED')
      },
      { timeout: 5_000 },
    )
    expect(connections).toBe(0)
  }, 10_000)
})
