// The ten steps of the test guide of the change 970-product-packages: a build of a product with packages.
// The pinned pnpm installs the packages (the install of `wishem workbench`), and `command/dist/cli.js` runs the build.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { delimiter, join } from 'node:path'
import { test } from 'node:test'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink } from '@thrashplay/wishem-hub'
import { INSTALL_ARGS, pnpmBin } from '../src/launcher/pnpm.ts'
import { writeWorkspace } from '../src/launcher/workspace.ts'
import { cleanup, killStarted, launcherEnv, PACKAGE, REPO, run, start, tempFolder, waitFor, within } from './support.ts'
import type { Finished, Proc } from './support.ts'

// Expected: the install 1 s, the build 3 s, the start of run.mjs 1 s, a tick 1 s, the stop 3 s.
// Each limit is at least 3 times its expected time.
const INSTALL_MS = 30_000
const BUILD_MS = 30_000
const START_MS = 20_000
const TICK_MS = 10_000
const STOP_MS = 15_000
const EXTRACT_MS = 10_000
// The timeout of a step is the sum of its waits plus 20 percent.
const INSTALL_STEP_MS = INSTALL_MS * 1.2
const BUILD_STEP_MS = BUILD_MS * 1.2
// Waits of a Node.js version: two for a start line, three for a tick, two for a stop.
const RUN_NODE_MS = 2 * START_MS + 3 * TICK_MS + 2 * STOP_MS
const RUN_STEP_MS = (EXTRACT_MS + 2 * RUN_NODE_MS) * 1.2
const LINK_STEP_MS = (INSTALL_MS + BUILD_MS) * 1.2

const SAMPLE = join(REPO, 'nodejs', 'wishem', 'sample-product')
const FIXTURES = join(PACKAGE, 'tests', 'fixtures', 'packages')
const CLI = join(REPO, 'nodejs', 'wishem', 'command', 'dist', 'cli.js')
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const PRODUCT_PACKAGES = ['noise', 'leak', 'selfread', 'browser-only', 'native-lazy', 'throws-at-load']
const BUILD_ARGS = ['--product', 'product/model', '--product-scripts', 'product/scripts']
const NODES = (process.env.WISHEM_TEST_NODES ?? process.execPath).split(delimiter).filter((node) => node !== '')

const links: RemoteLink[] = []

const groupGone = (pid: number) => () => {
  try {
    process.kill(-pid, 0)
    return undefined
  } catch {
    return true
  }
}

const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>

/**
 * The names of the files below `folder`, relative to it.
 */
const treeOf = async (folder: string) => (await readdir(folder, { recursive: true })).map(String)

await test('a build of a product with packages, with the pinned pnpm and the command of the checkout', async (t) => {
  const work = await tempFolder()
  const project = join(work, 'my-game')
  const product = join(project, 'product')
  const packages = join(work, 'packages')
  const outside = join(work, 'outside')
  const scripts = join(product, 'scripts')
  const countScript = join(scripts, 'Count.ts')
  const productPackage = join(product, 'package.json')
  const env = launcherEnv()
  let withNoise = ''
  let archive = ''

  t.afterEach(killStarted)
  t.after(async () => {
    for (const link of links.splice(0)) {
      link.close()
    }
    await cleanup()
  })

  const fileDependency = (name: string) => `file:${join(packages, name)}`

  const writeDependencies = async (dependencies: Record<string, string>) => {
    await writeFile(
      productPackage,
      `${JSON.stringify({ ...(await readJson(productPackage)), dependencies }, null, 2)}\n`,
    )
  }

  /**
   * The install of `wishem workbench`: the pinned pnpm with the install arguments, in its own process group.
   */
  const install = async (what: string): Promise<Finished> => {
    const finished = await run(
      what,
      process.execPath,
      [pnpmBin().file, 'install', ...INSTALL_ARGS],
      INSTALL_MS,
      project,
      env,
      false,
    )
    assert.equal(finished.code, 0, finished.lines.join('\n'))
    return finished
  }

  const build = (name: string) =>
    run(
      `the build ${name}`,
      process.execPath,
      [CLI, 'build', ...BUILD_ARGS, '--product-views', 'product/views/react', '--name', name, '--out', `build/${name}`],
      BUILD_MS,
      project,
    )

  const builtLines = (finished: Finished) => finished.lines.filter((line) => line.startsWith('wishem: '))

  const expectNoOutput = (name: string) => {
    assert.equal(existsSync(join(project, 'build', name)), false, `build/${name} exists`)
    assert.equal(existsSync(join(project, 'build', `${name}.tar.gz`)), false, `build/${name}.tar.gz exists`)
  }

  /**
   * Builds with an import in `Count.ts`, and restores `Count.ts`. A use keeps the import, which the TypeScript transform removes otherwise.
   */
  const buildWithImport = async (importLine: string, name: string, used: string) => {
    await writeFile(countScript, `${importLine}\n${withNoise}\nif (Date.now() < 0) {\n  void ${used}\n}\n`)
    try {
      return await build(name)
    } finally {
      await writeFile(countScript, withNoise)
    }
  }

  await t.test('step 1: the install links the packages of the product', { timeout: INSTALL_STEP_MS }, async () => {
    // The folders of `wishem new` with no definition, and the workspace files.
    await mkdir(join(product, 'model'), { recursive: true })
    await mkdir(join(product, 'views', 'react'), { recursive: true })
    await mkdir(scripts, { recursive: true })
    await mkdir(join(project, 'workbench'), { recursive: true })
    await writeWorkspace(project)
    await mkdir(packages, { recursive: true })
    await cp(FIXTURES, packages, { recursive: true })
    await mkdir(join(packages, 'late'), { recursive: true })
    await writeFile(join(packages, 'late', 'package.json'), '{ "name": "late", "version": "1.0.0" }\n')
    await mkdir(outside, { recursive: true })
    await writeFile(join(outside, 'package.json'), '{ "name": "x", "version": "1.0.0" }\n')

    await cp(join(SAMPLE, 'model', 'definitions'), join(product, 'model', 'definitions'), { recursive: true })
    await cp(join(SAMPLE, 'model', 'state.json'), join(product, 'model', 'state.json'))
    for (const name of ['ClearColor', 'Count']) {
      for (const suffix of ['tsx', 'view.json']) {
        await cp(
          join(SAMPLE, 'views', 'react', `${name}.${suffix}`),
          join(product, 'views', 'react', `${name}.${suffix}`),
        )
      }
    }
    for (const suffix of ['ts', 'script.json', 'script.gen.ts']) {
      await cp(join(SAMPLE, 'scripts', `Count.${suffix}`), join(scripts, `Count.${suffix}`))
    }
    const count = (await readFile(countScript, 'utf8')).replace('count + 1 }', 'count + step() }')
    assert.match(count, /step\(\)/)
    withNoise = `import { step } from 'noise'\n${count}`
    await writeFile(countScript, withNoise)

    await writeDependencies(Object.fromEntries(PRODUCT_PACKAGES.map((name) => [name, fileDependency(name)])))
    const workbenchPackage = join(project, 'workbench', 'package.json')
    await writeFile(
      workbenchPackage,
      `${JSON.stringify({ ...(await readJson(workbenchPackage)), dependencies: { png: fileDependency('png') } }, null, 2)}\n`,
    )

    await install('the install')
    for (const name of PRODUCT_PACKAGES) {
      assert.ok(existsSync(join(product, 'node_modules', name)), name)
    }
    assert.ok(existsSync(join(project, 'workbench', 'node_modules', 'png')))
  })

  await t.test('step 2: the build holds the code of noise and its notice', { timeout: BUILD_STEP_MS }, async () => {
    const finished = await build('my-game')
    assert.equal(finished.code, 0, finished.lines.join('\n'))
    assert.deepEqual(builtLines(finished), [
      `wishem: product ${join(product, 'model')}`,
      `wishem: product scripts ${scripts}`,
      `wishem: views ${join(product, 'views', 'react')}`,
      'wishem: 4 component types, 1 entity',
      `wishem: build at ${join(project, 'build', 'my-game')}`,
      `wishem: archive at ${join(project, 'build', 'my-game.tar.gz')}`,
    ])
    const folder = join(project, 'build', 'my-game')
    const construct = await readFile(join(folder, 'construct.mjs'), 'utf8')
    assert.ok(construct.includes('noise-fixture-code'))
    assert.equal(construct.includes('png-fixture-code'), false)
    const notices = await readFile(join(folder, 'THIRD-PARTY-NOTICES.txt'), 'utf8')
    assert.match(notices, /noise 1\.0\.0/)
    // The scripts package has the dependency `fast-png`: each other `png` text is the package of the workbench.
    assert.equal(notices.replaceAll('fast-png', '').includes('png'), false)
    const tree = await treeOf(folder)
    assert.equal(
      tree.some((path) => path.split('/').includes('node_modules') || path.endsWith('.map')),
      false,
      tree.join('\n'),
    )
    archive = join(project, 'build', 'my-game.tar.gz')
  })

  await t.test('step 3: the extracted build runs with each Node.js', { timeout: RUN_STEP_MS }, async () => {
    const extracted = await tempFolder()
    const unpacked = await run('the extract', 'tar', ['-xzf', archive, '-C', extracted], EXTRACT_MS)
    assert.equal(unpacked.code, 0, unpacked.lines.join('\n'))
    const entries = await readdir(extracted)
    const root = entries.includes('run.mjs') ? extracted : join(extracted, entries[0] ?? '')
    assert.ok(existsSync(join(root, 'run.mjs')), entries.join(', '))

    for (const node of NODES) {
      const proc: Proc = start(node, ['run.mjs', '--port', '0'], root)
      const lineOf = (pattern: RegExp) => () =>
        proc.lines.map((line) => pattern.exec(line)).find((match) => match !== null)
      try {
        const page = await waitFor(
          `the page line (${node})`,
          lineOf(/^wishem: page at (http:\/\/127\.0\.0\.1:\d+\/)$/),
          START_MS,
        )
        const link = await waitFor(
          `the link line (${node})`,
          lineOf(/^wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)$/),
          START_MS,
        )
        assert.equal((await within('the page', fetch(page[1]), TICK_MS)).status, 200)

        const viewer = await within(
          'the link',
          openLink(await webSocketChannel(new WebSocket(link[1])), [
            { id: 'viewer', kind: 'output' },
            { id: 'driver', kind: 'input' },
          ]),
          TICK_MS,
        )
        links.push(viewer)
        const counts: number[] = []
        const note = () => {
          const value = Number(
            new RegExp(`"${COUNT_FIELD}":\\s*(\\d+)`).exec(JSON.stringify(viewer.ports.viewer.read().store))?.[1],
          )
          if (!Number.isNaN(value) && value !== counts.at(-1)) {
            counts.push(value)
          }
        }
        viewer.ports.viewer.subscribe(note)
        note()
        // A build with a page waits for the player: the link client starts the time.
        await viewer.ports.driver.submit({ type: 'time/set-running', payload: { running: true } })
        await waitFor(`the ticks (${node})`, () => (counts.length >= 4 ? true : undefined), TICK_MS)
        const steps = counts.slice(1).map((value, index) => value - (counts[index] ?? 0))
        assert.ok(
          steps.every((step) => step > 0 && step % 2 === 0) && steps.includes(2) && (counts[0] ?? 1) % 2 === 0,
          `${node}: ${counts.join(', ')}`,
        )
        viewer.close()

        const pid = proc.child.pid
        assert.ok(pid !== undefined)
        proc.kill('SIGINT')
        assert.equal(await within(`the stop (${node})`, proc.exit, STOP_MS), 0, proc.lines.join('\n'))
        await waitFor(`no process left (${node})`, groupGone(pid), STOP_MS)
      } catch (error) {
        throw new Error(`${node}\n${String(error)}\n${proc.lines.join('\n')}`, { cause: error })
      } finally {
        proc.kill('SIGKILL')
      }
    }
  })

  await t.test(
    'step 4: a package that imports the model as text stops the build',
    { timeout: BUILD_STEP_MS },
    async () => {
      const finished = await buildWithImport("import { leak } from 'leak'", 'leak', 'leak')
      assert.equal(finished.code, 1, finished.lines.join('\n'))
      assert.ok(
        finished.lines.includes(
          'wishem: the package leak 1.0.0 imports ../../../../../product/model/state.json?raw, which is not a file of a product package',
        ),
        finished.lines.join('\n'),
      )
      expectNoOutput('leak')
    },
  )

  await t.test(
    'step 5: a package that reads its own file at the load stops the build',
    { timeout: BUILD_STEP_MS },
    async () => {
      const finished = await buildWithImport("import { data } from 'selfread'", 'selfread', 'data')
      assert.equal(finished.code, 1, finished.lines.join('\n'))
      const line = finished.lines.find((text) =>
        text.startsWith('wishem: the package selfread 1.0.0 cannot run in the product construct: '),
      )
      assert.match(line ?? '', /ENOENT.*data\.txt/, finished.lines.join('\n'))
      expectNoOutput('selfread')
    },
  )

  await t.test(
    'step 6: a package with only the condition browser stops the build',
    { timeout: BUILD_STEP_MS },
    async () => {
      const finished = await buildWithImport("import x from 'browser-only'", 'browser-only', 'x')
      assert.equal(finished.code, 1, finished.lines.join('\n'))
      const reason = `No "exports" main defined in ${join(product, 'node_modules', 'browser-only', 'package.json')} imported from ${countScript}`
      // Node.js puts its error code before the reason.
      const [packageLine = '', checkLine = ''] = builtLines(finished).slice(-2)
      assert.ok(
        packageLine.startsWith('wishem: the package browser-only 1.0.0 cannot run in the product construct: ') &&
          packageLine.endsWith(reason),
        packageLine,
      )
      assert.ok(
        checkLine.startsWith(
          'wishem: the product scripts are not correct: Count.ts: the code file cannot be loaded: ',
        ) && checkLine.endsWith(reason),
        checkLine,
      )
      expectNoOutput('browser-only')
    },
  )

  await t.test('step 7: a package with a native addon stops the build', { timeout: BUILD_STEP_MS }, async () => {
    const finished = await buildWithImport("import nl from 'native-lazy'", 'native-lazy', 'nl')
    assert.equal(finished.code, 1, finished.lines.join('\n'))
    const line = finished.lines.find((text) =>
      text.startsWith('wishem: the package native-lazy 1.0.0 cannot run in the product construct: '),
    )
    assert.match(line ?? '', /PARSE_ERROR/, finished.lines.join('\n'))
    expectNoOutput('native-lazy')
  })

  await t.test('step 8: a package that throws at the load stops the build', { timeout: BUILD_STEP_MS }, async () => {
    const finished = await buildWithImport("import { ready } from 'throws-at-load'", 'throws-at-load', 'ready')
    assert.equal(finished.code, 1, finished.lines.join('\n'))
    const lines = builtLines(finished)
    const packageIndex = lines.findIndex(
      (text) =>
        text.startsWith('wishem: the package throws-at-load 1.0.0 cannot run in the product construct: ') &&
        text.includes('needs a browser window'),
    )
    assert.ok(packageIndex >= 0, finished.lines.join('\n'))
    assert.ok(
      (lines[packageIndex + 1] ?? '').startsWith('wishem: the product scripts are not correct: ') &&
        (lines[packageIndex + 1] ?? '').includes('needs a browser window'),
      finished.lines.join('\n'),
    )
    expectNoOutput('throws-at-load')
  })

  await t.test('step 9: a package that is not installed stops the build', { timeout: BUILD_STEP_MS }, async () => {
    const before = await readFile(productPackage, 'utf8')
    await writeDependencies({
      ...Object.fromEntries(PRODUCT_PACKAGES.map((name) => [name, fileDependency(name)])),
      late: fileDependency('late'),
    })
    try {
      const finished = await build('late')
      assert.equal(finished.code, 1, finished.lines.join('\n'))
      assert.ok(
        finished.lines.includes(
          'wishem: the package late of product/package.json is not installed. Start the workbench to install the packages, then build again.',
        ),
        finished.lines.join('\n'),
      )
      expectNoOutput('late')
    } finally {
      await writeFile(productPackage, before)
    }
  })

  await t.test('step 10: a link out of the project stops the build', { timeout: LINK_STEP_MS }, async () => {
    const before = await readFile(productPackage, 'utf8')
    await writeDependencies({
      ...Object.fromEntries(PRODUCT_PACKAGES.map((name) => [name, fileDependency(name)])),
      x: `link:${outside}`,
    })
    try {
      await install('the second install')
      const finished = await build('link')
      assert.equal(finished.code, 1, finished.lines.join('\n'))
      const line = finished.lines.find((text) => text.startsWith('wishem: the link '))
      assert.match(
        line ?? '',
        /^wishem: the link .*product\/node_modules\/x leads to .*, which is outside the project\. A build bundles no file outside the project\.$/,
        finished.lines.join('\n'),
      )
      expectNoOutput('link')
    } finally {
      await writeFile(productPackage, before)
      await rm(join(product, 'node_modules', 'x'), { force: true })
    }
  })
})
