// Spike #2299: the Electron main process. It runs an unmodified product build and shows its page.
const { app, BrowserWindow, utilityProcess } = require('electron')
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const build = process.env.SPIKE_BUILD ?? path.join(__dirname, 'builds', 'sample')
const spikeDir = process.env.SPIKE_DIR

// The test driver reads this log. It does no harm with no SPIKE_DIR.
const log = (line) => {
  console.log(line)
  if (spikeDir) fs.appendFileSync(path.join(spikeDir, 'log.txt'), `${line}\n`)
}

let run
let win
let buffer = ''

const onOutput = (data) => {
  buffer += data
  const lines = buffer.split(/\r?\n/)
  buffer = lines.pop()
  for (const line of lines) {
    log(line)
    const url = /^wishem: page at (http:\/\/127\.0\.0\.1:\d+\/)/.exec(line)?.[1]
    if (url) show(url)
  }
}

const show = async (url) => {
  win = new BrowserWindow({ width: 900, height: 700, webPreferences: { backgroundThrottling: false } })
  win.on('closed', () => log('spike: window closed'))
  await win.loadURL(url)
  log(`spike: page loaded at ${Date.now()}`)
}

const stopRun = () =>
  new Promise((done) => {
    if (!run || run.exitCode !== null || run.signalCode !== null) return done()
    const timer = setTimeout(() => run.kill('SIGKILL'), 7000)
    run.once('exit', () => {
      clearTimeout(timer)
      done()
    })
    // On Windows, a kill ends a process with no handler, so the launcher takes a message.
    if (run.connected) run.send('stop')
    else run.kill('SIGTERM')
  })

const utilityProbe = () =>
  new Promise((done) => {
    const child = path.join(__dirname, 'utility-child.cjs')
    const proc = utilityProcess.fork(child, [], {
      execArgv: ['--permission', `--allow-fs-read=${__dirname}`],
      stdio: 'pipe',
      env: {},
    })
    proc.stdout.on('data', (data) => log(String(data).trim()))
    proc.stderr.on('data', (data) => log(`spike-utility stderr: ${String(data).trim()}`))
    const timer = setTimeout(() => proc.kill(), 8000)
    proc.on('exit', (code) => {
      clearTimeout(timer)
      log(`spike-utility exit ${code}`)
      done()
    })
  })

// The command file of the test driver.
const commands = () => {
  if (!spikeDir) return
  const file = path.join(spikeDir, 'cmd.json')
  setInterval(async () => {
    let command
    try {
      command = JSON.parse(fs.readFileSync(file, 'utf8'))
      fs.unlinkSync(file)
    } catch {
      return
    }
    try {
      if (command.close) return win.close()
      if (command.shot) {
        fs.writeFileSync(command.shot, (await win.webContents.capturePage()).toPNG())
        return log('spike-result "shot"')
      }
      const result = await win.webContents.executeJavaScript(command.eval, true)
      log(`spike-result ${JSON.stringify(result ?? null)}`)
    } catch (error) {
      log(`spike-result ${JSON.stringify(`error: ${error.message}`)}`)
    }
  }, 100)
}

app.on('window-all-closed', async () => {
  await stopRun()
  log('spike: quit')
  app.quit()
})

app.whenReady().then(async () => {
  log(
    `spike: main ready at ${Date.now()} pid ${process.pid} node ${process.versions.node} electron ${process.versions.electron}`,
  )
  if (process.env.SPIKE_UTILITY === '1') {
    await utilityProbe()
    return app.quit()
  }
  commands()
  // Electron adds ELECTRON_RUN_AS_NODE to the forks of run.mjs, so the build needs no change.
  // SPIKE_DIRECT starts run.mjs with no launcher and no IPC channel.
  const direct = process.env.SPIKE_DIRECT === '1'
  const entry = direct ? [] : [path.join(__dirname, 'launch.mjs')]
  run = spawn(process.execPath, [...entry, path.join(build, 'run.mjs'), '--port', '0'], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'pipe', 'pipe', ...(direct ? [] : ['ipc'])],
    windowsHide: true,
  })
  log(`spike: run.mjs pid ${run.pid}`)
  run.stdout.on('data', onOutput)
  run.stderr.on('data', onOutput)
  run.on('exit', (code, signal) => {
    log(`spike: run.mjs ended ${code} ${signal}`)
    if (!win) app.quit()
  })
})
