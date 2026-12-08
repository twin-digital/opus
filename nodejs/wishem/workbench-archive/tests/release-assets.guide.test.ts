// Steps 4, 6, 7, and 8 of the test guide of the change 550-release-workflow: the release-assets script and its two files.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'
import { USAGE } from '../src/launcher/usage.ts'
import { cleanup, PACKAGE, RELEASE_ASSETS_MS, run, start, tempFolder, waitFor, within } from './support.ts'

// Each limit is at least 3 times the measured time.
// The sum of the limits is 500 s: the script, 2 listings, the page line, 2 fetches, the stop, the install, and the launcher.
const LIST_MS = 10_000
const PAGE_LINE_MS = 15_000
const FETCH_MS = 5_000
const STOP_MS = 10_000
const INSTALL_MS = 120_000
const LAUNCHER_MS = 10_000

const ASSETS = join(PACKAGE, '.release-assets')
const { version } = JSON.parse(await readFile(join(PACKAGE, 'package.json'), 'utf8')) as { version: string }
const ARCHIVE = `wishem-workbench-${version}.tgz`
const PATH = `/twin-digital/opus/releases/download/%40thrashplay%2Fwishem%40${version}/${ARCHIVE}`

let server: Server | undefined

// The parent test holds the two tests, so that its t.after runs after both.
// eslint-disable-next-line wishem/limits-fit-timeout -- each subtest timeout holds the waits of its subtest
await test('the release-assets script and its files', { timeout: 550_000 }, async (t) => {
  t.after(async () => {
    await cleanup()
    if (server?.listening === true) {
      server.closeAllConnections()
      await new Promise((resolve) => server?.close(resolve))
    }
    await rm(ASSETS, { recursive: true, force: true })
  })

  await t.test(
    'the release-assets script writes the archive and the sample product build',
    { timeout: 380_000 },
    async () => {
      // Files of an earlier run.
      await mkdir(join(ASSETS, 'folder'), { recursive: true })
      await writeFile(join(ASSETS, 'stale.tgz'), 'old')
      const tmp = await tempFolder()
      const ran = await run('the script', process.execPath, ['scripts/release-assets.ts'], RELEASE_ASSETS_MS, PACKAGE, {
        TMPDIR: tmp,
      })
      assert.equal(ran.code, 0, ran.lines.join('\n'))
      assert.equal(
        ran.lines.at(-1),
        `wishem: release assets at ${ASSETS}: ${ARCHIVE}, sample-product.tar.gz`,
        ran.lines.join('\n'),
      )
      assert.deepEqual(await readdir(tmp), [])
      const entries = (await readdir(ASSETS, { withFileTypes: true })).map((entry) => [entry.name, entry.isFile()])
      assert.deepEqual(
        entries.sort(),
        [
          [ARCHIVE, true],
          ['sample-product.tar.gz', true],
        ].sort(),
      )

      const listing = await run('the listing', 'tar', ['-tzf', join(ASSETS, ARCHIVE)], LIST_MS)
      assert.equal(listing.code, 0, listing.lines.join('\n'))
      for (const name of ['AppBar.ts', 'AppBar.script.json', 'AppBar.script.gen.ts']) {
        const file = `wishem-workbench-${version}/node_modules/@thrashplay/wishem-workbench/scripts/${name}`
        assert.ok(listing.lines.includes(file), `${file} is not in the archive`)
      }

      const extract = await tempFolder()
      const unpacked = await run(
        'the extract',
        'tar',
        ['-xzf', join(ASSETS, 'sample-product.tar.gz'), '-C', extract],
        LIST_MS,
      )
      assert.equal(unpacked.code, 0, unpacked.lines.join('\n'))
      const build = join(extract, 'sample-product')
      for (const file of ['run.mjs', 'page/index.html', 'NOTICE.txt', 'THIRD-PARTY-NOTICES.txt']) {
        assert.equal(existsSync(join(build, file)), true, `${file} is not in the build`)
      }
      assert.equal(existsSync(join(build, 'godot')), false, 'the build holds a Godot pack')

      const running = start(process.execPath, ['run.mjs', '--port', '0'], build)
      const address = await waitFor(
        'the page line',
        () =>
          running.lines
            .map((line) => /^wishem: page at (http:\/\/127\.0\.0\.1:\d+\/)$/.exec(line)?.[1])
            .find((found) => found !== undefined),
        PAGE_LINE_MS,
      )
      const response = await within('the fetch', fetch(address), FETCH_MS)
      assert.equal(response.status, 200)
      assert.match(await within('the body', response.text(), FETCH_MS), /<html/i)
      running.kill('SIGTERM')
      assert.equal(await within('the stop', running.exit, STOP_MS), 0, running.lines.join('\n'))
    },
  )

  await t.test('npm installs the archive from the path of the release URL', { timeout: 150_000 }, async () => {
    const archive = await readFile(join(ASSETS, ARCHIVE))
    const paths: string[] = []
    server = createServer((request, response) => {
      paths.push(request.url ?? '')
      if (request.url === PATH) {
        response.writeHead(200, { 'content-type': 'application/gzip', 'content-length': archive.length })
        response.end(archive)
      } else {
        response.writeHead(404)
        response.end()
      }
    })
    const listening = server
    await new Promise<void>((resolve) => listening.listen(0, '127.0.0.1', resolve))
    const { port } = listening.address() as AddressInfo

    const prefix = await tempFolder()
    const work = await tempFolder()
    const install = await run(
      'the install',
      'npm',
      ['install', '--global', '--prefix', prefix, `http://127.0.0.1:${port}${PATH}`],
      INSTALL_MS,
      work,
    )
    assert.equal(install.code, 0, install.lines.join('\n'))
    assert.ok(paths.includes(PATH), `the server got: ${paths.join(', ')}`)

    const launched = await run('the launcher', join(prefix, 'bin', 'wishem'), [], LAUNCHER_MS, work)
    assert.equal(launched.code, 2)
    assert.deepEqual(launched.lines, USAGE.split('\n'))
  })
})
