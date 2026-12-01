// Step 12 of the test guide of the change 544-distribute-workbench: a Godot build from the installed workbench.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cp, mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { cleanup, installWorkbench, REPO, run } from './support.ts'

// Measured: the writer 0.65 s locally and 4.5 s with a CPU load of 5 times, the install 40 s in CI, the build with the Godot image 8 s (the first image build is longer).
// The sum of the limits is 315 s: writer, install, `wishem new`, and the build. The test limit is 330 s.
const WRITE_MS = 60_000
const INSTALL_MS = 120_000
const COMMAND_MS = 15_000
const BUILD_MS = 120_000

const dockerRuns = spawnSync('docker', ['info'], { stdio: 'ignore' }).status === 0
const DOCKER_MESSAGE = 'Docker does not run: `docker info` failed'
const dockerRequired = !dockerRuns && (process.env.CI ?? '') !== ''
const GODOT_VIEWS = join(REPO, 'nodejs', 'wishem', 'renderer-godot', 'godot', 'views')

after(cleanup)

const containersOf = (label: string) =>
  execFileSync('docker', ['ps', '-a', '-q', '--filter', `label=${label}`], { encoding: 'utf8' })
    .split('\n')
    .filter((id) => id !== '')

await test(
  'the Godot build of the installed workbench',
  { skip: dockerRuns || dockerRequired ? false : DOCKER_MESSAGE, timeout: 330_000 },
  async (t) => {
    if (dockerRequired) {
      throw new Error(`${DOCKER_MESSAGE}. CI requires Docker for this test.`)
    }
    const { root, wishem, work } = await installWorkbench(t, WRITE_MS, INSTALL_MS)
    await run('wishem new', wishem, ['new', 'my-game'], COMMAND_MS, work)
    const project = join(work, 'my-game')
    await mkdir(join(project, 'product', 'views', 'godot'), { recursive: true })
    await cp(GODOT_VIEWS, join(project, 'product', 'views', 'godot'), { recursive: true })

    const out = join(project, 'build', 'my-game-godot')
    const url = pathToFileURL(
      join(root, 'node_modules', '@thrashplay', 'wishem-renderer-godot', 'dist', 'index.js'),
    ).href
    const { packLabel } = (await import(url)) as { packLabel(outFile: string): string }
    const label = packLabel(join(out, 'godot', 'product.pck'))
    try {
      const built = await run(
        'wishem build',
        wishem,
        [
          'build',
          '--product',
          'product/model',
          '--product-scripts',
          'product/scripts',
          '--godot-views',
          'product/views/godot',
          '--name',
          'my-game-godot',
          '--out',
          'build/my-game-godot',
        ],
        BUILD_MS,
        project,
      )
      assert.equal(built.code, 0, built.lines.join('\n'))
      assert.ok(
        built.lines.includes(`wishem: Godot pack at ${join(out, 'godot', 'product.pck')}`),
        built.lines.join('\n'),
      )
      assert.ok((await stat(join(out, 'godot', 'product.pck'))).size > 0)
      assert.ok((await stat(join(out, 'run.mjs'))).size > 0, 'the build holds run.mjs')
      assert.ok((await stat(join(out, 'construct.mjs'))).size > 0, 'the build holds construct.mjs')
      assert.deepEqual(containersOf(label), [], 'a container of the run remains')
    } finally {
      const ids = containersOf(label)
      if (ids.length > 0) {
        execFileSync('docker', ['rm', '--force', ...ids])
      }
    }
  },
)
