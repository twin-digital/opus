// @vitest-environment node
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { startWorkbench, type Workbench, type WorkbenchOptions } from '../scripts/start.js'

const here = import.meta.dirname
const baseModel = join(here, '..', '..', 'workbench', 'model')
const sampleProduct = join(here, '..', '..', 'sample-product', 'model')
const sampleViews = join(here, '..', '..', 'sample-product', 'views', 'react')
const builtInViews = resolve(here, 'views')

const START_MS = 30_000
const REQUEST_MS = 5_000
const MESSAGE_MS = 10_000
const CLOSE_MS = 15_000
const TEST_MS = 90_000
// The first save can be lost, so each attempt is short. The attempts give 18 s in total.
const SAVE_WAIT_MS = 2_000
const SAVE_ATTEMPTS = 9
const REMOVE_MS = 20_000
const REMOVE_STABLE_MS = 1_500
const REMOVE_POLL_MS = 200

const NOTE_VIEW = '{ "kind": "react", "componentType": "ct_note" }\n'
const note = (text: string) => `export default function Note() {\n  return <p>${text}</p>\n}\n`
const BROKEN = 'export default function Note() {\n  return <p>\n'

interface ListEntry {
  sidecar: string
  view: string | null
  problem?: string
}

/**
 * Removes a folder until it stays gone; the dependency optimizer of the server can write after the close.
 */
const removeFolder = async (folder: string) => {
  const deadline = Date.now() + REMOVE_MS
  let goneSince = Number.POSITIVE_INFINITY
  while (Date.now() < deadline) {
    rmSync(folder, { recursive: true, force: true })
    if (existsSync(folder)) {
      goneSince = Number.POSITIVE_INFINITY
    } else if (goneSince === Number.POSITIVE_INFINITY) {
      goneSince = Date.now()
    } else if (Date.now() - goneSince >= REMOVE_STABLE_MS) {
      return
    }
    // eslint-disable-next-line wishem/no-fixed-wait -- the folder must stay gone, which has no event
    await new Promise((resolvePromise) => setTimeout(resolvePromise, REMOVE_POLL_MS))
  }
  rmSync(folder, { recursive: true, force: true })
}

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

describe('the workbench views of a project on the page server', { timeout: TEST_MS }, () => {
  let folder = ''
  let model = ''
  let project = ''
  let lines: string[] = []
  let workbench: Workbench | undefined
  let sockets: WebSocket[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-project-views-'))
    model = join(folder, 'model')
    project = join(folder, 'views')
    cpSync(baseModel, model, { recursive: true })
    mkdirSync(project)
    lines = []
  })

  afterEach(
    async () => {
      for (const socket of sockets) {
        socket.close()
      }
      sockets = []
      if (workbench !== undefined) {
        await within('close', workbench.close(), CLOSE_MS)
        workbench = undefined
      }
      await removeFolder(folder)
    },
    CLOSE_MS * 2 + REMOVE_MS,
  )

  const start = async (extra: WorkbenchOptions = {}) => {
    workbench = await within(
      'start',
      startWorkbench({
        model,
        noScripts: true,
        port: 0,
        hubPort: 0,
        viewTypes: false,
        cacheDir: join(folder, 'cache'),
        secretsFile: join(folder, 'secrets.json'),
        log: (line) => lines.push(line),
        ...extra,
      }),
      START_MS,
    )
    return workbench
  }

  const get = (path: string) => fetch(new URL(path, workbench?.pageUrl), { signal: AbortSignal.timeout(REQUEST_MS) })

  const list = async (path = '/@wishem/workbench-views.json') => {
    const response = await get(path)
    expect(response.status).toBe(200)
    return ((await response.json()) as { views: ListEntry[] }).views
  }

  /**
   * Opens the HMR socket and collects the messages that come after the connected message.
   */
  const openSocket = async () => {
    const socket = new WebSocket((workbench?.pageUrl ?? '').replace('http:', 'ws:'), 'vite-hmr')
    sockets.push(socket)
    const messages: string[] = []
    const waiters: (() => void)[] = []
    socket.addEventListener('message', (event) => {
      messages.push(String(event.data))
      for (const waiter of [...waiters]) {
        waiter()
      }
    })
    const waitFor = (what: string, found: (messages: string[]) => boolean, ms = MESSAGE_MS) =>
      within(
        `${what} (messages: ${messages.join(' | ').slice(0, 600)})`,
        new Promise<void>((resolvePromise) => {
          const check = () => {
            if (found(messages)) {
              waiters.splice(waiters.indexOf(check), 1)
              resolvePromise()
            }
          }
          waiters.push(check)
          check()
        }),
        ms,
      )
    /**
     * Saves the file again with new text until the message comes, because the watcher drops a change that follows a change within 50 ms.
     */
    const save = async (what: string, file: string, text: (attempt: number) => string) => {
      for (let attempt = 1; attempt <= SAVE_ATTEMPTS; attempt += 1) {
        writeFileSync(file, text(attempt))
        try {
          await waitFor(what, reloaded, SAVE_WAIT_MS)
          return
        } catch (error) {
          if (attempt === SAVE_ATTEMPTS) {
            throw error
          }
        }
      }
    }
    await waitFor('connected message', (all) => all.some((text) => text.includes('"connected"')))
    messages.length = 0
    return { messages, waitFor, save }
  }

  const reloaded = (messages: string[]) => messages.some((text) => text.includes('full-reload'))
  const updated = (file: string) => (messages: string[]) =>
    messages.some((text) => text.includes('"update"') && text.includes(file))

  const writeNote = (view: string, sidecar = NOTE_VIEW) => {
    writeFileSync(join(project, 'Note.view.json'), sidecar)
    writeFileSync(join(project, 'Note.tsx'), view)
  }

  const loadedLines = () => lines.filter((line) => line.startsWith('wishem: workbench views'))

  describe('the list', () => {
    it('lists the project folder and serves each address', async () => {
      writeNote(note('one'))
      writeFileSync(join(project, 'Lamp.view.json'), '{ "kind": "react", "componentType": "ct_lamp" }\n')
      await start({ views: project })

      const views = await list()
      expect(views).toEqual([
        { sidecar: `/@fs${join(project, 'Lamp.view.json')}`, view: null, problem: 'Lamp.tsx does not exist.' },
        { sidecar: `/@fs${join(project, 'Note.view.json')}`, view: `/@fs${join(project, 'Note.tsx')}` },
      ])
      const sidecar = await get(views[1]?.sidecar ?? '')
      expect(sidecar.status).toBe(200)
      expect(await sidecar.text()).toContain('ct_note')
      const code = await get(views[1]?.view ?? '')
      expect(code.status).toBe(200)
      expect(await code.text()).toContain('one')
    })

    it('gives an empty list with no views option', async () => {
      await start({ writeViews: false })
      expect(await list()).toEqual([])
      expect(loadedLines()).toEqual([])
    })

    it('gives an empty list with the views folder of the package', async () => {
      await start({ views: builtInViews, writeViews: false })
      expect(await list()).toEqual([])
      expect(loadedLines()).toEqual([])
    })

    it('gives an empty list and a line for a folder that does not exist', async () => {
      const missing = join(folder, 'none')
      await start({ views: missing })
      expect(await list()).toEqual([])
      expect(lines).toContain(`wishem: the workbench views folder ${missing} does not exist`)
      expect(loadedLines()).toEqual([])
    })

    it('serves the files of a folder that is a link to a folder outside the workspace', async () => {
      const real = join(folder, 'real-views')
      mkdirSync(real)
      writeFileSync(join(real, 'Note.view.json'), NOTE_VIEW)
      writeFileSync(join(real, 'Note.tsx'), note('linked'))
      const link = join(folder, 'link-views')
      symlinkSync(real, link)
      await start({ views: link })

      const views = await list()
      expect(views).toHaveLength(1)
      for (const address of [views[0]?.sidecar, views[0]?.view]) {
        expect((await get(address ?? '')).status).toBe(200)
      }
      for (const name of ['Note.view.json', 'Note.tsx']) {
        expect((await get(`/@fs${join(real, name)}`)).status).toBe(200)
      }
    })

    it('prints the line of the folder after the line of the model', async () => {
      await start({ views: project })
      const index = lines.indexOf(`wishem: model ${model}`)
      expect(index).toBeGreaterThanOrEqual(0)
      expect(lines[index + 1]).toBe(`wishem: workbench views ${project}`)
    })
  })

  describe('the overlay of Vite', () => {
    it('is off with a project folder', async () => {
      await start({ views: project })
      expect(await (await get('/@vite/client')).text()).toContain('const enableOverlay = false')
    })

    it('is on with no project folder', async () => {
      await start({ writeViews: false })
      expect(await (await get('/@vite/client')).text()).toContain('const enableOverlay = true')
    })
  })

  describe('a change of a project view', () => {
    const loadNote = async () => {
      const [entry] = await list()
      expect((await get(entry.view ?? '')).status).toBe(200)
    }

    it('sends the update of a loaded view and no full reload before it', async () => {
      writeNote(note('one'))
      await start({ views: project })
      await loadNote()
      const socket = await openSocket()

      writeFileSync(join(project, 'Note.tsx'), note('two'))
      await socket.waitFor('update message', updated('Note.tsx'))

      expect(reloaded(socket.messages)).toBe(false)
    })

    it('sends a full reload for a change that cannot be transformed and for the next correct change', async () => {
      writeNote(note('one'))
      await start({ views: project })
      await loadNote()
      const socket = await openSocket()

      writeFileSync(join(project, 'Note.tsx'), BROKEN)
      await socket.waitFor('full reload of the broken file', reloaded)
      socket.messages.length = 0

      await socket.save('full reload of the correct file', join(project, 'Note.tsx'), (attempt) =>
        note(`three ${String(attempt)}`),
      )
    })

    it('sends a full reload for a correct save of a file that was broken before the first request', async () => {
      writeNote(BROKEN)
      await start({ views: project })
      await list()
      const socket = await openSocket()

      writeFileSync(join(project, 'Note.tsx'), note('fixed'))
      await socket.waitFor('full reload of the correct file', reloaded)
    })

    it('sends a full reload when a view file is added', async () => {
      await start({ views: project })
      const socket = await openSocket()
      writeNote(note('new'))
      await socket.waitFor('full reload of the added file', reloaded)
    })

    it('sends a full reload when a view file is removed', async () => {
      writeNote(note('one'))
      await start({ views: project })
      await list()
      const socket = await openSocket()
      rmSync(join(project, 'Note.tsx'))
      await socket.waitFor('full reload of the removed file', reloaded)
    })

    it('sends a full reload when a sidecar changes', async () => {
      writeNote(note('one'))
      await start({ views: project })
      await list()
      const socket = await openSocket()
      writeFileSync(join(project, 'Note.view.json'), '{ "kind": "react", "componentType": "ct_note2" }\n')
      await socket.waitFor('full reload of the sidecar', reloaded)
    })
  })

  describe('a change of a product view', () => {
    let productViews = ''
    const BROKEN_PRODUCT = 'export default function Broken() {\n  return <p>\n'

    beforeEach(() => {
      productViews = join(folder, 'product-views')
      cpSync(sampleViews, productViews, { recursive: true })
      cpSync(sampleProduct, join(folder, 'product'), { recursive: true })
    })

    const startProduct = () => start({ product: join(folder, 'product'), productViews })

    it('sends a full reload for a broken file and for the next correct change', async () => {
      await startProduct()
      const views = await list('/@wishem/product-views.json')
      const entry = views.find((item) => item.view?.endsWith('/ClearColor.tsx'))
      expect((await get(entry?.view ?? '')).status).toBe(200)
      const file = join(productViews, 'ClearColor.tsx')
      const original = readFileSync(file, 'utf8')
      const socket = await openSocket()

      writeFileSync(file, BROKEN_PRODUCT)
      await socket.waitFor('full reload of the broken file', reloaded)
      socket.messages.length = 0

      await socket.save('full reload of the correct file', file, (attempt) => `${original}\n// ${String(attempt)}\n`)
    })

    it('sends a full reload when a sidecar changes', async () => {
      await startProduct()
      await list('/@wishem/product-views.json')
      const socket = await openSocket()
      const file = join(productViews, 'ClearColor.view.json')
      writeFileSync(file, `${readFileSync(file, 'utf8')}\n`)
      await socket.waitFor('full reload of the sidecar', reloaded)
    })

    it('sends a full reload for a correct save of a file that was broken before the first request', async () => {
      const file = join(productViews, 'ClearColor.tsx')
      const original = readFileSync(file, 'utf8')
      writeFileSync(file, BROKEN_PRODUCT)
      await startProduct()
      await list('/@wishem/product-views.json')
      const socket = await openSocket()

      writeFileSync(file, original)
      await socket.waitFor('full reload of the correct file', reloaded)
    })
  })
})
