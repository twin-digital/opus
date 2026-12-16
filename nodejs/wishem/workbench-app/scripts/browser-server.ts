// Runs a command (the test runner) with the pinned Playwright browser.
// Usage: node browser-server.ts <command> [args...]
//
// When the run can include `style-guide.spec.ts`, builds the style guide, copies the test build into the browser
// container, and serves it there.
// Copies `tests/fixtures/import/drop/` to `/srv/drop` of the container for the trusted drags of the import tests.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { runBrowserServer } from '@thrashplay/wishem-browser-server/browser-server'
import { usesStyleGuide, withoutSeparator } from './e2e-server-selection.ts'
import { prepareStyleGuide } from '../src/test/style-guide-build.ts'

const STATIC_PORT = 4173
const packageDir = dirname(import.meta.dirname)
const keyFile = join(packageDir, 'dist-style-guide', '.wishem-build-key')

// `pnpm test:ui -- <file>` gives a `--`, and Playwright ignores the filters after it.
process.argv = withoutSeparator(process.argv)

// Only `style-guide.spec.ts` uses the test build.
const styleGuide = usesStyleGuide(process.argv)

await runBrowserServer({
  packageDir,
  // The test build: the only input is style-guide.html. It is reused for a clean tree that it was built from.
  prepare: ({ fail }) => {
    if (!styleGuide) {
      return
    }
    const result = prepareStyleGuide({
      git: (args) => {
        const run = spawnSync('git', args, { cwd: packageDir, encoding: 'utf8' })
        return run.status === 0 ? run.stdout : undefined
      },
      readKey: () => {
        try {
          return readFileSync(keyFile, 'utf8')
        } catch {
          return undefined
        }
      },
      writeKey: (key) => {
        mkdirSync(dirname(keyFile), { recursive: true })
        writeFileSync(keyFile, key)
      },
      removeKey: () => {
        rmSync(keyFile, { force: true })
      },
      build: () =>
        spawnSync('pnpm', ['exec', 'vite', 'build', '--mode', 'style-guide'], { cwd: packageDir, stdio: 'inherit' })
          .status === 0,
      log: (line) => {
        console.log(line)
      },
    })
    if (result === 'failed') {
      fail('the test build failed.')
    }
  },
  afterStart: async ({ container, docker, fail, waitFor }) => {
    const dropped =
      docker(['exec', container, 'mkdir', '-p', '/srv/drop']) !== undefined &&
      docker(['cp', `${packageDir}/tests/fixtures/import/drop/.`, `${container}:/srv/drop`]) !== undefined
    if (!dropped) {
      fail('cannot copy the files of the drop tests into the browser container.')
    }
    if (!styleGuide) {
      return
    }

    const copied =
      docker(['exec', container, 'mkdir', '-p', '/srv/site']) !== undefined &&
      docker(['cp', `${packageDir}/dist-style-guide/.`, `${container}:/srv/site`]) !== undefined &&
      docker(['cp', join(packageDir, 'scripts', 'static-server.ts'), `${container}:/srv/static-server.ts`]) !==
        undefined
    if (!copied) {
      fail('cannot copy the test build into the browser container.')
    }

    const serving = docker(['exec', '-d', container, 'node', '/srv/static-server.ts', '/srv/site', String(STATIC_PORT)])
    if (serving === undefined) {
      fail('cannot start the static server in the browser container.')
    }
    await waitFor(
      'the static server',
      () => {
        const probe = `fetch('http://127.0.0.1:${STATIC_PORT}/style-guide.html').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))`
        return docker(['exec', container, 'node', '-e', probe]) !== undefined
      },
      'static-server.ts',
    )
  },
})
