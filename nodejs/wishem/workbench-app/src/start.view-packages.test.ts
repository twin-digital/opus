// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { callThroughClient, parseCalls } from '../scripts/call-tools.js'
import { startWorkbench, viewPackagesPlugin, type Workbench, type WorkbenchOptions } from '../scripts/start.js'

const here = import.meta.dirname
const fixture = join(here, '..', 'tests', 'fixtures', 'project-views')
const sampleProduct = join(here, '..', '..', 'sample-product', 'model')
const sampleViews = join(here, '..', '..', 'sample-product', 'views', 'react')
const packageRoot = resolve(here, '..')

const UI = '@thrashplay/wishem-ui'
const START_SCRIPT = join(here, '..', 'scripts', 'start.ts')
// A child process gives each CSS test its own Tailwind state.
const CHILD = `
const { startWorkbench } = await import(process.env.START_SCRIPT)
const workbench = await startWorkbench({
  ...JSON.parse(process.env.START_OPTIONS),
  noScripts: true,
  port: 0,
  hubPort: 0,
  viewTypes: false,
  log: () => undefined,
})
process.on('SIGTERM', () => {
  workbench.close().then(() => process.exit(0), () => process.exit(1))
})
console.log('PAGE ' + workbench.pageUrl)
await new Promise(() => undefined)
`
const EXIT_MS = 20_000
const START_MS = 30_000
const REQUEST_MS = 5_000
const MESSAGE_MS = 10_000
const CLOSE_MS = 15_000
const CALL_MS = 20_000
const REMOVE_MS = 20_000
const REMOVE_STABLE_MS = 1_500
const REMOVE_POLL_MS = 200
const SAVE_WAIT_MS = 6_000
const SAVE_ATTEMPTS = 3

// Tailwind scans the source of the package, so no class of a test is written whole in this file.
const spacing = (em: string) => `tracking-[${em}em]`
let counter = 0
/**
 * The rule that Tailwind writes for a class with an arbitrary letter spacing.
 */
const ruleOf = (name: string) => `letter-spacing: ${/\[([\d.]+em)\]/.exec(name)?.[1] ?? ''}`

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

/**
 * Gives the `<p>` of the copy of `Note.tsx` a class that no file of the package holds. Tailwind scans the folder of the
 * package, so the fixture holds no class and each test builds its own.
 */
const ownClass = (views: string, className: string) => {
  const file = join(views, 'Note.tsx')
  const text = readFileSync(file, 'utf8')
  expect(text).toContain('<p>')
  writeFileSync(file, text.replace('<p>', `<p className='${className}'>`))
}

/**
 * Ends a child process with SIGTERM, and with SIGKILL when it does not end in time.
 */
const stopChild = async (child: ChildProcess) => {
  if (child.exitCode !== null || child.signalCode !== null) {
    return
  }
  const exited = new Promise<void>((resolvePromise) => {
    child.once('close', () => {
      resolvePromise()
    })
  })
  child.kill('SIGTERM')
  try {
    await within('exit', exited, EXIT_MS)
  } catch {
    child.kill('SIGKILL')
    await exited
  }
}

/**
 * The module ids that a transformed module imports.
 */
const importsOf = (code: string) => [...code.matchAll(/from\s+["']([^"']+)["']/g)].map((match) => match[1])

/**
 * The CSS rules that the module of a style sheet holds, with no escape of the JavaScript string.
 */
const cssOf = (module: string) => module.replaceAll('\\\\', '\\').replaceAll('\\n', '\n')

// Each test has the timeout of its task; the limits of its waits sum to less.
const TIMEOUT_MS = 90_000
const SAVE_TIMEOUT_MS = 120_000
const CALLS_TIMEOUT_MS = 150_000
const CONNECT_MS = 10_000

describe('the toolkit and the styles of a workbench view of a project', { timeout: TIMEOUT_MS }, () => {
  let folder = ''
  let ownName = ''
  let newName = ''
  let model = ''
  let project = ''
  let lines: string[] = []
  let workbench: Workbench | undefined
  let pending: Promise<Workbench> | undefined
  let child: ChildProcess | undefined
  let childUrl = ''
  let sockets: WebSocket[] = []
  const extraFolders: string[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-view-packages-'))
    model = join(folder, 'model')
    project = join(folder, 'views')
    cpSync(join(fixture, 'model'), model, { recursive: true })
    cpSync(join(fixture, 'views'), project, { recursive: true })
    counter += 1
    ownName = spacing(`0.${String(50 + counter)}`)
    newName = spacing(`0.${String(70 + counter)}`)
    ownClass(project, ownName)
    lines = []
  })

  afterEach(
    async () => {
      for (const socket of sockets) {
        socket.close()
      }
      sockets = []
      try {
        if (workbench === undefined && pending !== undefined) {
          // A start that did not end in time: wait for it, so that the server gets closed.
          await within('late start', pending, START_MS).catch(() => undefined)
        }
        pending = undefined
        if (workbench !== undefined) {
          const closing = workbench
          workbench = undefined
          await within('close', closing.close(), CLOSE_MS)
        }
      } finally {
        try {
          if (child !== undefined) {
            const stopping = child
            child = undefined
            await stopChild(stopping)
          }
        } finally {
          try {
            for (const extra of extraFolders.splice(0)) {
              await removeFolder(extra)
            }
          } finally {
            await removeFolder(folder)
          }
        }
      }
    },
    START_MS + CLOSE_MS + EXIT_MS + REMOVE_MS * 2,
  )

  const start = async (extra: WorkbenchOptions = {}) => {
    const starting = startWorkbench({
      model,
      noScripts: true,
      port: 0,
      hubPort: 0,
      viewTypes: false,
      cacheDir: join(folder, 'cache'),
      secretsFile: join(folder, 'secrets.json'),
      log: (line) => lines.push(line),
      ...extra,
    })
    // A start that ends after the wait still gets closed in `afterEach`.
    pending = starting.then((started) => {
      workbench = started
      return started
    })
    return within('start', pending, START_MS)
  }

  /**
   * Starts a workbench in a new process, with its own cache folder.
   */
  const startInChild = async (extra: { views?: string } = {}) => {
    const started = spawn('node', ['--input-type=module', '-e', CHILD], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        START_SCRIPT,
        START_OPTIONS: JSON.stringify({
          model,
          cacheDir: join(folder, 'cache'),
          secretsFile: join(folder, 'secrets.json'),
          ...extra,
        }),
      },
    })
    child = started
    let output = ''
    childUrl = await within(
      'page address',
      new Promise<string>((resolvePromise, reject) => {
        const onData = (chunk: Buffer) => {
          output += chunk.toString()
          const address = /^PAGE (\S+)$/m.exec(output)?.[1]
          if (address !== undefined) {
            resolvePromise(address)
          }
        }
        started.stdout.on('data', onData)
        started.stderr.on('data', onData)
        started.once('close', () => {
          reject(new Error(`the process ended before the start:\n${output}`))
        })
      }),
      START_MS,
    )
  }

  const pageUrl = () => workbench?.pageUrl ?? childUrl

  const get = (path: string) => fetch(new URL(path, pageUrl()), { signal: AbortSignal.timeout(REQUEST_MS) })

  const text = async (path: string, status = 200) => {
    const response = await get(path)
    expect(response.status).toBe(status)
    return response.text()
  }

  /**
   * The CSS of the page: the module of `theme.css` that `/src/main.tsx` imports.
   */
  const pageCss = async () => {
    const main = await text('/src/main.tsx')
    const theme = /import\s+["']([^"']+theme\.css(?:\?[^"']*)?)["']/.exec(main)?.[1] ?? ''
    expect(theme).not.toBe('')
    return { id: theme, css: cssOf(await text(theme)) }
  }

  /**
   * The id of the toolkit module in the transform of a file.
   */
  const toolkitIdOf = async (path: string) => {
    const ids = importsOf(await text(path)).filter((id) => /wishem[-_/]ui[-_/.]/.test(id) && !id.endsWith('theme.css'))
    expect(ids).toHaveLength(1)
    return ids[0]
  }

  /**
   * Opens the HMR socket and collects the messages that come after the connected message.
   */
  const openSocket = async () => {
    const socket = new WebSocket(pageUrl().replace('http:', 'ws:'), 'vite-hmr')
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
    await waitFor('connected message', (all) => all.some((message) => message.includes('"connected"')))
    messages.length = 0
    return { messages, waitFor }
  }

  const reloaded = (messages: string[]) => messages.some((message) => message.includes('full-reload'))
  const cssUpdated = (messages: string[]) =>
    messages.some((message) => message.includes('"update"') && message.includes('theme.css'))

  const noteTsx = () => join(project, 'Note.tsx')

  describe('a project folder outside the workspace, through a link', () => {
    it('gives the view the module of the page, and maps no subpath', async () => {
      const real = join(folder, 'real-views')
      cpSync(project, real, { recursive: true })
      rmSync(project, { recursive: true })
      symlinkSync(real, project)
      writeFileSync(
        join(real, 'Sub.tsx'),
        `import { Badge } from '${UI}/src/index.ts'\nexport default () => <Badge variant='info'>x</Badge>\n`,
      )
      // `theme.css` is an exported subpath of the package, so only the map decides.
      writeFileSync(join(real, 'Exported.tsx'), `import '${UI}/theme.css'\nexport default () => null\n`)
      await start({ views: project })

      const pageId = await toolkitIdOf('/src/Page.tsx')
      expect(await toolkitIdOf(`/@fs${join(real, 'Note.tsx')}`)).toBe(pageId)
      await text(`/@fs${join(real, 'Sub.tsx')}`, 500)
      await text(`/@fs${join(real, 'Exported.tsx')}`, 500)
    })

    it('puts the class of the view in the CSS of the page', async () => {
      const real = join(folder, 'real-views')
      cpSync(project, real, { recursive: true })
      rmSync(project, { recursive: true })
      symlinkSync(real, project)
      await startInChild({ views: project })

      const { css } = await pageCss()
      expect(css).toContain(ruleOf(ownName))
    })
  })

  describe('a project folder in a folder that git ignores', () => {
    const ignoredFolder = () => {
      const ignored = mkdtempSync(join(packageRoot, '.e2e-view-packages-'))
      extraFolders.push(ignored)
      cpSync(join(fixture, 'views'), ignored, { recursive: true })
      ownClass(ignored, ownName)
      return ignored
    }

    it('puts the class of the view in the CSS of the page', async () => {
      await startInChild({ views: ignoredFolder() })
      const { css } = await pageCss()
      expect(css).toContain(ruleOf(ownName))
    })

    it('puts no class of a folder in the CSS of the page with no project folder', async () => {
      ignoredFolder()
      await startInChild()
      const { css } = await pageCss()
      expect(css).not.toContain(ruleOf(ownName))
    })
  })

  describe('a class of a saved view and of a new view file', () => {
    it(
      'updates the CSS for a saved class and reloads the page for a new file',
      async () => {
        await startInChild({ views: project })
        await pageCss()
        const socket = await openSocket()

        // The watcher drops a change that follows a change within 50 ms, so each save has its own class.
        let saved = ''
        let current = ownName
        for (let attempt = 1; attempt <= SAVE_ATTEMPTS; attempt += 1) {
          saved = spacing(`0.${String(counter * 10 + attempt + 100)}`)
          writeFileSync(noteTsx(), readFileSync(noteTsx(), 'utf8').replace(current, saved))
          current = saved
          try {
            await socket.waitFor('update message of the CSS', cssUpdated, SAVE_WAIT_MS)
            break
          } catch (error) {
            if (attempt === SAVE_ATTEMPTS) {
              throw error
            }
          }
        }
        expect((await pageCss()).css).toContain(ruleOf(saved))

        socket.messages.length = 0
        writeFileSync(join(project, 'Lamp.view.json'), '{ "kind": "react", "componentType": "ct_lamp" }\n')
        writeFileSync(join(project, 'Lamp.tsx'), `export default () => <p className='${newName}'>Lamp is on</p>\n`)
        await socket.waitFor('full reload', reloaded)
        expect((await pageCss()).css).toContain(ruleOf(newName))
      },
      SAVE_TIMEOUT_MS,
    )

    it('reloads the page and rebuilds the CSS for a new file that is no view file', async () => {
      await startInChild({ views: project })
      await pageCss()
      const socket = await openSocket()

      writeFileSync(join(project, 'helper.ts'), `export const style = '${newName}'\n`)
      await socket.waitFor('full reload', reloaded)
      expect((await pageCss()).css).toContain(ruleOf(newName))

      socket.messages.length = 0
      rmSync(join(project, 'helper.ts'))
      await socket.waitFor('full reload of the removed file', reloaded)
    })
  })

  describe('a view of the product', () => {
    it('gets no map, while a view of the project gets it', async () => {
      const product = join(folder, 'product')
      const productViews = join(folder, 'product-views')
      cpSync(sampleProduct, product, { recursive: true })
      cpSync(sampleViews, productViews, { recursive: true })
      writeFileSync(
        join(productViews, 'ClearColor.tsx'),
        `import { Badge } from '${UI}'\nexport default () => <Badge variant='info'>x</Badge>\n`,
      )
      await start({ views: project, product, productViews })

      await text(`/@fs${join(productViews, 'ClearColor.tsx')}`, 500)
      await toolkitIdOf(`/@fs${join(project, 'Note.tsx')}`)
    })
  })

  describe('the tool calls', () => {
    it(
      'checks the views of the fixture, and writes the view that passes',
      async () => {
        await start({ views: project })
        const calls = parseCalls(readFileSync(join(fixture, 'calls', 'check-note.json'), 'utf8'), 'check-note.json')
        const code = readFileSync(noteTsx(), 'utf8')
        const output: string[] = []
        const exit = await within(
          'calls',
          callThroughClient(
            workbench as Workbench,
            [...calls, { tool: 'writeView', arguments: { target: 'workbench', name: 'Note', code } }],
            (line) => output.push(line),
          ),
          CONNECT_MS + CALL_MS * 3,
        )

        expect(exit).toBe(0)
        expect(output[0]).toContain('wishem: call 1 checkView: ok {"passes":true,"problems":[]')
        expect(output[1]).toContain('wishem: call 2 checkView: ok {"passes":false,')
        expect(output[1]).toContain(`${UI}/src/index.ts`)
        expect(output[1]).toContain('A view imports only')
        expect(output[2]).toContain('wishem: call 3 writeView: ok')
      },
      CALLS_TIMEOUT_MS,
    )
  })
})

describe('the map of the toolkit name for an importer of the package', () => {
  const packages = { [UI]: join(here, '..', '..', 'ui') }
  const entry = join(packageRoot, 'src', 'main.tsx')
  type Resolve = (this: unknown, source: string, importer: string | undefined, options: object) => Promise<unknown>

  /**
   * Calls `resolveId` of the plugin with a context that records each `this.resolve`.
   */
  const resolveFor = async (importer: string) => {
    const seen: { source: string; importer: string | undefined }[] = []
    const context = {
      resolve: (source: string, from: string | undefined) => {
        seen.push({ source, importer: from })
        return Promise.resolve({ id: 'mapped' })
      },
    }
    const plugin = viewPackagesPlugin(packages, packageRoot, undefined)
    const answer = await (plugin.resolveId as unknown as Resolve).call(context, UI, importer, {})
    return { answer, seen }
  }

  it('gives the map to an importer in src/views/ of the package', async () => {
    const { answer, seen } = await resolveFor(join(packageRoot, 'src', 'views', 'AppBar.tsx'))
    expect(answer).toEqual({ id: 'mapped' })
    expect(seen).toEqual([{ source: UI, importer: entry }])
  })

  it('gives no map to an importer in the page source or in a folder of a product', async () => {
    expect((await resolveFor(join(packageRoot, 'src', 'Page.tsx'))).answer).toBeUndefined()
    expect((await resolveFor(join(packageRoot, 'src', 'views-other', 'X.tsx'))).answer).toBeUndefined()
  })
})
