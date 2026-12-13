// The logic of the game window with a fake `electron`, a fake `spawn`, and a fake `fs`. No Electron starts.
import { EventEmitter } from 'node:events'
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'

const SHELL = join(import.meta.dirname, '..', 'shell')
const LIMIT_MS = 30
const WAIT = { timeout: 3_000, interval: 5 }

const APP = '/game/resources/app'
const LOGS = '/home/ana/My Games/logs'
const LOG = `${LOGS}/game.log`
const PAGE = 'http://127.0.0.1:52811/'

interface Deps {
  electron: unknown
  spawn: unknown
  fs: unknown
  appFolder: string
  name: string
  startLimitMs?: number
  stopLimitMs?: number
}

const { startShell } = createRequire(import.meta.url)('../shell/shell.cjs') as { startShell: (deps: Deps) => void }

class FakeApp extends EventEmitter {
  lock = true
  quit = vi.fn()
  requestSingleInstanceLock = () => this.lock
  whenReady = () => Promise.resolve()
  getPath = (name: string) => (name === 'logs' ? LOGS : `/no/${name}`)
}

class FakeWindow extends EventEmitter {
  readonly webContents = Object.assign(new EventEmitter(), { setWindowOpenHandler: vi.fn() })
  minimized = false
  destroyed = false
  loadURL = vi.fn(() => Promise.resolve())
  show = vi.fn()
  focus = vi.fn()
  restore = vi.fn()
  isMinimized = () => this.live().minimized
  isDestroyed = () => this.destroyed

  constructor(readonly options: Record<string, unknown>) {
    super()
  }

  // as Electron: a method of a destroyed window throws
  private live() {
    if (this.destroyed) {
      throw new Error('Object has been destroyed')
    }
    return this
  }
}

class FakeChild extends EventEmitter {
  readonly stdout = new PassThrough()
  readonly stderr = new PassThrough()
  connected = true
  exitCode: number | null = null
  signalCode: string | null = null
  send = vi.fn()
  kill = vi.fn()

  // the reader has the data when the call resolves
  async write(text: string, stream: 'stdout' | 'stderr' = 'stdout') {
    this[stream].write(text)
    await tick()
  }

  // as a child process: the two outputs end, then `exit` and `close` come
  async end(code = 0) {
    this.stdout.end()
    this.stderr.end()
    await tick()
    this.exitCode = code
    this.emit('exit', code, null)
    this.emit('close', code, null)
    await tick()
  }
}

const tick = () => new Promise((resolve) => setImmediate(resolve))

const start = async (options: { lock?: boolean; startLimitMs?: number; stopLimitMs?: number } = {}) => {
  const app = new FakeApp()
  app.lock = options.lock ?? true
  const windows: FakeWindow[] = []
  const BrowserWindow = function (settings: Record<string, unknown>) {
    const window = new FakeWindow(settings)
    windows.push(window)
    return window
  }
  const events: string[] = []
  const Menu = { setApplicationMenu: vi.fn() }
  const dialog = {
    showErrorBox: vi.fn(() => {
      events.push('box')
    }),
  }
  app.quit.mockImplementation(() => {
    events.push('quit')
  })
  const log = { text: '' }
  const stream = {
    // as a file stream: a chunk reaches the file later, and then its callback runs
    write: (chunk: string, callback?: () => void) => {
      setImmediate(() => {
        log.text += chunk
        if (chunk === '') {
          events.push('flushed')
        }
        callback?.()
      })
      return true
    },
    on: () => stream,
  }
  const fs = { mkdirSync: vi.fn(), createWriteStream: vi.fn(() => stream) }
  const child = new FakeChild()
  const spawn = vi.fn(() => child)
  startShell({
    electron: { app, BrowserWindow, Menu, dialog },
    spawn,
    fs,
    appFolder: APP,
    name: 'my-game',
    startLimitMs: options.startLimitMs,
    stopLimitMs: options.stopLimitMs,
  })
  await tick()

  const window = () => {
    const only = windows.at(0)
    if (windows.length !== 1 || only === undefined) {
      throw new Error(`${String(windows.length)} windows`)
    }
    return only
  }
  // the page line opens the window
  const open = async () => {
    await child.write(`wishem: page at ${PAGE}\n`)
    return window()
  }
  return { app, windows, window, open, child, spawn, fs, Menu, dialog, log, events }
}

const numbered = (count: number) => Array.from({ length: count }, (_, index) => `line ${String(index + 1)}`)

describe('startShell', () => {
  it('quits and starts nothing when a game window of the game runs', async () => {
    const { app, spawn, fs } = await start({ lock: false })

    expect(app.quit).toHaveBeenCalledOnce()
    expect(spawn).not.toHaveBeenCalled()
    expect(fs.createWriteStream).not.toHaveBeenCalled()
  })

  it('brings the window to the front on a second start', async () => {
    const { app, open, spawn } = await start()
    const window = await open()

    app.emit('second-instance')

    expect(window.focus).toHaveBeenCalledOnce()
    expect(window.restore).not.toHaveBeenCalled()
    expect(spawn).toHaveBeenCalledOnce()
  })

  it('restores a minimized window on a second start', async () => {
    const { app, open } = await start()
    const window = await open()
    window.minimized = true

    app.emit('second-instance')

    expect(window.restore).toHaveBeenCalledOnce()
    expect(window.focus).toHaveBeenCalledOnce()
  })

  it('takes a second start before the window and after its close', async () => {
    const { app, open } = await start()
    app.emit('second-instance')
    const window = await open()
    window.destroyed = true

    app.emit('second-instance')

    expect(window.focus).not.toHaveBeenCalled()
  })

  it('removes the menu', async () => {
    const { Menu } = await start()

    expect(Menu.setApplicationMenu).toHaveBeenCalledExactlyOnceWith(null)
  })

  it('starts run.mjs with the Node.js of Electron, an IPC channel, and no console', async () => {
    const { spawn } = await start()

    expect(spawn).toHaveBeenCalledExactlyOnceWith(
      process.execPath,
      [join(APP, 'launch.mjs'), join(APP, 'build', 'run.mjs'), '--port', '0'],
      {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
        windowsHide: true,
      },
    )
  })

  it('replaces game.log in the logs folder', async () => {
    const { fs } = await start()

    expect(fs.mkdirSync).toHaveBeenCalledExactlyOnceWith(LOGS, { recursive: true })
    // no flags: the stream truncates the file
    expect(fs.createWriteStream).toHaveBeenCalledExactlyOnceWith(LOG)
  })

  it('writes each line of the two outputs to the log', async () => {
    const { child, log } = await start()

    await child.write('one\r\ntw')
    await child.write('a fault\n', 'stderr')
    await child.write('o\n')

    await vi.waitFor(() => {
      expect(log.text).toBe('one\na fault\ntwo\n')
    }, WAIT)
  })

  it('writes an error of the child process to the log and goes on', async () => {
    const { child, log, dialog } = await start()

    child.emit('error', new Error('channel closed'))

    await vi.waitFor(() => {
      expect(log.text).toBe('wishem: channel closed\n')
    }, WAIT)
    expect(dialog.showErrorBox).not.toHaveBeenCalled()
  })

  it('opens no window before the page line', async () => {
    const { child, windows } = await start()

    await child.write('wishem: link at ws://127.0.0.1:52811/link\n')

    expect(windows).toEqual([])
  })

  it('opens one window of the game at the page, with the path of the log', async () => {
    const { child, open } = await start()

    const window = await open()
    await child.write(`wishem: page at ${PAGE}\n`)

    expect(window.options).toEqual({
      title: 'my-game',
      width: 1280,
      height: 800,
      show: false,
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        backgroundThrottling: false,
      },
    })
    expect(window.loadURL).toHaveBeenCalledExactlyOnceWith(`${PAGE}?log=%2Fhome%2Fana%2FMy%20Games%2Flogs%2Fgame.log`)
    expect(window.show).not.toHaveBeenCalled()
    window.emit('ready-to-show')
    expect(window.show).toHaveBeenCalledOnce()
  })

  it('keeps the title of the window', async () => {
    const window = await (await start()).open()
    const event = { preventDefault: vi.fn() }

    window.emit('page-title-updated', event)

    expect(event.preventDefault).toHaveBeenCalledOnce()
  })

  it('opens no second window from the page', async () => {
    const window = await (await start()).open()

    const [handler] = window.webContents.setWindowOpenHandler.mock.calls[0] as [(details: unknown) => unknown]

    expect(handler({ url: 'https://example.com/' })).toEqual({ action: 'deny' })
  })

  it.each([
    ['https://example.com/', 1],
    ['http://127.0.0.1:9/', 1],
    [`${PAGE}other`, 0],
  ])('decides a navigation to %s', async (url, prevented) => {
    const window = await (await start()).open()
    const event = { url, preventDefault: vi.fn() }

    window.webContents.emit('will-navigate', event, url)

    expect(event.preventDefault).toHaveBeenCalledTimes(prevented)
  })

  it('asks run.mjs to stop when the window closes, and quits after its exit', async () => {
    const { app, child, open, dialog } = await start()
    await open()

    app.emit('window-all-closed')
    await tick()

    expect(child.send).toHaveBeenCalledExactlyOnceWith({ type: 'stop' })
    expect(app.quit).not.toHaveBeenCalled()

    await child.end()
    await vi.waitFor(() => {
      expect(app.quit).toHaveBeenCalledOnce()
    }, WAIT)
    expect(child.kill).not.toHaveBeenCalled()
    expect(dialog.showErrorBox).not.toHaveBeenCalled()
  })

  it('sends SIGTERM when the channel is closed', async () => {
    const { app, child, open } = await start()
    await open()
    child.connected = false

    app.emit('window-all-closed')

    expect(child.kill).toHaveBeenCalledExactlyOnceWith('SIGTERM')
    expect(child.send).not.toHaveBeenCalled()
  })

  it('kills run.mjs when it does not end in the stop limit', async () => {
    const { app, child, open } = await start({ stopLimitMs: LIMIT_MS })
    await open()

    app.emit('window-all-closed')

    await vi.waitFor(() => {
      expect(child.kill).toHaveBeenCalledExactlyOnceWith('SIGKILL')
    }, WAIT)
    expect(app.quit).not.toHaveBeenCalled()
    await child.end()
    await vi.waitFor(() => {
      expect(app.quit).toHaveBeenCalledOnce()
    }, WAIT)
  })

  it('shows the last 20 lines when run.mjs ends before the page line', async () => {
    const { child, windows, dialog, events } = await start()

    await child.write(`${numbered(25).join('\n')}\n`)
    await child.write('wishem: the construct process did not start in 20 seconds\n', 'stderr')
    await child.end(1)

    await vi.waitFor(() => {
      expect(events).toEqual(['flushed', 'box', 'quit'])
    }, WAIT)
    const lines = [...numbered(25).slice(6), 'wishem: the construct process did not start in 20 seconds']
    expect(dialog.showErrorBox).toHaveBeenCalledExactlyOnceWith(
      'my-game',
      `The game did not start.\n\n${lines.join('\n')}`,
    )
    expect(windows).toEqual([])
  })

  it('stops run.mjs and shows the lines when the page line does not come in the start limit', async () => {
    const { child, windows, dialog, events } = await start({ startLimitMs: LIMIT_MS })
    await child.write('wishem: still loading\n')

    await vi.waitFor(() => {
      expect(child.send).toHaveBeenCalledExactlyOnceWith({ type: 'stop' })
    }, WAIT)
    // a page line during the stop opens no window
    await child.write(`wishem: page at ${PAGE}\n`)
    expect(dialog.showErrorBox).not.toHaveBeenCalled()
    await child.end()

    await vi.waitFor(() => {
      expect(events).toEqual(['flushed', 'box', 'quit'])
    }, WAIT)
    expect(dialog.showErrorBox).toHaveBeenCalledExactlyOnceWith(
      'my-game',
      `The game did not start.\n\nwishem: still loading\nwishem: page at ${PAGE}`,
    )
    expect(windows).toEqual([])
  })

  it('has no start limit after the page line', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const { child, open, dialog } = await start({ startLimitMs: LIMIT_MS })
      await open()

      await vi.advanceTimersByTimeAsync(LIMIT_MS * 3)

      expect(child.send).not.toHaveBeenCalled()
      expect(dialog.showErrorBox).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows the lines when run.mjs ends while the window shows', async () => {
    const { child, open, dialog, events } = await start()
    await open()

    await child.write('wishem: the construct process ended\n', 'stderr')
    await child.end(1)

    await vi.waitFor(() => {
      expect(events).toEqual(['flushed', 'box', 'quit'])
    }, WAIT)
    expect(dialog.showErrorBox).toHaveBeenCalledExactlyOnceWith(
      'my-game',
      `The game stopped.\n\nwishem: page at ${PAGE}\nwishem: the construct process ended`,
    )
  })
})

describe('main.cjs', () => {
  it('starts the shell with the modules of Electron and the productName of package.json', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'wishem-main-test-'))
    try {
      await cp(join(SHELL, 'main.cjs'), join(folder, 'main.cjs'))
      await writeFile(join(folder, 'package.json'), JSON.stringify({ productName: 'my-game' }))
      await writeFile(join(folder, 'shell.cjs'), 'exports.startShell = (deps) => { exports.deps = deps }\n')
      await mkdir(join(folder, 'node_modules', 'electron'), { recursive: true })
      await writeFile(join(folder, 'node_modules', 'electron', 'index.js'), 'exports.fake = true\n')
      const load = createRequire(join(folder, 'main.cjs'))

      load('./main.cjs')

      const { deps } = load('./shell.cjs') as { deps: Record<string, unknown> }
      expect(deps.electron).toEqual({ fake: true })
      expect(deps.appFolder).toBe(folder)
      expect(deps.name).toBe('my-game')
      expect(deps.spawn).toBe((load('node:child_process') as { spawn: unknown }).spawn)
      expect(deps.fs).toBe(load('node:fs'))
      expect(Object.keys(deps).sort()).toEqual(['appFolder', 'electron', 'fs', 'name', 'spawn'])
    } finally {
      await rm(folder, { recursive: true, force: true })
    }
  })
})
