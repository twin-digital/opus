// Spike #2299: the test driver. Usage: node check.mjs <app folder> <client.mjs> <report folder>
// It runs the packed app, and it prints one `RESULT` line for each answer. It stops each process by its PID.
import { execFileSync, spawn } from 'node:child_process'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const [appFolder, clientFile, reportFolder] = process.argv.slice(2).map((item) => resolve(item))
const windows = process.platform === 'win32'
const exe = join(appFolder, windows ? 'Sample Product.exe' : 'sample-product')
const flags = windows ? [] : (process.env.SPIKE_FLAGS ?? '').split(' ').filter(Boolean)
const { connect } = await import(pathToFileURL(clientFile).href)
mkdirSync(reportFolder, { recursive: true })

const result = (name, value) => {
  const line = `RESULT ${name}: ${JSON.stringify(value)}`
  console.log(line)
  appendFileSync(join(reportFolder, 'results.txt'), `${line}\n`)
}

// Each process that runs a file of the app folder.
const appProcesses = () => {
  if (windows) {
    const script = `Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like '${appFolder}\\*' } | ForEach-Object { "$($_.ProcessId)|$($_.CommandLine -replace '\\r?\\n', ' ')" }`
    return execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => ({ pid: Number(line.split('|')[0]), args: line.slice(line.indexOf('|') + 1) }))
  }
  return readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name))
    .flatMap((name) => {
      try {
        if (!readlinkSync(`/proc/${name}/exe`).startsWith(appFolder + sep)) return []
        return [{ pid: Number(name), args: readFileSync(`/proc/${name}/cmdline`, 'utf8').replaceAll('\0', ' ') }]
      } catch {
        return []
      }
    })
}

const kind = (item) =>
  item.args.includes('setInterval') ? 'reaper'
  : item.args.includes('--tasks') ? 'task process'
  : item.args.includes('construct.mjs') ? 'construct'
  : item.args.includes('run.mjs') ? 'run.mjs'
  : (/--type=([a-z-]+)/.exec(item.args)?.[1] ?? 'main')
const kinds = () => appProcesses().map(kind).sort()

const kill = (pid) => {
  try {
    process.kill(pid, 'SIGKILL')
  } catch {
    // The process ended.
  }
}

const until = async (check, ms, what) => {
  const end = Date.now() + ms
  for (;;) {
    const value = await check()
    if (value) return value
    if (Date.now() > end) throw new Error(`no ${what} in ${ms} ms`)
    await sleep(50)
  }
}

let current
const start = async (build, env = {}) => {
  const spikeDir = mkdtempSync(join(tmpdir(), 'spike-run-'))
  const logFile = join(spikeDir, 'log.txt')
  const text = () => (existsSync(logFile) ? readFileSync(logFile, 'utf8') : '')
  const began = Date.now()
  const child = spawn(exe, flags, {
    env: {
      ...process.env,
      SPIKE_DIR: spikeDir,
      SPIKE_BUILD: join(appFolder, 'resources', 'app', 'builds', build),
      ...env,
    },
    stdio: 'ignore',
  })
  const wait = (pattern, ms = 60_000) =>
    until(() => pattern.exec(text()), ms, String(pattern)).catch((error) => {
      throw new Error(`${error.message}\n${text()}`)
    })
  let results = 0
  const command = async (value) => {
    writeFileSync(join(spikeDir, 'cmd.json'), JSON.stringify(value))
    if (value.close) return undefined
    results += 1
    const lines = await until(
      () => {
        const found = text()
          .split('\n')
          .filter((line) => line.startsWith('spike-result '))
        return found.length >= results ? found : undefined
      },
      30_000,
      'spike-result',
    )
    return JSON.parse(lines[results - 1].slice('spike-result '.length))
  }
  current = { child, text, wait, command, began, evaluate: (code) => command({ eval: code }) }
  return current
}

// Closes the window as a user does on Windows, and through the window on Linux.
const close = async (app) => {
  const began = Date.now()
  if (windows) {
    execFileSync('powershell', [
      '-NoProfile',
      '-Command',
      `(Get-Process -Id ${app.child.pid}).CloseMainWindow() | Out-Null`,
    ])
  } else {
    await app.command({ close: true })
  }
  await until(() => appProcesses().length === 0, 30_000, 'end of each process').catch((error) => {
    result(
      'processes left after close',
      appProcesses().map((item) => [item.pid, kind(item)]),
    )
    throw error
  })
  return Date.now() - began
}

const cleanup = async () => {
  for (const item of appProcesses()) kill(item.pid)
  await until(() => appProcesses().length === 0, 15_000, 'end after kill')
}

const scenario = async (name, body) => {
  try {
    await body()
  } catch (error) {
    result(`${name} FAILED`, error.message.slice(0, 3000))
    process.exitCode = 1
  } finally {
    await cleanup()
  }
}

const linkUrl = async (app) => (await app.wait(/wishem: link at (ws:\S+)/))[1]
const pageText = 'document.body.innerText'

await scenario('sample', async () => {
  const times = []
  for (let round = 0; round < 5; round += 1) {
    const app = await start('sample')
    const ready = Number((await app.wait(/spike: main ready at (\d+)/))[1])
    await app.wait(/wishem: link at/)
    const linked = Date.now()
    const loaded = Number((await app.wait(/spike: page loaded at (\d+)/))[1])
    await until(
      async () => (await app.evaluate(`document.querySelector('button')?.textContent ?? ''`)) === 'Start',
      30_000,
      'Start',
    )
    times.push({
      main: ready - app.began,
      link: linked - app.began,
      page: loaded - app.began,
      start_button: Date.now() - app.began,
    })
    if (round < 4) {
      await close(app)
      continue
    }
    result('start times ms (5 starts, the first is cold)', times)
    result('versions', /spike: main ready.*?(node \S+ electron \S+)/.exec(app.text())[1])
    result('processes while the game runs', kinds())
    const before = await app.evaluate(pageText)
    await app.evaluate(`document.querySelector('button').click()`)
    await sleep(3000)
    result('page before and after Start', [before, await app.evaluate(pageText)])
    await app.command({ shot: join(reportFolder, 'page.png') })
    result(
      'audio',
      await app.evaluate(`(async () => {
        const audio = new AudioContext()
        const tone = audio.createOscillator()
        tone.connect(audio.destination)
        tone.start()
        await new Promise((done) => setTimeout(done, 1000))
        tone.stop()
        return { state: audio.state, seconds: audio.currentTime }
      })()`),
    )
    const ms = await close(app)
    result('close window: ms until no process', ms)
    result(
      'log at close',
      app
        .text()
        .split('\n')
        .filter((line) => /^(spike:|wishem:)/.test(line))
        .slice(-6),
    )
  }
})

await scenario('probe', async () => {
  const app = await start('probe')
  const link = await connect(await linkUrl(app))
  let store
  link.ports.viewer.subscribe(() => undefined)
  const submit = (input) => link.ports.input.submit(input)
  const component = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
  await submit({ type: 'update/send', payload: { component, name: 'peek' } })
  await until(
    () => {
      store = link.ports.viewer.read().store
      return store.entities[0].components[0].fields['fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'] === 100000
    },
    20_000,
    'task result',
  )
  result('task of the probe build', 'the result is in the store')
  const probes = () =>
    app
      .text()
      .split('\n')
      .filter((line) => line.startsWith('spike-probe '))
      .map((line) => JSON.parse(line.slice(12)))
  for (const probe of probes()) result(probe.tasks ? 'task process probe' : 'construct probe', probe)
  result('processes with a task process', kinds())
  const construct = probes().find((probe) => !probe.tasks && !probe.check)
  void submit({ type: 'update/send', payload: { component, name: 'block' } }).catch(() => undefined)
  await sleep(1000)
  const began = Date.now()
  kill(construct.ppid)
  await until(
    () => !appProcesses().some((item) => ['construct', 'task process', 'reaper'].includes(kind(item))),
    20_000,
    'end of the children',
  )
  result('hard kill of run.mjs with a blocked construct: ms until no child and no reaper', Date.now() - began)
})

for (const [how, env] of [
  ['with no launcher', { SPIKE_DIRECT: '1' }],
  ['with the launcher', {}],
]) {
  await scenario(`kill of the main process ${how}`, async () => {
    const app = await start('sample', env)
    await app.wait(/spike: page loaded/)
    kill(app.child.pid)
    await sleep(5000)
    result(`processes 5 s after a hard kill of only the Electron main process, ${how}`, kinds())
  })
}

await scenario('tasks and secrets', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'spike-secret-'))
  const secrets = join(folder, 'secrets.json')
  // A dummy value.
  writeFileSync(secrets, JSON.stringify({ version: 1, secrets: { 'fake-image': 'dummy-key-0000' } }))
  const app = await start('tasks', { WISHEM_SECRETS_FILE: secrets })
  const link = await connect(await linkUrl(app))
  link.ports.viewer.subscribe(() => undefined)
  const component = 'c_8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e'
  const note = () =>
    link.ports.viewer.read().store.entities[0].components[0].fields['fld_4e5f6071-8293-4a4b-85c6-d7e8f9a0b1c2']
  await link.ports.input.submit({ type: 'update/send', payload: { component, name: 'shout' } })
  await until(() => note() === 'DUMMY-KEY-0000', 20_000, 'result of shout')
  result('secret task', 'the task got the secret of the store')
  await link.ports.input.submit({ type: 'update/send', payload: { component, name: 'leak' } })
  result('secret guard', (await app.wait(/wishem: the task leak of \S+ failed: .*/))[0].replace(/c_[0-9a-f-]+/, '<id>'))
})

await scenario('utilityProcess', async () => {
  const app = await start('sample', { SPIKE_UTILITY: '1' })
  await app.wait(/spike-utility exit/)
  result(
    'utilityProcess',
    app
      .text()
      .split('\n')
      .filter((line) => line.startsWith('spike-utility')),
  )
})

process.exit(process.exitCode ?? 0)
