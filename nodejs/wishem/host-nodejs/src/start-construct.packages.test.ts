import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { packagesInputs } from '@thrashplay/wishem-core'
import type { InstalledVersions, PackagesPart } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink, WebSocketLike } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'

import type { InstallOutcome } from './package-storage.js'
import { startConstruct } from './start-construct.js'
import type { Construct } from './start-construct.js'
import { comp } from './test/components.js'

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
// Each wait is shorter than the 60 s test timeout, also for a larger PACKAGE_STORAGE_WAIT_MS.
const waitMs = (value: string | undefined) => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.min(n, 30_000) : 15_000
}
const WAIT_MS = waitMs(process.env.PACKAGE_STORAGE_WAIT_MS)
const PR = 'product/package.json'
const PR_TEXT = '{\n  "name": "product"\n}\n'
const WB_TEXT = '{\n  "name": "workbench"\n}\n'
const EMPTY: InstalledVersions = { workbench: {}, product: {} }
const REFUSED = ['set-files', 'lock', 'report'] as const

const writeModel = (folder: string) => {
  fs.mkdirSync(path.join(folder, 'definitions'), { recursive: true })
  fs.writeFileSync(
    path.join(folder, 'definitions', `${CT}.json`),
    JSON.stringify({ id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] }),
  )
  fs.writeFileSync(
    path.join(folder, 'state.json'),
    JSON.stringify({ entities: [{ id: E, enabled: true, components: [comp(E, CT, { [FLD]: 'Wishem' })] }] }),
  )
}

describe('startConstruct with packages', { timeout: 60_000 }, () => {
  let dir: string
  let project: string
  let construct: Construct | undefined
  let sockets: WebSocket[]
  let links: RemoteLink[]
  let calls: { force: boolean; finish: (outcome?: Partial<InstallOutcome>) => void }[]
  let waiters: (() => void)[]

  const until = (check: () => boolean, what: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters.splice(waiters.indexOf(test), 1)
        reject(new Error(`no ${what} in ${String(WAIT_MS)} ms`))
      }, WAIT_MS)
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
  const notify = () => {
    for (const waiter of [...waiters]) {
      waiter()
    }
  }

  const start = async () => {
    construct = await startConstruct({
      folder: path.join(dir, 'model'),
      port: 0,
      log: () => undefined,
      packages: {
        root: project,
        workspaceText: 'packages:\n  - workbench\n  - product\n',
        npmrcText: undefined,
        first: { install: { status: 'installed' }, installed: EMPTY },
        install: () =>
          new Promise<InstallOutcome>((resolve) => {
            calls.push({
              force: false,
              finish: (outcome) => {
                resolve({ run: { ok: true }, installed: EMPTY, restart: [], ...outcome })
              },
            })
            notify()
          }),
      },
    })
    construct.hub.attach({ id: 'watcher', kind: 'input' }).subscribe(notify)
    return construct
  }

  const part = (started: Construct) => started.hub.read().packages as PackagesPart | undefined

  const open = async (started: Construct, id: string) => {
    const socket = new WebSocket(started.linkUrl)
    sockets.push(socket)
    const link = await openLink(await webSocketChannel(socket as unknown as WebSocketLike), [{ id, kind: 'input' }])
    links.push(link)
    return link
  }

  beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'construct-packages-')))
    project = path.join(dir, 'project')
    writeModel(path.join(dir, 'model'))
    fs.mkdirSync(path.join(project, 'workbench'), { recursive: true })
    fs.mkdirSync(path.join(project, 'product'), { recursive: true })
    fs.writeFileSync(path.join(project, 'workbench', 'package.json'), WB_TEXT)
    fs.writeFileSync(path.join(project, PR), PR_TEXT)
    construct = undefined
    sockets = []
    links = []
    calls = []
    waiters = []
  })

  afterEach(async () => {
    links.forEach((link) => {
      link.close()
    })
    sockets.forEach((socket) => {
      socket.terminate()
    })
    await construct?.close()
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('mounts the part packages with the files and the first state', async () => {
    const started = await start()
    expect(part(started)).toEqual({
      files: { 'workbench/package.json': WB_TEXT, [PR]: PR_TEXT, 'pnpm-lock.yaml': null },
      install: { status: 'installed' },
      installed: EMPTY,
    })
  })

  it.each(REFUSED)('refuses packages/%s from a client of the link, and keeps the record and the file', async (name) => {
    const started = await start()
    const link = await open(started, 'page-input')
    const length = started.hub.record().length
    const payloads = {
      'set-files': packagesInputs.setFiles({ [PR]: '{}\n' }),
      lock: packagesInputs.lock({ lockfile: 'x\n', basis: { workbench: WB_TEXT, product: PR_TEXT } }),
      report: packagesInputs.report({ install: { status: 'needed' }, installed: EMPTY }),
    }
    const result = await link.ports['page-input'].submit(payloads[name])
    expect(result).toMatchObject({ ok: false, reason: 'not-permitted' })
    expect(started.hub.record()).toHaveLength(length)
    expect(fs.readFileSync(path.join(project, PR), 'utf8')).toBe(PR_TEXT)
  })

  it('applies and writes packages/add from a client of the link', async () => {
    const started = await start()
    const link = await open(started, 'page-input')
    const result = await link.ports['page-input'].submit(
      packagesInputs.add({ name: 'noise', range: '^1.0.0', side: 'product' }),
    )
    expect(result.ok).toBe(true)
    await until(() => calls.length === 1, 'the install call')
    expect(JSON.parse(fs.readFileSync(path.join(project, PR), 'utf8'))).toEqual({
      name: 'product',
      dependencies: { noise: '^1.0.0' },
    })
    calls[0].finish()
    await until(() => part(started)?.install.status === 'installed', 'the installed report')
  })
})
