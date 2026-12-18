// The steps of the test guide of the change 969-package-inputs, with `bin/wishem.js` of the checkout and a local registry.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { createCodeChecker } from '@thrashplay/wishem-agent'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import { packagesInputs, storeInputs } from '@thrashplay/wishem-core'
import type { InstallState, PackagesPart } from '@thrashplay/wishem-core'
import { hubInputs, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import { packageImports } from '@thrashplay/wishem-scripts'
import { INSTALL_ARGS } from '../src/launcher/pnpm.ts'
import { startRegistry } from './local-registry.ts'
import type { Registry } from './local-registry.ts'
import {
  cleanup,
  holdPoint,
  launcherEnv,
  PACKAGE,
  REPO,
  run,
  start,
  tempFolder,
  waitFor,
  waitForAsync,
  within,
} from './support.ts'
import type { Proc } from './support.ts'

// The expected time is in brackets. Each limit is at least 3 times its expected time.
const NEW_MS = 15_000 // 2 s
const START_MS = 30_000 // 5 s
const INSTALL_MS = 30_000 // 2 s
const TICK_MS = 10_000 // 1 s
const CHECK_MS = 30_000 // 5 s
const STOP_MS = 15_000 // 3 s
const COMMAND_MS = 5_000 // 0.1 s

/**
 * The `timeout` of a step: the sum of its waits plus 20 %.
 */
const budget = (...waits: number[]) => Math.ceil(waits.reduce((sum, wait) => sum + wait, 0) * 1.2)

const SAMPLE = join(REPO, 'nodejs', 'wishem', 'sample-product')
const FIXTURES = join(PACKAGE, 'tests', 'fixtures', 'packages')
const WISHEM = join(PACKAGE, 'bin', 'wishem.js')
const RECORD_PNPM = join(PACKAGE, 'tests', 'fixtures', 'record-pnpm.mjs')
const HOLD_FORCE_PNPM = join(PACKAGE, 'tests', 'fixtures', 'hold-force-pnpm.mjs')
const APP_BAR_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'
const TITLE_FIELD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const RENAMES_FIELD = 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45'
const COUNT = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const PNPM_LINE = 'wishem: install the packages with pnpm 11.25.0'
const INSTALLED_LINE = 'wishem: the packages are installed'
const SCRIPTS_LINE = 'wishem: workbench scripts run in the process '
const RESTARTED_LINE = 'wishem: the workbench scripts started again in the process '
const PAGE_LINE = 'wishem: workbench at '
const NOT_LOADED_LINE = 'wishem: the scripts cannot be loaded again: '
const LOADED_LINE = 'wishem: the scripts are loaded again '
const PLAY_PROCESS = 'product-construct-process.js'
const PLAY_LINK_LINE = 'wishem: construct play runs, link at '
const PLAY_RESTARTED_LINE = 'wishem: construct play started again in the process '
const PLAY_NOT_LOADED_LINE = 'wishem: construct play: the scripts cannot be loaded again: '
const PLAY_LOADED_LINE = 'wishem: construct play: the scripts are loaded again '

interface Port {
  read(): Record<string, unknown>
  submit(input: unknown): Promise<{ ok: boolean; seq?: number; reason?: string }>
  subscribe(listener: () => void): () => void
}
interface Link {
  ports: Record<string, Port>
  close(): void
}

interface Problem {
  message?: string
  line?: number
}

const sockets: WebSocket[] = []

const lineWith = (proc: Proc, prefix: string) => () => proc.lines.find((line) => line.startsWith(prefix))

const groupGone = (pid: number) => () => {
  try {
    process.kill(-pid, 0)
    return undefined
  } catch {
    return true
  }
}

const processGone = (pid: number) => () => {
  try {
    process.kill(pid, 0)
    return undefined
  } catch {
    return true
  }
}

/**
 * Waits for a line and gives the output until then when the wait fails.
 */
const waitForLine = async (proc: Proc, prefix: string, ms: number) =>
  waitFor(`the line ${prefix}`, lineWith(proc, prefix), ms).catch((error: unknown) => {
    throw new Error(`${String(error)}\n${proc.lines.join('\n')}`, { cause: error })
  })

const occurrences = (proc: Proc, line: string) => proc.lines.filter((entry) => entry === line).length

const stop = async (proc: Proc, signal: NodeJS.Signals = 'SIGTERM') => {
  const pid = proc.child.pid
  assert.ok(pid !== undefined)
  proc.kill(signal)
  assert.equal(await within('the stop', proc.exit, STOP_MS), 0, proc.lines.join('\n'))
  await waitFor('no process left', groupGone(pid), STOP_MS)
}

/**
 * Resolves when `check` is true now, or after an event of the port. Fails after `ms`.
 */
const until = async (reader: Port, check: () => boolean, what: string, ms: number): Promise<void> =>
  new Promise<void>((resolve, reject) => {
    if (check()) {
      resolve()
      return
    }
    const timer = setTimeout(() => {
      off()
      reject(new Error(`Timeout while waiting for: ${what}`))
    }, ms)
    const off = reader.subscribe(() => {
      if (check()) {
        clearTimeout(timer)
        off()
        resolve()
      }
    })
  })

const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>

const numberOf = (reader: Port, field: string) =>
  Number(new RegExp(`"${field}":\\s*(\\d+)`).exec(JSON.stringify(reader.read().store))?.[1])

await test('the package inputs of a project, with bin/wishem.js and a local registry', async (t) => {
  const work = await tempFolder()
  const project = join(work, 'my-game')
  const product = join(project, 'product')
  const workbenchFolder = join(project, 'workbench')
  const workspaceFile = join(project, 'pnpm-workspace.yaml')
  const productPackage = join(product, 'package.json')
  const ran = join(work, 'ran.txt')
  const env = launcherEnv()
  let registry: Registry
  let workbench: Proc
  let bar: Port
  let play: Port
  let address = ''
  let playPid = 0
  let step1: Record<string, string | undefined> = {}
  let before: { seq: number } = { seq: 0 }

  t.after(async () => {
    for (const socket of sockets.splice(0)) {
      socket.close()
    }
    try {
      await registry.close()
    } finally {
      await cleanup()
    }
  })

  const part = () => bar.read().packages as PackagesPart
  const status = () => part().install.status

  const startWorkbench = (extra?: Record<string, string>) =>
    start(
      process.execPath,
      [WISHEM, 'workbench', '--port', '0', '--hub-port', '0'],
      project,
      { ...env, pnpm_config_registry: registry.url, ...extra },
      false,
    )

  const startedAddress = async (proc: Proc) => {
    const line = await waitForLine(proc, PAGE_LINE, START_MS)
    return line.slice(PAGE_LINE.length)
  }

  const connect = async (url: string): Promise<Port> => {
    const socket = new WebSocket(url)
    sockets.push(socket)
    const channel = await webSocketChannel(socket)
    const link = (await within(
      'the link',
      openLink(channel, [{ id: 'guide', kind: 'input' }]),
      START_MS,
    )) as unknown as Link
    return link.ports.guide
  }

  /**
   * The process IDs of the children of the workbench that run the product scripts (`play`), sorted.
   *
   * A restart forks a candidate process before it freezes the earlier one. A candidate that cannot load, or that gives way, ends soon. So a check waits for the expected list.
   */
  const playProcesses = async (): Promise<number[]> => {
    const ps = await run('the process list', 'ps', ['-eo', 'pid=,ppid=,args='], COMMAND_MS)
    const pids: number[] = []
    for (const line of ps.lines) {
      const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line)
      if (match !== null && Number(match[2]) === workbench.child.pid && match[3].includes(PLAY_PROCESS)) {
        pids.push(Number(match[1]))
      }
    }
    return pids.sort((a, b) => a - b)
  }

  const finished = () => status() === 'installed' || status() === 'failed'

  /**
   * Sends an input that starts an install, and waits for `running` and then the end. With `refuse`, it waits for `failed` with no `running`.
   */
  const install = async (send: () => Promise<{ ok: boolean }>, refuse = false) => {
    const seen: InstallState['status'][] = []
    const off = bar.subscribe(() => {
      if (seen[seen.length - 1] !== status()) {
        seen.push(status())
      }
    })
    try {
      const sent = await send()
      assert.equal(sent.ok, true, JSON.stringify(sent))
      await until(
        bar,
        () => (refuse ? seen.includes('failed') : seen.includes('running') && finished()),
        `an install, states: ${seen.join(', ')}`,
        INSTALL_MS,
      )
    } finally {
      off()
    }
    return seen
  }

  const add = (name: string, range: string, side: 'workbench' | 'product') =>
    install(() => bar.submit(packagesInputs.add({ name, range, side })))

  const remove = (name: string, side: 'workbench' | 'product') =>
    install(() => bar.submit(packagesInputs.remove({ name, side })))

  const pressInstall = () => install(() => bar.submit(packagesInputs.install()))

  const failedMessage = () => {
    const state = part().install
    if (state.status !== 'failed') {
      throw new Error(`The install state is ${JSON.stringify(state)}`)
    }
    return state
  }

  /**
   * A change of the file that the storage sees as a hand edit: waits for the status `needed`.
   */
  const handEdit = async (file: string, text: string) => {
    await writeFile(file, text)
    await until(bar, () => status() === 'needed', 'the status needed', TICK_MS)
  }

  const mark = async (): Promise<number> => {
    const store = bar.read().store as { entities: { components: { fields: Record<string, string> }[] }[] }
    const title = store.entities[0].components[0].fields[TITLE_FIELD]
    const result = await bar.submit(
      storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE_FIELD, value: title }),
    )
    assert.equal(result.ok, true)
    return result.seq ?? 0
  }

  const deltas = async (reader: Port, count: number): Promise<number[]> => {
    const found: number[] = []
    let last = numberOf(reader, COUNT_FIELD)
    await until(
      reader,
      () => {
        const now = numberOf(reader, COUNT_FIELD)
        if (!Number.isNaN(now) && now !== last) {
          if (!Number.isNaN(last)) {
            found.push(now - last)
          }
          last = now
        }
        return found.length >= count
      },
      'ticks of the count',
      TICK_MS * (count + 1),
    )
    return found
  }

  const updateVersion = (reader: Port) => (reader.read().update as { version: number }).version

  const reloaded = async (reader: Port, previous: number) =>
    until(reader, () => updateVersion(reader) > previous, 'the reload of a script', TICK_MS)

  const startPlay = async () => {
    const lines = workbench.lines.filter((line) => line.startsWith('wishem: construct play runs, link at ')).length
    assert.equal((await bar.submit(constructInputs.start('play'))).ok, true)
    await waitFor(
      'the line of play',
      () =>
        workbench.lines.filter((line) => line.startsWith('wishem: construct play runs, link at ')).length > lines ?
          true
        : undefined,
      START_MS,
    )
    play = await connect(`${address}constructs/play/link`)
    const pids = await waitForAsync(
      'the process of play',
      async () => {
        const found = await playProcesses()
        return found.length > 0 ? found : undefined
      },
      START_MS,
    )
    assert.equal(pids.length, 1, `the processes of play: ${pids.join(', ')}`)
    return pids[0]
  }

  await t.test(
    'step 1: the project, the workbench, and play',
    { timeout: budget(NEW_MS, START_MS, START_MS, TICK_MS) },
    async () => {
      registry = await startRegistry(['noise', 'png', 'with-script', 'fresh'].map((name) => join(FIXTURES, name)))
      const made = await run(
        'wishem new my-game',
        process.execPath,
        [WISHEM, 'new', 'my-game'],
        NEW_MS,
        work,
        env,
        false,
      )
      assert.equal(made.code, 0, made.lines.join('\n'))
      for (const name of ['definitions']) {
        await cp(join(SAMPLE, 'model', name), join(product, 'model', name), { recursive: true })
      }
      await cp(join(SAMPLE, 'model', 'state.json'), join(product, 'model', 'state.json'))
      await mkdir(join(product, 'views', 'react'), { recursive: true })
      for (const name of ['ClearColor', 'Count']) {
        for (const suffix of ['tsx', 'view.json']) {
          await cp(
            join(SAMPLE, 'views', 'react', `${name}.${suffix}`),
            join(product, 'views', 'react', `${name}.${suffix}`),
          )
        }
      }
      for (const suffix of ['ts', 'script.json', 'script.gen.ts']) {
        await cp(join(SAMPLE, 'scripts', `Count.${suffix}`), join(product, 'scripts', `Count.${suffix}`))
      }

      workbench = startWorkbench({ WISHEM_RAN_FILE: ran })
      const page = await startedAddress(workbench)
      address = page.replace('http:', 'ws:')
      bar = await connect(`${address}link`)
      assert.deepEqual(workbench.lines.slice(0, 2), [PNPM_LINE, INSTALLED_LINE], workbench.lines.join('\n'))
      assert.equal(status(), 'installed')
      assert.deepEqual(part().installed, { workbench: {}, product: {} })
      for (const file of ['workbench/package.json', 'product/package.json'] as const) {
        assert.deepEqual(JSON.parse(part().files[file] ?? ''), {
          name: file.split('/')[0],
          private: true,
          type: 'module',
          dependencies: {},
          devDependencies: {},
        })
      }
      step1 = {
        'workbench/package.json': part().files['workbench/package.json'] ?? undefined,
        'product/package.json': part().files['product/package.json'] ?? undefined,
        'pnpm-lock.yaml': part().files['pnpm-lock.yaml'] ?? undefined,
      }
      assert.ok(Object.values(step1).every((text) => text !== undefined))

      playPid = await startPlay()
      await waitFor('the first count', () => (Number.isNaN(numberOf(play, COUNT_FIELD)) ? undefined : true), TICK_MS)
      assert.deepEqual(await playProcesses(), [playPid])
    },
  )

  await t.test('step 2: add noise to the product', { timeout: budget(INSTALL_MS) }, async () => {
    before = { seq: await mark() }
    const seen = await add('noise', '^1.0.0', 'product')
    assert.deepEqual(seen.filter((entry) => entry === 'running' || entry === 'installed').slice(-2), [
      'running',
      'installed',
    ])
    assert.deepEqual(part().installed.product, { noise: '1.0.0' })
    const manifest = JSON.parse(part().files['product/package.json'] ?? '') as { dependencies: Record<string, string> }
    assert.equal(manifest.dependencies.noise, '^1.0.0')
    assert.equal(((await readJson(productPackage)).dependencies as Record<string, string>).noise, '^1.0.0')
    assert.match(await readFile(join(project, 'pnpm-lock.yaml'), 'utf8'), /noise/)
    assert.equal(occurrences(workbench, PNPM_LINE), 2, workbench.lines.join('\n'))
    assert.equal(occurrences(workbench, INSTALLED_LINE), 2, workbench.lines.join('\n'))
  })

  await t.test(
    'step 3: play imports noise and starts again',
    { timeout: budget(START_MS, STOP_MS, START_MS, TICK_MS * 4) },
    async () => {
      const links = workbench.lines.filter((line) => line.startsWith(PLAY_LINK_LINE)).length
      const restartedLines = workbench.lines.filter((line) => line.startsWith(PLAY_RESTARTED_LINE)).length
      const countBefore = numberOf(play, COUNT_FIELD)
      assert.ok(!Number.isNaN(countBefore))
      const countScript = join(product, 'scripts', 'Count.ts')
      const count = (await readFile(countScript, 'utf8')).replace('count + 1 }', 'count + step() }')
      assert.match(count, /step\(\)/)
      await writeFile(countScript, `import { step } from 'noise'\n${count}`)
      const restarted = await waitForLine(workbench, PLAY_RESTARTED_LINE, START_MS)
      const [newPid, rest] = restarted.slice(PLAY_RESTARTED_LINE.length).split(' to load ')
      assert.equal(rest, 'noise.', restarted)
      assert.notEqual(Number(newPid), playPid)
      await waitFor('the end of the earlier process of play', processGone(playPid), STOP_MS)
      const restartedPid = Number(newPid)
      const seenLists: number[][] = []
      const listsText = async (error: unknown) => {
        let last = 'unknown'
        try {
          last = JSON.stringify(await playProcesses())
        } catch (psError) {
          last = `ps failed: ${String(psError)}`
        }
        return `${String(error)}\nlists seen: ${JSON.stringify(seenLists)}\nlast list: ${last}\n${workbench.lines.join('\n')}`
      }
      await waitForAsync(
        'the restarted process as the only process of play',
        async () => {
          const found = await playProcesses()
          seenLists.push(found)
          return found.length === 1 && found[0] === restartedPid ? true : undefined
        },
        START_MS,
      ).catch(async (error: unknown) => {
        throw new Error(await listsText(error), { cause: error })
      })
      assert.equal(
        workbench.lines.filter((line) => line.startsWith(PLAY_RESTARTED_LINE)).length,
        restartedLines + 1,
        await listsText('the lines of the restart'),
      )
      playPid = Number(newPid)
      assert.equal(workbench.lines.filter((line) => line.startsWith(PLAY_LINK_LINE)).length, links)
      play = await connect(`${address}constructs/play/link`)
      assert.ok(numberOf(play, COUNT_FIELD) >= countBefore)
      const found = await deltas(play, 3)
      assert.ok(
        found.every((delta) => delta > 0 && delta % 2 === 0),
        JSON.stringify(found),
      )
      assert.deepEqual(await playProcesses(), [playPid])
    },
  )

  await t.test(
    'step 3b: a product script that reads the lockfile of the virtual store does not load',
    { timeout: budget(TICK_MS, TICK_MS, TICK_MS, TICK_MS) },
    async () => {
      const countScript = join(product, 'scripts', 'Count.ts')
      const original = await readFile(countScript, 'utf8')
      const lines = workbench.lines.length
      const read = `readFileSync(${JSON.stringify(join(project, 'node_modules', '.pnpm', 'lock.yaml'))})`
      const printed = () => workbench.lines.slice(lines)
      const onlyPlay = async () => {
        const seenLists: number[][] = []
        let last = 'unknown'
        try {
          await waitForAsync(
            'the earlier process as the only process of play',
            async () => {
              const found = await playProcesses()
              seenLists.push(found)
              return found.length === 1 && found[0] === playPid ? true : undefined
            },
            TICK_MS,
          )
        } catch (error) {
          try {
            last = JSON.stringify(await playProcesses())
          } catch (psError) {
            last = `ps failed: ${String(psError)}`
          }
          throw new Error(
            `${String(error)}\nlists seen: ${JSON.stringify(seenLists)}\nlast list: ${last}\n${printed().join('\n')}`,
            { cause: error },
          )
        }
        assert.ok(
          seenLists.every((found) => found.includes(playPid)),
          `the earlier process ended: ${JSON.stringify(seenLists)}`,
        )
        assert.ok(!printed().some((entry) => entry.includes('started again')), printed().join('\n'))
      }
      try {
        await writeFile(countScript, `import { readFileSync } from 'node:fs'\n${read}\n${original}`)
        const line = await waitFor(
          'the line of the refused read',
          () => printed().find((entry) => entry.startsWith(PLAY_NOT_LOADED_LINE)),
          TICK_MS,
        ).catch((error: unknown) => {
          throw new Error(`${String(error)}\n${printed().join('\n')}`, { cause: error })
        })
        assert.equal(
          line,
          `${PLAY_NOT_LOADED_LINE}Count.ts: the code file cannot be loaded: ERR_ACCESS_DENIED: Access to this API has been restricted. Use --allow-fs-read to manage permissions.`,
        )
        await onlyPlay()
      } finally {
        await writeFile(countScript, original)
      }

      await waitFor(
        'the load of the restored script',
        () => printed().find((entry) => entry.startsWith(PLAY_LOADED_LINE)),
        TICK_MS,
      )
      await onlyPlay()
    },
  )

  await t.test(
    'step 4: add png to the workbench',
    { timeout: budget(INSTALL_MS, TICK_MS, TICK_MS, TICK_MS, STOP_MS) },
    async () => {
      const scriptsLine = workbench.lines.find((line) => line.startsWith(SCRIPTS_LINE))
      const scriptsPid = Number(scriptsLine?.slice(SCRIPTS_LINE.length))
      assert.ok(scriptsPid > 0, workbench.lines.join('\n'))
      await add('png', 'latest', 'workbench')
      assert.deepEqual(part().installed.workbench, { png: '1.0.0' })
      const version = updateVersion(bar)
      const script = join(workbenchFolder, 'scripts', 'AppBar.ts')
      const appBar = (await readFile(script, 'utf8')).replace('(renames ?? 0) + 1', '(renames ?? 0) + bonus + 1')
      assert.match(appBar, /bonus/)
      await writeFile(script, `import { bonus } from 'png'\n${appBar}`)
      const restarted = await waitForLine(workbench, RESTARTED_LINE, TICK_MS)
      const [newPid, rest] = restarted.slice(RESTARTED_LINE.length).split(' to load ')
      assert.equal(rest, 'png.', restarted)
      assert.notEqual(Number(newPid), scriptsPid)
      assert.equal(processGone(Number(newPid))(), undefined)
      await waitFor('the end of the earlier script process', processGone(scriptsPid), STOP_MS)
      await reloaded(bar, version)
      const renamesOf = () => numberOf(bar, RENAMES_FIELD) || 0
      const renames = renamesOf()
      const title = await bar.submit(
        storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE_FIELD, value: 'My game' }),
      )
      assert.equal(title.ok, true)
      await until(bar, () => renamesOf() === renames + 2, 'the renames', TICK_MS)
    },
  )

  await t.test(
    'step 4b: a workbench script cannot read a package of the product by its path',
    { timeout: budget(TICK_MS, TICK_MS, TICK_MS, TICK_MS) },
    async () => {
      const file = join(project, 'node_modules', '.pnpm', 'noise@1.0.0', 'node_modules', 'noise', 'package.json')
      assert.ok(existsSync(file), file)
      const script = join(workbenchFolder, 'scripts', 'AppBar.ts')
      const appBar = await readFile(script, 'utf8')
      const lines = workbench.lines.length
      const read = `readFileSync(${JSON.stringify(file)})`
      const printed = () => workbench.lines.slice(lines)
      const reloadError = () => (bar.read().update as { reloadError: unknown }).reloadError
      try {
        await writeFile(script, `import { readFileSync } from 'node:fs'\n${read}\n${appBar}`)
        const line = await waitFor(
          'the line of the refused read',
          () => printed().find((entry) => entry.startsWith(NOT_LOADED_LINE)),
          TICK_MS,
        ).catch((error: unknown) => {
          throw new Error(`${String(error)}\n${printed().join('\n')}`, { cause: error })
        })
        assert.equal(
          line,
          `${NOT_LOADED_LINE}AppBar.ts: the code file cannot be loaded: ERR_ACCESS_DENIED: Access to this API has been restricted. Use --allow-fs-read to manage permissions.`,
        )
        await until(bar, () => reloadError() !== null, 'the error of the refused read', TICK_MS)
      } finally {
        await writeFile(script, appBar)
      }
      // A restart of either save prints its line before this one.
      await waitFor(
        'the load of the restored script',
        () => printed().find((entry) => entry.startsWith(LOADED_LINE)),
        TICK_MS,
      )
      await until(bar, () => reloadError() === null, 'no error of the scripts', TICK_MS)
      assert.ok(!printed().some((entry) => entry.startsWith(RESTARTED_LINE)), printed().join('\n'))
    },
  )

  await t.test('step 5: a product script cannot import png', { timeout: budget(CHECK_MS, STOP_MS) }, async () => {
    const scripts = join(product, 'scripts')
    const sidecar = JSON.stringify({ componentType: COUNT, props: { count: COUNT_FIELD } })
    const code =
      "import type { Handlers } from './Cross.script.gen.js'\nimport { bonus } from 'png'\n\nexport default {\n  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + bonus } : undefined),\n} satisfies Handlers\n"
    const definitions = await Promise.all(
      (await readdir(join(product, 'model', 'definitions')))
        .sort()
        .map(async (name) => readJson(join(product, 'model', 'definitions', name))),
    )
    const checker = createCodeChecker({ timeoutMs: CHECK_MS })
    try {
      const checked = (await within(
        'the check of Cross',
        checker.checkCode('script', 'Cross', code, sidecar, definitions as never[], { folder: scripts }),
        CHECK_MS,
      )) as { problems: readonly Problem[] }
      const problem = checked.problems.find((entry) => (entry.message ?? '').includes('belongs to the workbench'))
      assert.ok(problem !== undefined, JSON.stringify(checked.problems))
      assert.equal(problem.line, 2)
    } finally {
      await within('the close of the checker', checker.close(), STOP_MS)
    }
  })

  await t.test(
    'step 6: a hand edit of the range needs an install, and the install restarts play',
    { timeout: budget(COMMAND_MS, TICK_MS, INSTALL_MS, STOP_MS, START_MS, TICK_MS * 4) },
    async () => {
      await registry.pause()
      await registry.resume()
      registry.add(join(FIXTURES, 'noise-2'))
      const lines = workbench.lines.length
      const text = (await readFile(productPackage, 'utf8')).replace('^1.0.0', '^2.0.0')
      assert.match(text, /\^2\.0\.0/)
      await handEdit(productPackage, text)
      assert.equal(part().files['product/package.json'], text)
      assert.equal(workbench.lines.length, lines, workbench.lines.slice(lines).join('\n'))

      await install(() => bar.submit(packagesInputs.install()))
      const state = part().install
      assert.deepEqual(state, { status: 'installed', restart: [{ side: 'product', name: 'noise' }] })
      assert.deepEqual(part().installed.product, { noise: '2.0.0' })

      assert.equal((await bar.submit(constructInputs.stop('play'))).ok, true)
      await waitFor('the end of play', processGone(playPid), STOP_MS)
      const stopped = playPid
      playPid = await startPlay()
      assert.notEqual(playPid, stopped)
      const found = await deltas(play, 3)
      assert.ok(
        found.slice(1).every((delta) => delta > 0 && delta % 3 === 0),
        JSON.stringify(found),
      )
    },
  )

  await t.test('step 7: the scripts that import noise', { timeout: budget(COMMAND_MS) }, () => {
    // The focus of the check and Cancel are in the browser test `packages.guide.spec.ts`.
    const code = bar.read()['product-code'] as Record<string, string>
    const importing = Object.keys(code)
      .filter((file) => file.startsWith('scripts/') && file.endsWith('.ts') && !file.endsWith('.gen.ts'))
      .filter((file) => packageImports(code[file]).includes('noise'))
    assert.deepEqual(importing, ['scripts/Count.ts'])
  })

  await t.test(
    'step 8: the undo of the add, and the redo with no registry',
    { timeout: budget(INSTALL_MS, INSTALL_MS, TICK_MS) },
    async () => {
      const after = await mark()
      await registry.pause()
      const requests = registry.requests.length
      const edited = await readFile(productPackage, 'utf8')
      assert.match(edited, /\^2\.0\.0/)

      const lines = workbench.lines.length
      try {
        await install(() => bar.submit(hubInputs.rewind(before.seq)))
        assert.equal(await readFile(productPackage, 'utf8'), step1['product/package.json'])
        assert.equal(await readFile(join(project, 'pnpm-lock.yaml'), 'utf8'), step1['pnpm-lock.yaml'])
        assert.equal(existsSync(join(product, 'node_modules', 'noise')), false)
        assert.equal(status(), 'installed')
        const replaced = join(workbenchFolder, 'model', '.wishem', 'replaced')
        const copies = (await readdir(replaced)).map((folder) =>
          join(replaced, folder, 'packages', 'product', 'package.json'),
        )
        const found = copies.filter((file) => existsSync(file))
        assert.equal(found.length, 1, copies.join('\n'))
        assert.equal(await readFile(found[0], 'utf8'), edited)
        const line = workbench.lines
          .slice(lines)
          .find((entry) => entry.startsWith('wishem: the rewind replaced hand edits of '))
        assert.ok(line !== undefined, workbench.lines.slice(lines).join('\n'))
        assert.ok(line.includes('product/package.json'), line)
        assert.ok(line.includes(replaced), line)

        await install(() => bar.submit(hubInputs.rewind(after)))
        assert.equal(await readFile(productPackage, 'utf8'), edited)
        assert.deepEqual(part().installed.product, { noise: '2.0.0' })
        assert.ok(existsSync(join(product, 'node_modules', 'noise')))
        assert.equal(registry.requests.length, requests)
      } finally {
        await registry.resume()
      }
    },
  )

  await t.test(
    'step 9: a package that the registry does not have',
    { timeout: budget(INSTALL_MS, TICK_MS, INSTALL_MS) },
    async () => {
      const lines = workbench.lines.length
      try {
        await add('missing', '^1.0.0', 'product')
        const state = failedMessage()
        assert.equal(state.message, 'pnpm ended with the exit code 1.')
        assert.ok(
          state.lines.some((entry) => entry.includes('missing')),
          state.lines.join('\n'),
        )
        const printed = workbench.lines.slice(lines)
        assert.ok(
          printed.some((entry) => entry.startsWith('wishem: pnpm: ') && entry.includes('missing')),
          printed.join('\n'),
        )
        assert.ok(
          printed.includes(
            'wishem: warning: the install of the packages failed (exit code 1). The workbench keeps the packages that node_modules holds.',
          ),
          printed.join('\n'),
        )
        const page = await within('the page', fetch(`http://${address.slice('ws://'.length)}`), TICK_MS)
        assert.equal(page.status, 200)
      } finally {
        await remove('missing', 'product')
      }
      assert.equal(status(), 'installed')
    },
  )

  await t.test(
    'step 10: a link range by hand starts no pnpm',
    { timeout: budget(TICK_MS, TICK_MS, TICK_MS, INSTALL_MS) },
    async () => {
      const original = await readFile(productPackage, 'utf8')
      const manifest = JSON.parse(original) as { dependencies: Record<string, string> }
      manifest.dependencies.x = 'link:../outside'
      const lines = occurrences(workbench, PNPM_LINE)
      try {
        await handEdit(productPackage, `${JSON.stringify(manifest, null, 2)}\n`)
        await install(() => bar.submit(packagesInputs.install()), true)
        const state = failedMessage()
        assert.ok(state.message.includes('x') && state.message.includes('link:../outside'), state.message)
        assert.equal(occurrences(workbench, PNPM_LINE), lines)
      } finally {
        await writeFile(productPackage, original)
        await until(bar, () => part().files['product/package.json'] === original, 'the restored range', TICK_MS)
      }
      await until(bar, () => status() === 'needed', 'the status needed', TICK_MS)
      await pressInstall()
      assert.equal(status(), 'installed')
      assert.equal(occurrences(workbench, PNPM_LINE), lines + 1)
    },
  )

  await t.test(
    'step 11: a line of the workspace file and a root package.json start no pnpm',
    { timeout: budget(INSTALL_MS, INSTALL_MS, INSTALL_MS, INSTALL_MS) },
    async () => {
      const original = await readFile(workspaceFile, 'utf8')
      const lines = () => occurrences(workbench, PNPM_LINE)
      const count = lines()
      try {
        await writeFile(workspaceFile, `${original}overrides:\n  noise: file:../outside\n`)
        await install(() => bar.submit(packagesInputs.install()), true)
        assert.ok(failedMessage().message.includes('pnpm-workspace.yaml'), failedMessage().message)
        assert.equal(lines(), count)
      } finally {
        await writeFile(workspaceFile, original)
      }
      await pressInstall()
      assert.equal(status(), 'installed')
      assert.equal(lines(), count + 1)

      const rootPackage = join(project, 'package.json')
      try {
        await writeFile(rootPackage, '{}\n')
        await install(() => bar.submit(packagesInputs.install()), true)
        assert.match(failedMessage().message, /package\.json/)
        assert.ok(failedMessage().message.includes('root'), failedMessage().message)
        assert.equal(lines(), count + 1)
      } finally {
        await rm(rootPackage, { force: true })
      }
      await pressInstall()
      assert.equal(status(), 'installed')
      assert.equal(await readFile(workspaceFile, 'utf8'), original)
    },
  )

  await t.test(
    'step 12: a version younger than 24 hours fails',
    { timeout: budget(INSTALL_MS, INSTALL_MS) },
    async () => {
      const workspace = await readFile(workspaceFile, 'utf8')
      try {
        await add('fresh', '^1.0.0', 'product')
        const state = failedMessage()
        assert.ok(
          state.lines.some((entry) => entry.includes('ERR_PNPM_NO_MATURE_MATCHING_VERSION')),
          state.lines.join('\n'),
        )
        assert.equal(await readFile(workspaceFile, 'utf8'), workspace)
      } finally {
        await remove('fresh', 'product')
      }
      assert.equal(status(), 'installed')
    },
  )

  await t.test(
    'step 13: a package with an install script runs no script',
    { timeout: budget(INSTALL_MS) },
    async () => {
      const workspace = await readFile(workspaceFile, 'utf8')
      try {
        await add('with-script', '^1.0.0', 'product')
        assert.equal(status(), 'installed')
        assert.ok(existsSync(join(product, 'node_modules', 'with-script')))
        assert.equal(existsSync(ran), false)
        assert.equal(existsSync(join(product, 'node_modules', 'with-script', 'ran.txt')), false)
        assert.equal(await readFile(workspaceFile, 'utf8'), workspace)
      } finally {
        await stop(workbench)
      }
    },
  )

  await t.test(
    'step 14: two adds during an install',
    { skip: 'The storage test of Task 2 and the start test of Task 6 cover it.' },
    () => undefined,
  )

  await t.test(
    'step 15: Reinstall all runs the real pnpm with --force',
    { timeout: budget(START_MS, INSTALL_MS, STOP_MS) },
    async () => {
      const args = join(await tempFolder(), 'args.jsonl')
      const recorded = startWorkbench({ WISHEM_TEST_PNPM: RECORD_PNPM, WISHEM_TEST_PNPM_ARGS: args })
      try {
        address = (await startedAddress(recorded)).replace('http:', 'ws:')
        workbench = recorded
        bar = await connect(`${address}link`)
        await install(() => bar.submit(packagesInputs.install({ force: true })))
        assert.equal(status(), 'installed')
        const lines = (await readFile(args, 'utf8'))
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line) as string[])
        assert.deepEqual(lines[0], ['install', ...INSTALL_ARGS])
        assert.deepEqual(lines[lines.length - 1], ['install', '--force', ...INSTALL_ARGS])
      } finally {
        await stop(recorded)
      }
    },
  )

  await t.test(
    'step 16: Ctrl+C during a forced install',
    { timeout: budget(START_MS, INSTALL_MS, STOP_MS, STOP_MS) },
    async () => {
      const hold = await holdPoint()
      const held = startWorkbench({ ...hold.env, WISHEM_TEST_PNPM: HOLD_FORCE_PNPM })
      const pnpm = await (async () => {
        try {
          address = (await startedAddress(held)).replace('http:', 'ws:')
          workbench = held
          bar = await connect(`${address}link`)
          const sent = await bar.submit(packagesInputs.install({ force: true }))
          assert.equal(sent.ok, true)
          return await within('the hold point', hold.held, INSTALL_MS)
        } finally {
          await stop(held, 'SIGINT')
        }
      })()
      await waitFor('the end of the test pnpm', processGone(pnpm), STOP_MS)
    },
  )

  await t.test('step 17: the packages are there after a start', { timeout: budget(START_MS, STOP_MS) }, async () => {
    const again = startWorkbench()
    try {
      address = (await startedAddress(again)).replace('http:', 'ws:')
      workbench = again
      bar = await connect(`${address}link`)
      assert.equal(status(), 'installed')
      assert.deepEqual(part().installed.workbench, { png: '1.0.0' })
      assert.deepEqual(Object.keys(part().installed.product).sort(), ['noise', 'with-script'])
    } finally {
      await stop(again)
    }
  })
})
