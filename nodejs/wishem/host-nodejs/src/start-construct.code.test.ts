import fs from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'

import { codeInputs } from '@thrashplay/wishem-core'
import type { CodePart } from '@thrashplay/wishem-core'
import { hubInputs, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { Hub, Port, RemoteLink, WebSocketLike } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'

import type { CodeSync } from './code-storage.js'
import { contentHash } from './content-hash.js'
import { startConstruct } from './start-construct.js'
import type { Construct, ConstructOptions } from './start-construct.js'
import { comp } from './test/components.js'

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const WAIT_MS = 15_000

const A = 'export const a = 1\n'
const B = 'export const b = 2\n'
const HAND = 'export const hand = 3\n'
const MOVED = 'export const moved = 4\n'
const NEWER = 'export const newer = 5\n'
const VIEW = 'export const view = 6\n'
const VIEW_EDIT = 'export const view = 7\n'
const PRODUCT_A = 'export const productA = 8\n'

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

const put = (folder: string, files: Record<string, string>) => {
  fs.mkdirSync(folder, { recursive: true })
  for (const [name, text] of Object.entries(files)) {
    fs.writeFileSync(path.join(folder, name), text)
  }
}

const leftovers = (folder: string) =>
  fs.existsSync(folder) ? fs.readdirSync(folder).filter((name) => /\.(tmp|wishem-old)$/.test(name)) : []

const activeWatchers = () => process.getActiveResourcesInfo().filter((name) => name === 'FSEvent').length

describe('startConstruct with code', { timeout: 60_000 }, () => {
  let root: string
  let dirs: Record<'base' | 'product' | 'sScripts' | 'sViews' | 'pScripts' | 'pViews', string>
  let lines: string[]
  let syncs: { store: string; sync: CodeSync }[]
  let construct: Construct | undefined
  let sockets: WebSocket[]
  let links: RemoteLink[]
  let ports: Port[]
  let opened: { folder: string; closed: boolean }[]
  let waiters: (() => void)[]
  let blockers: { listener: ReturnType<typeof createServer>; port: number }[]
  const realWatch = fs.watch.bind(fs)

  const notify = () => {
    for (const waiter of [...waiters]) {
      waiter()
    }
  }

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

  const start = async (options: Partial<ConstructOptions> = {}) => {
    construct = await startConstruct({
      folder: dirs.base,
      product: dirs.product,
      port: 0,
      log: (line) => {
        lines.push(line)
        notify()
      },
      onCodeSync: (store, sync) => {
        syncs.push({ store, sync })
        notify()
      },
      ...options,
    })
    return construct
  }

  const bothTargets = () => ({
    store: { scripts: dirs.sScripts, views: dirs.sViews },
    product: { scripts: dirs.pScripts, views: dirs.pViews },
  })

  const part = (started: Construct, id: string) => started.hub.read()[id] as CodePart | undefined
  const watchedCodeFolders = () =>
    opened.filter((entry) => !entry.closed && Object.values(dirs).includes(entry.folder)).length

  const person = (started: Construct) => {
    const port = started.hub.attach({ id: 'person', kind: 'input' })
    ports.push(port)
    return port
  }

  const rewind = async (started: Construct, seq: number) => {
    const outcome = await person(started).submit(hubInputs.rewind(seq))
    expect(outcome.ok).toBe(true)
  }

  const syncsOf = (store: string) => syncs.filter((entry) => entry.store === store).map((entry) => entry.sync)

  const replacedFiles = (model: string, role: string) => {
    const base = path.join(model, '.wishem', 'replaced')
    if (!fs.existsSync(base)) {
      return []
    }
    return fs
      .readdirSync(base)
      .flatMap((stamp) => {
        const folder = path.join(base, stamp, role)
        return fs.existsSync(folder) ? fs.readdirSync(folder).map((name) => path.join(folder, name)) : []
      })
      .map((file) => `${path.basename(file)}=${fs.readFileSync(file, 'utf8')}`)
  }

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'construct-code-')))
    dirs = {
      base: path.join(root, 'base'),
      product: path.join(root, 'product'),
      sScripts: path.join(root, 'store-scripts'),
      sViews: path.join(root, 'store-views'),
      pScripts: path.join(root, 'product-scripts'),
      pViews: path.join(root, 'product-views'),
    }
    writeModel(dirs.base)
    writeModel(dirs.product)
    put(dirs.sScripts, { 'Color.ts': A })
    put(dirs.sViews, { 'View.ts': VIEW })
    put(dirs.pScripts, { 'Count.ts': PRODUCT_A })
    put(dirs.pViews, {})
    lines = []
    syncs = []
    construct = undefined
    sockets = []
    links = []
    ports = []
    opened = []
    waiters = []
    blockers = []
    vi.spyOn(fs, 'watch').mockImplementation((folder: fs.PathLike, ...rest: unknown[]) => {
      const watcher = (realWatch as (...args: unknown[]) => fs.FSWatcher)(folder, ...rest)
      const entry = { folder: String(folder), closed: false }
      opened.push(entry)
      const close = watcher.close.bind(watcher)
      watcher.close = () => {
        entry.closed = true
        close()
      }
      return watcher
    })
  })

  afterEach(async () => {
    links.forEach((link) => {
      link.close()
    })
    sockets.forEach((socket) => {
      socket.terminate()
    })
    ports.forEach((port) => {
      port.close()
    })
    await construct?.close()
    await Promise.all(
      blockers.map(
        ({ listener }) =>
          new Promise<void>((resolve) => {
            listener.close(() => {
              resolve()
            })
          }),
      ),
    )
    vi.restoreAllMocks()
    fs.rmSync(root, { recursive: true, force: true })
  })

  describe('The parts', () => {
    it('adds code and product-code with the texts of the files of both targets', async () => {
      const started = await start({ code: bothTargets() })
      expect(part(started, 'code')).toEqual({ 'scripts/Color.ts': A, 'views/View.ts': VIEW })
      expect(part(started, 'product-code')).toEqual({ 'scripts/Count.ts': PRODUCT_A })
    })

    it('adds no code part, and watches no folder, with no code folder', async () => {
      const started = await start()
      expect(part(started, 'code')).toBeUndefined()
      expect(part(started, 'product-code')).toBeUndefined()
      expect(opened.filter((entry) => Object.values(dirs).includes(entry.folder))).toEqual([])
      const free = started.hub.attach({ id: 'code-files', kind: 'input' })
      free.close()
    })

    it('keeps only the role that has a folder', async () => {
      const started = await start({ code: { store: { scripts: dirs.sScripts } } })
      expect(part(started, 'code')).toEqual({ 'scripts/Color.ts': A })
      expect(part(started, 'product-code')).toBeUndefined()
      expect(opened.some((entry) => entry.folder === dirs.sViews)).toBe(false)
    })

    it('keeps only the product', async () => {
      const started = await start({ code: { product: { scripts: dirs.pScripts } } })
      expect(part(started, 'code')).toBeUndefined()
      expect(part(started, 'product-code')).toEqual({ 'scripts/Count.ts': PRODUCT_A })
    })

    it('adds no product-code part for a product with no code.product', async () => {
      const started = await start({ code: { store: { scripts: dirs.sScripts } } })
      expect(started.hub.read()['product-code']).toBeUndefined()
      expect(started.hub.read().product).toBeDefined()
    })

    it('fails the start for code folders of a product with no product', async () => {
      await expect(start({ product: undefined, code: { product: { scripts: dirs.pScripts } } })).rejects.toThrow(
        /product/,
      )
      expect(opened).toEqual([])
    })
  })

  describe('The lines', () => {
    it('prints a line of the store with no product prefix and a line of the product with it', async () => {
      put(dirs.sScripts, { 'Link.ts': A })
      fs.rmSync(path.join(dirs.sScripts, 'Link.ts'))
      fs.symlinkSync(path.join(dirs.sScripts, 'Color.ts'), path.join(dirs.sScripts, 'Link.ts'))
      fs.symlinkSync(path.join(dirs.pScripts, 'Count.ts'), path.join(dirs.pScripts, 'Link.ts'))
      await start({ code: bothTargets() })
      const store = lines.filter((line) => line.includes(path.join(dirs.sScripts, 'Link.ts')))
      const product = lines.filter((line) => line.includes(path.join(dirs.pScripts, 'Link.ts')))
      expect(store).toHaveLength(1)
      expect(store).toEqual([
        `wishem: ${path.join(dirs.sScripts, 'Link.ts')} is not kept in the state: it is not a regular file`,
      ])
      expect(product).toEqual([
        `wishem: product: ${path.join(dirs.pScripts, 'Link.ts')} is not kept in the state: it is not a regular file`,
      ])
    })

    it('prints one line for a code folder that cannot be read, and keeps the other folder', async () => {
      const missing = path.join(dirs.base, 'no-such-views')
      put(dirs.sScripts, { 'Color.ts': A })
      const started = await start({ code: { store: { scripts: dirs.sScripts, views: missing } } })
      const own = lines.filter((line) => line.includes(missing))
      expect(own).toHaveLength(1)
      expect(own[0]).toMatch(
        new RegExp(
          `^wishem: the folder ${missing} cannot be read, so its code is not kept: ENOENT: no such file or directory`,
        ),
      )
      expect(part(started, 'code')?.['scripts/Color.ts']).toBe(A)
    })

    it.skipIf(process.getuid?.() === 0)(
      'prints one line for a code folder that is not allowed to be read',
      async () => {
        const locked = path.join(dirs.base, 'locked-views')
        fs.mkdirSync(locked)
        fs.chmodSync(locked, 0o000)
        try {
          await start({ code: { store: { scripts: dirs.sScripts, views: locked } } })
          const own = lines.filter((line) => line.includes(locked))
          expect(own).toHaveLength(1)
          expect(own[0]).toMatch(
            new RegExp(`^wishem: the folder ${locked} cannot be read, so its code is not kept: EACCES`),
          )
        } finally {
          fs.chmodSync(locked, 0o700)
        }
      },
    )
  })

  describe('The repair', () => {
    const crash = (folder: string, name: string, moved: string, newer?: string) => {
      put(folder, { [`.${name}.deadbeef.wishem-old`]: moved })
      if (newer === undefined) {
        fs.rmSync(path.join(folder, name), { force: true })
      } else {
        put(folder, { [name]: newer })
      }
    }

    it('puts a moved file back before the first read, so the part has it', async () => {
      crash(dirs.sScripts, 'Color.ts', MOVED)
      crash(dirs.pScripts, 'Count.ts', B)
      const started = await start({ code: bothTargets() })
      expect(fs.readFileSync(path.join(dirs.sScripts, 'Color.ts'), 'utf8')).toBe(MOVED)
      expect(part(started, 'code')?.['scripts/Color.ts']).toBe(MOVED)
      expect(part(started, 'product-code')?.['scripts/Count.ts']).toBe(B)
      expect(leftovers(dirs.sScripts)).toEqual([])
      expect(leftovers(dirs.pScripts)).toEqual([])
    })

    it('repairs each target with one line, and keeps the moved file in its own model folder', async () => {
      crash(dirs.sScripts, 'Color.ts', MOVED, NEWER)
      crash(dirs.pScripts, 'Count.ts', 'export const pm = 9\n', PRODUCT_A)
      const started = await start({ code: bothTargets() })
      const store = lines.filter((line) => line.includes(path.join(dirs.sScripts, 'Color.ts')))
      const product = lines.filter((line) => line.includes(path.join(dirs.pScripts, 'Count.ts')))
      expect(store).toHaveLength(1)
      expect(store[0]).toMatch(/^wishem: .* has a newer file/)
      expect(store[0]).not.toContain('product: ')
      expect(product).toHaveLength(1)
      expect(product[0]).toMatch(/^wishem: product: .* has a newer file/)
      expect(replacedFiles(dirs.base, 'scripts')).toEqual([`Color.ts=${MOVED}`])
      expect(replacedFiles(dirs.product, 'scripts')).toEqual(['Count.ts=export const pm = 9\n'])
      expect(part(started, 'code')?.['scripts/Color.ts']).toBe(NEWER)
      expect(leftovers(dirs.sScripts)).toEqual([])
      expect(leftovers(dirs.pScripts)).toEqual([])
    })

    it('leaves a moved file of a folder that is only read, and prints no line', async () => {
      crash(dirs.sViews, 'View.ts', MOVED, NEWER)
      const started = await start({ code: { store: { ...bothTargets().store, readOnly: ['views'] } } })
      expect(leftovers(dirs.sViews)).toEqual(['.View.ts.deadbeef.wishem-old'])
      expect(lines.filter((line) => line.includes('View.ts'))).toEqual([])
      expect(part(started, 'code')?.['views/View.ts']).toBe(NEWER)
    })
  })

  describe('A folder that is only read', () => {
    it('keeps the hand edit after a rewind to the state before it', async () => {
      const started = await start({ code: { store: { ...bothTargets().store, readOnly: ['views'] } } })
      fs.writeFileSync(path.join(dirs.sViews, 'View.ts'), VIEW_EDIT)
      await until(() => part(started, 'code')?.['views/View.ts'] === VIEW_EDIT, 'the edit in the part')
      const count = syncsOf('store').length
      await rewind(started, 0)
      await until(
        () => syncsOf('store').length > count && part(started, 'code')?.['views/View.ts'] === VIEW_EDIT,
        'the part with the text of the disk',
      )
      expect(fs.readFileSync(path.join(dirs.sViews, 'View.ts'), 'utf8')).toBe(VIEW_EDIT)
      expect(replacedFiles(dirs.base, 'views')).toEqual([])
    })
  })

  describe('The write of a rewind', () => {
    it('puts the replaced file of each target into its own model folder, and serves no bytes of it', async () => {
      const started = await start({ code: bothTargets() })
      fs.writeFileSync(path.join(dirs.sScripts, 'Color.ts'), HAND)
      fs.writeFileSync(path.join(dirs.pScripts, 'Count.ts'), B)
      await until(
        () =>
          part(started, 'code')?.['scripts/Color.ts'] === HAND &&
          part(started, 'product-code')?.['scripts/Count.ts'] === B,
        'both edits in the parts',
      )
      await rewind(started, 0)
      await until(
        () => replacedFiles(dirs.base, 'scripts').length > 0 && replacedFiles(dirs.product, 'scripts').length > 0,
        'the replaced files',
      )
      expect(replacedFiles(dirs.base, 'scripts')).toEqual([`Color.ts=${HAND}`])
      expect(replacedFiles(dirs.product, 'scripts')).toEqual([`Count.ts=${B}`])
      expect(fs.readFileSync(path.join(dirs.sScripts, 'Color.ts'), 'utf8')).toBe(A)
      for (const text of [HAND, B]) {
        const response = await fetch(`${started.url}/bytes/${contentHash(new TextEncoder().encode(text))}`)
        expect(response.status).toBe(404)
      }
    })

    it('gives the store name and the paths to holdCodeWrite, and the sync to onCodeSync', async () => {
      const held: { store: string; paths: readonly string[] }[] = []
      const started = await start({
        code: bothTargets(),
        holdCodeWrite: (store, paths) => {
          held.push({ store, paths })
          return Promise.resolve()
        },
      })
      fs.writeFileSync(path.join(dirs.pScripts, 'Count.ts'), B)
      await until(() => part(started, 'product-code')?.['scripts/Count.ts'] === B, 'the edit')
      await rewind(started, 0)
      await until(() => held.length > 0, 'the hold of a write')
      expect(held).toEqual([{ store: 'product', paths: ['scripts/Count.ts'] }])
      await until(() => syncsOf('product').some((sync) => sync.written.includes('scripts/Count.ts')), 'the write')
    })
  })

  describe('The order and the failures', () => {
    it('starts the watch of the code folders after onStart', async () => {
      let during = -1
      await start({
        code: bothTargets(),
        onStart: () => {
          during = watchedCodeFolders()
        },
      })
      expect(during).toBe(0)
      expect(watchedCodeFolders()).toBeGreaterThan(0)
    })

    it('leaves no watch, no handle, and no temporary file after an onStart that fails', async () => {
      const before = activeWatchers()
      let captured: Hub | undefined
      await expect(
        start({
          code: bothTargets(),
          onStart: (hub) => {
            captured = hub
            throw new Error('the start stops')
          },
        }),
      ).rejects.toThrow('the start stops')
      expect(captured?.status).toBe('stopped')
      expect(watchedCodeFolders()).toBe(0)
      expect(activeWatchers()).toBe(before)
      for (const folder of [dirs.sScripts, dirs.sViews, dirs.pScripts, dirs.pViews]) {
        expect(leftovers(folder)).toEqual([])
      }
    })

    it('leaves no watch, no handle, and no temporary file when the port is in use', async () => {
      const listener = createServer()
      await new Promise<void>((resolve) => listener.listen(0, '127.0.0.1', resolve))
      const { port } = listener.address() as AddressInfo
      blockers.push({ listener, port })
      const before = activeWatchers()
      let captured: Hub | undefined
      await expect(
        start({
          code: bothTargets(),
          port,
          onStart: (hub) => {
            captured = hub
          },
        }),
      ).rejects.toThrow(/EADDRINUSE/)
      expect(captured?.status).toBe('stopped')
      expect(watchedCodeFolders()).toBe(0)
      expect(opened).toEqual([])
      expect(activeWatchers()).toBe(before)
      for (const folder of [dirs.sScripts, dirs.sViews, dirs.pScripts, dirs.pViews]) {
        expect(leftovers(folder)).toEqual([])
      }
    })

    it('closes each watch at close() and takes no edit afterward', async () => {
      const started = await start({ code: bothTargets() })
      expect(watchedCodeFolders()).toBeGreaterThan(0)
      await started.close()
      expect(watchedCodeFolders()).toBe(0)
      for (const folder of [dirs.sScripts, dirs.sViews, dirs.pScripts, dirs.pViews]) {
        expect(leftovers(folder)).toEqual([])
      }
    })
  })

  describe('The link', () => {
    const open = async (started: Construct, id: string) => {
      const socket = new WebSocket(started.linkUrl)
      sockets.push(socket)
      const link = await openLink(await webSocketChannel(socket as unknown as WebSocketLike), [{ id, kind: 'input' }])
      links.push(link)
      return link
    }
    const REASON = 'not-permitted'

    const folderBytes = () =>
      Object.fromEntries(
        [dirs.sScripts, dirs.sViews, dirs.pScripts, dirs.pViews].flatMap((folder) =>
          fs
            .readdirSync(folder)
            .map((name) => [path.join(folder, name), fs.readFileSync(path.join(folder, name), 'utf8')]),
        ),
      )

    it.each(['page-input', 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'])(
      'refuses set-files of each part for the ID %s, and keeps the record and the files',
      async (clientId) => {
        const started = await start({ code: bothTargets() })
        const link = await open(started, clientId)
        const before = folderBytes()
        for (const id of ['code', 'product-code']) {
          const length = started.hub.record().length
          const result = await link.ports[clientId].submit(codeInputs(id).setFiles({ 'scripts/Color.ts': HAND }))
          expect(result).toMatchObject({ ok: false, reason: REASON })
          expect(started.hub.record()).toHaveLength(length)
          expect(folderBytes()).toEqual(before)
        }
        expect(part(started, 'code')?.['scripts/Color.ts']).toBe(A)
      },
    )

    it('gives id-in-use for an attach of code-files and product-code-files', async () => {
      const started = await start({ code: bothTargets() })
      for (const id of ['code-files', 'product-code-files', 'code-files-writer']) {
        const socket = new WebSocket(started.linkUrl)
        sockets.push(socket)
        await expect(
          openLink(await webSocketChannel(socket as unknown as WebSocketLike), [{ id, kind: 'input' }]),
        ).rejects.toMatchObject({ reason: 'id-in-use' })
      }
    })

    it('restores a file with a rewind through the link', async () => {
      const started = await start({ code: bothTargets() })
      fs.writeFileSync(path.join(dirs.sScripts, 'Color.ts'), HAND)
      await until(() => part(started, 'code')?.['scripts/Color.ts'] === HAND, 'the edit')
      const link = await open(started, 'page-input')
      const result = await link.ports['page-input'].submit(hubInputs.rewind(0))
      expect(result.ok).toBe(true)
      await until(() => fs.readFileSync(path.join(dirs.sScripts, 'Color.ts'), 'utf8') === A, 'the restored file')
    })
  })
})
