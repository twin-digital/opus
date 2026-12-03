import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import type { Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PNG, NOISE, makeLayout } from '../script-packages-support.js'
import { scriptProcessOptions } from '../script-process.js'
import { startScriptHost } from './host.js'
import type { ScriptHost } from './host.js'
import { SIDECAR, context, input, send, untilNone } from './host-test-support.js'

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
      await new Promise((resolve) => setTimeout(resolve, 300))
      expect(JSON.stringify(call('connect-result'))).toContain('ERR_ACCESS_DENIED')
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
