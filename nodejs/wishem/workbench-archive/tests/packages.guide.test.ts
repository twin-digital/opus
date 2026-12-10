// The nine steps of the test guide of the change 968-two-workspaces, with the installed workbench.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import {
  holdPoint,
  installWorkbench,
  killStarted,
  launcherEnv,
  cleanup,
  PACKAGE,
  REPO,
  run,
  start,
  waitFor,
  within,
} from './support.ts'
import type { Proc } from './support.ts'

// Expected: `wishem new` 2 s, the install 1 s, the start 3 s, the hold line 2 s, the exit after SIGTERM 3 s, a tick 1 s, a check 10 s.
// Each limit is at least 3 times its expected time.
const INSTALL_MS = 120_000
const NEW_MS = 15_000
const START_MS = 30_000
const HOLD_MS = 15_000
const STOP_MS = 15_000
const TICK_MS = 10_000
const CHECK_MS = 30_000

const SAMPLE = join(REPO, 'nodejs', 'wishem', 'sample-product')
const FIXTURES = join(PACKAGE, 'tests', 'fixtures', 'packages')
const APP_BAR_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'
const TITLE_FIELD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const RENAMES_FIELD = 'fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45'
const COUNT = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const PNPM_LINE = 'wishem: install the packages with pnpm 11.25.0'
const INSTALLED_LINE = 'wishem: the packages are installed'
const PAGE_LINE = 'wishem: workbench at '

interface Port {
  read(): Record<string, unknown>
  submit(input: unknown): Promise<{ ok: boolean }>
}
interface Link {
  ports: Record<string, Port>
  close(): void
}
interface Hub {
  openLink(channel: unknown, ports: { id: string; kind: string }[]): Promise<Link>
  webSocketChannel(socket: WebSocket): Promise<unknown>
}
interface Problem {
  file: string
  line?: number
  code?: string
  message?: string
}
interface Checker {
  checkCode(
    kind: 'script',
    name: string,
    code: string,
    sidecar: string,
    definitions: object[],
    files: { folder: string },
  ): Promise<{ problems: Problem[] }>
  close(): Promise<void>
}

const sockets: WebSocket[] = []

const groupGone = (pid: number) => () => {
  try {
    process.kill(-pid, 0)
    return undefined
  } catch {
    return true
  }
}

const lineWith = (proc: Proc, prefix: string) => () => proc.lines.find((line) => line.startsWith(prefix))

/**
 * Waits for a line and gives the output until then when the wait fails.
 */
const waitForLine = async (proc: Proc, prefix: string, ms: number) =>
  waitFor(`the line ${prefix}`, lineWith(proc, prefix), ms).catch((error: unknown) => {
    throw new Error(`${String(error)}\n${proc.lines.join('\n')}`, { cause: error })
  })

const stop = async (proc: Proc) => {
  const pid = proc.child.pid
  assert.ok(pid !== undefined)
  proc.kill('SIGTERM')
  assert.equal(await within('the stop', proc.exit, STOP_MS), 0, proc.lines.join('\n'))
  await waitFor('no process left', groupGone(pid), STOP_MS)
}

const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>

await test('the packages of a project, with the installed workbench', async (t) => {
  const { root, wishem, work } = await installWorkbench(t, INSTALL_MS)
  const env = launcherEnv()
  const project = join(work, 'my-game')
  const product = join(project, 'product')
  const workbenchFolder = join(project, 'workbench')
  const packages = join(work, 'packages')
  const installed = join(root, 'node_modules', '@thrashplay')
  const appBarSample = join(installed, 'wishem-workbench', 'scripts', 'AppBar.ts')
  const workspaceFile = join(project, 'pnpm-workspace.yaml')

  t.afterEach(killStarted)
  t.after(async () => {
    for (const socket of sockets) {
      socket.close()
    }
    await cleanup()
  })

  const startWorkbench = (extra?: Record<string, string>) =>
    start(wishem, ['workbench', '--port', '0', '--hub-port', '0'], project, { ...env, ...extra }, false)

  const startedPage = async (proc: Proc) => {
    const line = await waitForLine(proc, PAGE_LINE, START_MS)
    return line.slice(PAGE_LINE.length)
  }

  const writePackageJson = async (side: string, dependencies: Record<string, string>) => {
    const file = join(project, side, 'package.json')
    await writeFile(file, `${JSON.stringify({ ...(await readJson(file)), dependencies }, null, 2)}\n`)
  }

  const load = (name: string) =>
    import(pathToFileURL(join(installed, name, 'dist', 'index.js')).href) as Promise<unknown>

  const connect = async (address: string): Promise<Port> => {
    const hub = (await load('wishem-hub')) as Hub
    const socket = new WebSocket(address)
    sockets.push(socket)
    const link = await within(
      'the link',
      hub.openLink(await hub.webSocketChannel(socket), [{ id: 'guide', kind: 'input' }]),
      START_MS,
    )
    return link.ports.guide
  }

  await t.test('step 1: wishem new makes the workspace files', { timeout: 45_000 }, async () => {
    const made = await run('wishem new my-game', wishem, ['new', 'my-game'], NEW_MS, work, env, false)
    assert.equal(made.code, 0, made.lines.join('\n'))
    assert.deepEqual(made.lines, [
      `wishem: project at ${project}`,
      'wishem: start the workbench with: cd my-game && wishem workbench',
    ])
    assert.equal(
      await readFile(workspaceFile, 'utf8'),
      'packages:\n  - workbench\n  - product\nallowBuilds: {}\nstrictDepBuilds: false\nhoistWorkspacePackages: false\n',
    )
    for (const side of ['workbench', 'product']) {
      assert.deepEqual(await readJson(join(project, side, 'package.json')), {
        name: side,
        private: true,
        type: 'module',
        dependencies: {},
        devDependencies: {},
      })
    }
    assert.equal(existsSync(join(project, 'package.json')), false)
    assert.match(await readFile(join(project, '.gitignore'), 'utf8'), /^node_modules\/$/m)
    assert.equal(existsSync(join(project, 'node_modules')), false)
  })

  await t.test('step 2: the start installs the packages of both sides', { timeout: 75_000 }, async () => {
    await mkdir(packages, { recursive: true })
    await cp(FIXTURES, packages, { recursive: true })
    await writeFile(join(packages, 'noise', 'index.js'), 'export const step = () => 2\n')
    await writeFile(join(packages, 'png', 'index.js'), 'export const bonus = 5\n')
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
    const countScript = join(product, 'scripts', 'Count.ts')
    const count = (await readFile(countScript, 'utf8')).replace('count + 1 }', 'count + step() }')
    assert.match(count, /step\(\)/)
    await writeFile(countScript, `import { step } from 'noise'\n${count}`)
    await writePackageJson('product', { noise: `file:${join(packages, 'noise')}` })
    const appBarScript = join(workbenchFolder, 'scripts', 'AppBar.ts')
    const appBar = (await readFile(appBarScript, 'utf8')).replace('(renames ?? 0) + 1', '(renames ?? 0) + bonus')
    assert.match(appBar, /bonus/)
    await writeFile(appBarScript, `import { bonus } from 'png'\n${appBar}`)
    await writePackageJson('workbench', { png: `file:${join(packages, 'png')}` })

    const workbench = startWorkbench()
    await startedPage(workbench)
    const head = workbench.lines.slice(0, 3)
    assert.deepEqual(head.slice(0, 2), [PNPM_LINE, INSTALLED_LINE], workbench.lines.join('\n'))
    assert.equal(head[2], `wishem: model ${join(workbenchFolder, 'model')}`)
    assert.ok(existsSync(join(product, 'node_modules', 'noise')))
    assert.ok(existsSync(join(workbenchFolder, 'node_modules', 'png')))
    assert.equal(existsSync(join(project, 'node_modules', '.pnpm', 'node_modules')), false)
    await stop(workbench)
  })

  await t.test('step 3: a script of each side runs with the package of its side', { timeout: 230_000 }, async () => {
    const workbench = startWorkbench()
    const page = await startedPage(workbench)
    const address = page.replace('http:', 'ws:')
    const bar = await connect(`${address}link`)
    const { storeInputs } = (await load('wishem-core')) as { storeInputs: () => { setField(input: object): unknown } }
    const { constructInputs } = (await load('wishem-construct-manager')) as {
      constructInputs: { start(id: string): unknown }
    }
    const started = await bar.submit(constructInputs.start('play'))
    assert.ok(started.ok)
    await waitForLine(workbench, 'wishem: construct play runs, link at ', START_MS)
    const play = await connect(`${address}constructs/play/link`)
    const numberOf = (port: Port, field: string) =>
      Number(new RegExp(`"${field}":\\s*(\\d+)`).exec(JSON.stringify(port.read().store))?.[1])
    const countOf = () => numberOf(play, COUNT_FIELD)
    const first = await waitFor('the first count', () => (Number.isNaN(countOf()) ? undefined : countOf()), TICK_MS)
    const second = await waitFor('a tick', () => (countOf() === first ? undefined : countOf()), TICK_MS)
    const third = await waitFor('a tick', () => (countOf() === second ? undefined : countOf()), TICK_MS)
    // A read can miss a tick, so the step is a positive multiple of 2.
    assert.ok(third > second && (third - second) % 2 === 0, `the step was ${String(third - second)}`)

    const title = await bar.submit(
      storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE_FIELD, value: 'My game' }),
    )
    assert.ok(title.ok)
    await waitFor('the renames', () => (numberOf(bar, RENAMES_FIELD) === 5 ? true : undefined), TICK_MS).catch(
      (error: unknown) => {
        throw new Error(`${String(error)}: ${String(numberOf(bar, RENAMES_FIELD))}`, { cause: error })
      },
    )
    assert.equal(numberOf(bar, RENAMES_FIELD), 5)
    await stop(workbench)
  })

  await t.test('step 4: a product script cannot import a package of the workbench', { timeout: 150_000 }, async () => {
    const scripts = join(product, 'scripts')
    const sidecar = JSON.stringify({ componentType: COUNT, props: { count: COUNT_FIELD } })
    const code =
      "import type { Handlers } from './Cross.script.gen.js'\nimport { bonus } from 'png'\n\nexport default {\n  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + bonus } : undefined),\n} satisfies Handlers\n"
    await writeFile(join(scripts, 'Cross.script.json'), sidecar)
    await writeFile(join(scripts, 'Cross.ts'), code)

    const workbench = startWorkbench()
    try {
      const page = await startedPage(workbench)
      const lines = workbench.lines
      const index = lines.findIndex((text) => text.startsWith('wishem: the product scripts are not correct: '))
      assert.match(
        lines[index] ?? '',
        /^wishem: the product scripts are not correct: Cross\.ts: the code file cannot be loaded: .*Cannot find package 'png'/,
        lines.join('\n'),
      )
      assert.equal(
        lines[index + 1],
        'wishem: the workbench starts with this problem; the problems panel shows it',
        lines.join('\n'),
      )
      const reader = await connect(`${page.replace('http:', 'ws:')}link`)
      const rows = await waitFor(
        'the row of Cross.ts',
        () => {
          const found = (reader.read().problems as { scripts?: { file?: string }[] } | undefined)?.scripts
          return found?.some((row) => row.file === 'Cross.ts') === true ? found : undefined
        },
        TICK_MS,
      )
      assert.deepEqual(
        rows.map((row) => row.file),
        ['Cross.ts'],
      )
    } finally {
      await stop(workbench)
    }

    const agent = (await load('wishem-agent')) as { createCodeChecker(options: object): Checker }
    const checker = agent.createCodeChecker({ timeoutMs: CHECK_MS })
    try {
      const definitions = await Promise.all(
        (await readdir(join(product, 'model', 'definitions')))
          .sort()
          .map(async (name) => readJson(join(product, 'model', 'definitions', name))),
      )
      const checked = await within(
        'the check of Cross',
        checker.checkCode('script', 'Cross', code, sidecar, definitions, { folder: scripts }),
        CHECK_MS,
      )
      const problem = checked.problems.find((entry) => (entry.message ?? '').includes('belongs to the workbench'))
      assert.ok(problem !== undefined, JSON.stringify(checked.problems))
      assert.equal(problem.line, 2)
    } finally {
      await within('the close of the checker', checker.close(), STOP_MS)
      await rm(join(scripts, 'Cross.ts'), { force: true })
      await rm(join(scripts, 'Cross.script.json'), { force: true })
    }
  })

  await t.test('step 5: the lockfile of npm gives a warning', { timeout: 75_000 }, async () => {
    await writeFile(join(product, 'package-lock.json'), '{}\n')
    const workbench = startWorkbench()
    await startedPage(workbench)
    assert.ok(
      workbench.lines.includes(
        'wishem: warning: the project has product/package-lock.json. Wishem installs the packages with pnpm and does not read this file.',
      ),
      workbench.lines.join('\n'),
    )
    await stop(workbench)
  })

  await t.test('step 6: the start makes an earlier project a workspace', { timeout: 145_000 }, async () => {
    await cp(appBarSample, join(workbenchFolder, 'scripts', 'AppBar.ts'))
    await rm(workspaceFile)
    await rm(join(workbenchFolder, 'package.json'))
    const gitignore = join(project, '.gitignore')
    await writeFile(gitignore, (await readFile(gitignore, 'utf8')).replace('node_modules/\n', ''))

    const upgrade = startWorkbench()
    const page = await startedPage(upgrade)
    assert.ok(page.startsWith('http://'))
    assert.ok(
      upgrade.lines.includes(
        'wishem: the project is a pnpm workspace now: wrote pnpm-workspace.yaml, workbench/package.json, .gitignore',
      ),
      upgrade.lines.join('\n'),
    )
    await stop(upgrade)

    const again = startWorkbench()
    await startedPage(again)
    assert.equal(
      again.lines.some((line) => line.startsWith('wishem: the project is a pnpm workspace now')),
      false,
    )
    await stop(again)
  })

  await t.test('step 7: a start with no network warns and starts', { timeout: 75_000 }, async () => {
    await writePackageJson('product', { noise: `file:${join(packages, 'noise')}`, 'is-odd': '^3.0.1' })
    const workbench = startWorkbench()
    await startedPage(workbench)
    const failure = workbench.lines.findIndex((line) =>
      /^wishem: pnpm: \[ERR_PNPM_META_FETCH_FAIL\] GET http:\/\/127\.0\.0\.1:\d+\/is-odd: fetch failed$/.test(line),
    )
    const warning = workbench.lines.indexOf(
      'wishem: warning: the install of the packages failed (exit code 1). The workbench starts with the packages that node_modules holds.',
    )
    const page = workbench.lines.findIndex((line) => line.startsWith(PAGE_LINE))
    assert.ok(failure >= 0 && warning > failure && page > warning, workbench.lines.join('\n'))
    await writePackageJson('product', { noise: `file:${join(packages, 'noise')}` })
    await stop(workbench)
  })

  await t.test('step 8: an install runs no script of a package', { timeout: 145_000 }, async () => {
    const source = join(packages, 'with-script')
    const ran = join(project, 'ran.txt')
    await writePackageJson('product', { noise: `file:${join(packages, 'noise')}`, 'with-script': `file:${source}` })
    const key = `with-script@file:${relative(project, source)}`
    const text = (await readFile(workspaceFile, 'utf8')).replace('allowBuilds: {}', `allowBuilds:\n  ${key}: true`)
    assert.match(text, /with-script/)
    await writeFile(workspaceFile, text)
    for (const round of ['first', 'second']) {
      const workbench = startWorkbench({ WISHEM_RAN_FILE: ran })
      await startedPage(workbench)
      assert.ok(workbench.lines.includes(INSTALLED_LINE), `${round} start:\n${workbench.lines.join('\n')}`)
      assert.equal(existsSync(ran), false, `${round} start: ran.txt exists`)
      assert.equal(existsSync(join(source, 'ran.txt')), false)
      assert.equal(readFileSync(workspaceFile, 'utf8'), text)
      await stop(workbench)
    }
  })

  await t.test('step 9: a signal during the install, and the limit of an install', { timeout: 145_000 }, async () => {
    const hold = await holdPoint()
    const held = startWorkbench(hold.env)
    const pnpm = await within('the hold point', hold.held, HOLD_MS)
    assert.ok(Number.isInteger(pnpm))
    held.kill('SIGTERM')
    assert.equal(await within('the exit', held.exit, STOP_MS), 0, held.lines.join('\n'))
    await waitFor('no process left', groupGone(held.child.pid ?? 0), STOP_MS)
    await waitFor(
      'the end of the test pnpm',
      () => {
        try {
          process.kill(pnpm, 0)
          return undefined
        } catch {
          return true
        }
      },
      STOP_MS,
    )

    const limited = startWorkbench({ ...hold.env, WISHEM_TEST_INSTALL_LIMIT_MS: '2000' })
    await startedPage(limited)
    assert.ok(
      limited.lines.includes(
        'wishem: warning: the install of the packages did not end in 2 seconds. The workbench starts with the packages that node_modules holds.',
      ),
      limited.lines.join('\n'),
    )
    await stop(limited)
  })
})
