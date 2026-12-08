// Step 12 of the test guide of the change 544-distribute-workbench: a Godot build from the installed workbench.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cp, mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import type * as RendererGodot from '@thrashplay/wishem-renderer-godot'
import { cleanup, installWorkbench, REPO, run } from './support.ts'
import type { Installed } from './support.ts'

// Measured: the install 40 s in CI, the build 8 s.
// The sum of the limits of the test is 135 s: `wishem new` and the build. The test limit is 150 s.
const INSTALL_MS = 120_000
const COMMAND_MS = 15_000
const BUILD_MS = 120_000

const dockerRuns = spawnSync('docker', ['info'], { stdio: 'ignore' }).status === 0
const DOCKER_MESSAGE = 'Docker does not run: `docker info` failed'
const dockerRequired = !dockerRuns && (process.env.CI ?? '') !== ''
const GODOT_VIEWS = join(REPO, 'nodejs', 'wishem', 'renderer-godot', 'godot', 'views')

let installed: (Installed & { renderer: typeof RendererGodot }) | undefined

// The install and a first image build are outside the test limit. `ensureImage` limits the image build to 15 minutes.
before(async () => {
  if (!dockerRuns) {
    return
  }
  const workbench = await installWorkbench({ diagnostic: console.log }, INSTALL_MS)
  const folder = join(workbench.root, 'node_modules', '@thrashplay', 'wishem-renderer-godot')
  const url = pathToFileURL(join(folder, 'dist', 'index.js')).href
  const renderer = (await import(url)) as typeof RendererGodot
  renderer.ensureImage(renderer.createDockerCli(), join(folder, 'docker'), (line) => {
    console.log(line)
  })
  installed = { ...workbench, renderer }
})
after(cleanup)

const containersOf = (label: string) =>
  execFileSync('docker', ['ps', '-a', '-q', '--filter', `label=${label}`], { encoding: 'utf8' })
    .split('\n')
    .filter((id) => id !== '')

await test(
  'the Godot build of the installed workbench',
  { skip: dockerRuns || dockerRequired ? false : DOCKER_MESSAGE, timeout: 150_000 },
  async () => {
    if (dockerRequired) {
      throw new Error(`${DOCKER_MESSAGE}. CI requires Docker for this test.`)
    }
    assert.ok(installed, 'the hook installed no workbench')
    const { renderer, wishem, work } = installed
    await run('wishem new', wishem, ['new', 'my-game'], COMMAND_MS, work)
    const project = join(work, 'my-game')
    await mkdir(join(project, 'product', 'views', 'godot'), { recursive: true })
    await cp(GODOT_VIEWS, join(project, 'product', 'views', 'godot'), { recursive: true })

    const out = join(project, 'build', 'my-game-godot')
    const label = renderer.packLabel(join(out, 'godot', 'product.pck'))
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
