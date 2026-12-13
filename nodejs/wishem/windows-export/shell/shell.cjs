// The logic of the game window.
const path = require('node:path')
const readline = require('node:readline')

const PAGE_LINE = /^wishem: page at (http:\/\/127\.0\.0\.1:\d+\/)/
const KEPT_LINES = 20

/**
 * Starts `run.mjs` of the build and shows its page in one window.
 *
 * @param {object} deps
 * @param {any} deps.electron `app`, `BrowserWindow`, `Menu`, and `dialog` of Electron
 * @param {typeof import('node:child_process').spawn} deps.spawn
 * @param {Pick<typeof import('node:fs'), 'createWriteStream' | 'mkdirSync'>} deps.fs
 * @param {string} deps.appFolder the folder `resources/app`
 * @param {string} deps.name `productName` of `package.json`
 * @param {number} [deps.startLimitMs]
 * @param {number} [deps.stopLimitMs]
 */
const startShell = ({ electron, spawn, fs, appFolder, name, startLimitMs = 40_000, stopLimitMs = 7_000 }) => {
  const { app, BrowserWindow, Menu, dialog } = electron
  if (!app.requestSingleInstanceLock()) {
    app.quit()
    return
  }

  /** @type {string[]} */
  const lines = []
  /** @type {any} */
  let window
  /** @type {import('node:child_process').ChildProcess} */
  let run
  /** @type {import('node:fs').WriteStream} */
  let log
  /** @type {NodeJS.Timeout | undefined} */
  let startTimer
  let stopAsked = false

  const record = (/** @type {string} */ line) => {
    log.write(`${line}\n`)
    lines.push(line)
    if (lines.length > KEPT_LINES) {
      lines.shift()
    }
  }

  // Resolves when each earlier line is in the file.
  const flushLog = () =>
    new Promise((resolve) => {
      log.write('', () => {
        resolve(undefined)
      })
    })

  const stopRun = () =>
    /** @type {Promise<void>} */ (
      new Promise((resolve) => {
        stopAsked = true
        if (run.exitCode !== null || run.signalCode !== null) {
          resolve()
          return
        }
        const timer = setTimeout(() => run.kill('SIGKILL'), stopLimitMs)
        run.once('exit', () => {
          clearTimeout(timer)
          resolve()
        })
        // On Windows a kill runs no handler, so run.mjs gets a message.
        if (run.connected) {
          run.send({ type: 'stop' })
        } else {
          run.kill('SIGTERM')
        }
      })
    )

  const quit = async () => {
    await flushLog()
    app.quit()
  }

  const fail = async (/** @type {string} */ text) => {
    clearTimeout(startTimer)
    await stopRun()
    await flushLog()
    dialog.showErrorBox(name, `${text}\n\n${lines.join('\n')}`)
    app.quit()
  }

  const openWindow = (/** @type {string} */ url, /** @type {string} */ logFile) => {
    clearTimeout(startTimer)
    window = new BrowserWindow({
      title: name,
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
    window.on('page-title-updated', (/** @type {Event} */ event) => event.preventDefault())
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', (/** @type {Event & { url: string }} */ event) => {
      if (new URL(event.url).origin !== new URL(url).origin) {
        event.preventDefault()
      }
    })
    window.once('ready-to-show', () => window.show())
    window.loadURL(`${url}?log=${encodeURIComponent(logFile)}`)
  }

  const startRun = () => {
    const logs = app.getPath('logs')
    fs.mkdirSync(logs, { recursive: true })
    const logFile = path.join(logs, 'game.log')
    log = fs.createWriteStream(logFile)
    // Not a utility process of Electron: it drops the permission flags.
    run = spawn(
      process.execPath,
      [path.join(appFolder, 'launch.mjs'), path.join(appFolder, 'build', 'run.mjs'), '--port', '0'],
      {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
        windowsHide: true,
      },
    )
    for (const output of /** @type {NodeJS.ReadableStream[]} */ ([run.stdout, run.stderr])) {
      readline.createInterface({ input: output, crlfDelay: Infinity }).on('line', (line) => {
        record(line)
        const url = PAGE_LINE.exec(line)?.[1]
        if (url !== undefined && window === undefined && !stopAsked) {
          openWindow(url, logFile)
        }
      })
    }
    run.on('error', (error) => record(`wishem: ${error.message}`))
    // `close` comes after the last line of the outputs.
    run.on('close', () => {
      if (!stopAsked) {
        void fail(window === undefined ? 'The game did not start.' : 'The game stopped.')
      }
    })
    startTimer = setTimeout(() => void fail('The game did not start.'), startLimitMs)
  }

  app.on('second-instance', () => {
    if (window === undefined || window.isDestroyed()) {
      return
    }
    if (window.isMinimized()) {
      window.restore()
    }
    window.focus()
  })
  app.on('window-all-closed', () => void stopRun().then(quit))
  Menu.setApplicationMenu(null)
  void app.whenReady().then(startRun)
}

module.exports = { startShell }
