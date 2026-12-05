// Steps 10 and 11 of the test guide of the change 544-distribute-workbench: a product build from the installed workbench.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { cleanup, installWorkbench, REPO, run, start, tempFolder, waitFor, within } from './support.ts'

// Measured: the writer 0.65 s locally and 4.5 s with a CPU load of 5 times, the install 40 s in CI, a build 0.5 s, the start of a build 1 s.
// The sum of the limits is 310 s: writer, install, `wishem new`, the empty build, and 100 s in the test of steps 10 and 11. The test limit is 320 s.
const WRITE_MS = 60_000
const INSTALL_MS = 120_000
const COMMAND_MS = 15_000
const BUILD_MS = 15_000
const START_MS = 20_000
const POLL_MS = 15_000

const SAMPLE = join(REPO, 'nodejs', 'wishem', 'sample-product')
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'

interface Port {
  read(): Record<string, unknown>
  submit(input: { type: string; payload: unknown }): Promise<unknown>
}
interface Link {
  ports: Record<string, Port>
  close(): void
}
interface Hub {
  openLink(channel: unknown, ports: { id: string; kind: string }[]): Promise<Link>
  webSocketChannel(socket: WebSocket): Promise<unknown>
}

after(cleanup)

const addSample = async (project: string) => {
  const product = join(project, 'product')
  for (const file of await readdir(join(SAMPLE, 'model', 'definitions'))) {
    await cp(join(SAMPLE, 'model', 'definitions', file), join(product, 'model', 'definitions', file))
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
  await mkdir(join(product, 'scripts'), { recursive: true })
  for (const suffix of ['ts', 'script.json', 'script.gen.ts']) {
    await cp(join(SAMPLE, 'scripts', `Count.${suffix}`), join(product, 'scripts', `Count.${suffix}`))
  }
}

const BUILD_ARGS = ['build', '--product', 'product/model', '--product-scripts', 'product/scripts']

await test('a product build from the installed workbench', { timeout: 320_000 }, async (t) => {
  const { root, wishem, work } = await installWorkbench(t, WRITE_MS, INSTALL_MS)

  await run('wishem new', wishem, ['new', 'my-game'], COMMAND_MS, work)
  const project = join(work, 'my-game')

  await t.test('the empty product of a new project has no view to build', { timeout: 30_000 }, async () => {
    const empty = await run(
      'wishem build',
      wishem,
      [...BUILD_ARGS, '--product-views', 'product/views/react', '--name', 'empty', '--out', 'build/empty'],
      BUILD_MS,
      project,
    )
    assert.equal(empty.code, 1)
    assert.match(empty.lines.at(-1) ?? '', /holds no React view/)
    assert.equal(existsSync(join(project, 'build')), false)
  })

  await addSample(project)

  await t.test('steps 10 and 11: the build, its notices, and its run', { timeout: 120_000 }, async () => {
    const out = join(project, 'build', 'my-game')
    const built = await run(
      'wishem build',
      wishem,
      [...BUILD_ARGS, '--product-views', 'product/views/react', '--name', 'my-game', '--out', 'build/my-game'],
      BUILD_MS,
      project,
    )
    assert.equal(built.code, 0, built.lines.join('\n'))
    assert.deepEqual(built.lines.slice(-2), [`wishem: build at ${out}`, `wishem: archive at ${out}.tar.gz`])

    assert.equal(existsSync(join(out, 'run.mjs')), true, 'the build holds run.mjs')
    assert.equal(existsSync(join(out, 'construct.mjs')), true, 'the build holds construct.mjs')

    const notices = await readFile(join(out, 'THIRD-PARTY-NOTICES.txt'), 'utf8')
    for (const name of ['react', 'react-dom', 'ws']) {
      assert.match(notices, new RegExp(`^${name} \\d+\\.\\d+\\.\\d+$`, 'm'), `${name} is not in the notices`)
    }
    assert.equal(notices.includes('@thrashplay/wishem-'), false)
    assert.match(await readFile(join(out, 'NOTICE.txt'), 'utf8'), /All rights reserved\./)

    // Step 11: the extracted build runs outside the repository and its count goes up.
    const extract = await tempFolder()
    const unpacked = await run('tar', 'tar', ['-xzf', `${out}.tar.gz`, '-C', extract], COMMAND_MS)
    assert.equal(unpacked.code, 0, unpacked.lines.join('\n'))
    const running = start(process.execPath, ['run.mjs', '--port', '0'], join(extract, 'my-game'))
    const found = await waitFor(
      'the link line',
      () => running.lines.find((line) => line.startsWith('wishem: link at ')),
      START_MS,
    )
    const address = found.slice('wishem: link at '.length)
    assert.ok(running.lines.some((line) => /^wishem: page at http:\/\/127\.0\.0\.1:\d+\/$/.test(line)))

    const hubUrl = pathToFileURL(join(root, 'node_modules', '@thrashplay', 'wishem-hub', 'dist', 'index.js')).href
    const hub = (await import(hubUrl)) as Hub
    const socket = new WebSocket(address)
    const link = await hub.openLink(await hub.webSocketChannel(socket), [{ id: 'guide-run', kind: 'input' }])
    try {
      const port = Object.values(link.ports)[0]
      // A build with a page waits for the player: the link client starts the time.
      await port.submit({ type: 'time/set-running', payload: { running: true } })
      const countOf = () => Number(new RegExp(`"${COUNT_FIELD}":(\\d+)`).exec(JSON.stringify(port.read()))?.[1])
      const modelCount = Number(
        new RegExp(`"${COUNT_FIELD}":\\s*(\\d+)`).exec(
          await readFile(join(SAMPLE, 'model', 'state.json'), 'utf8'),
        )?.[1],
      )
      assert.ok(!Number.isNaN(modelCount))
      // The script Count runs with the permission model: the count differs from the count of the model.
      const first = await waitFor(
        'a count that the script changed',
        () => (Number.isNaN(countOf()) || countOf() === modelCount ? undefined : countOf()),
        POLL_MS,
      )
      await waitFor('a higher count', () => (countOf() > first ? true : undefined), POLL_MS)
    } finally {
      link.close()
      socket.close()
    }
    running.kill('SIGINT')
    assert.equal(await within('the stop', running.exit, START_MS), 0, running.lines.join('\n'))
  })
})
