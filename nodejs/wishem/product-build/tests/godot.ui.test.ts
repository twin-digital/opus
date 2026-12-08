// Steps 10 and 11 of the test guide: the build with the Godot pack runs in a container of the Godot image.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { createDockerCli, ensureImage } from '@thrashplay/wishem-renderer-godot'
import { runInGodotImage } from '../scripts/run-in-godot-image.ts'
import type { GodotImageRun } from '../scripts/run-in-godot-image.ts'
import { BLUE, buildSample, cleanup, tempFolder, waitFor, within } from './support.ts'

const BUILD_MS = 120_000
const WAIT_MS = 60_000
const DOCKER_DIR = join(import.meta.dirname, '..', '..', 'renderer-godot', 'docker')

// A first image build is outside each test limit. `ensureImage` limits it to 15 minutes.
before(() => {
  ensureImage(createDockerCli(), DOCKER_DIR, (line) => {
    console.log(line)
  })
})
after(cleanup)

const containersOf = (label: string) =>
  execFileSync('docker', ['ps', '-a', '--filter', `label=${label}`, '--format', '{{.Names}}'], {
    encoding: 'utf8',
  }).trim()

await test('the Godot build runs in the Godot image and draws the sample product', { timeout: 360_000 }, async () => {
  const label = `wishem-product-build-test=${randomBytes(4).toString('hex')}`
  let run: GodotImageRun | undefined
  try {
    // Step 10: the build with the Godot pack.
    const out = join(await tempFolder(), 'sample-godot')
    const built = await buildSample(out, 'godot', BUILD_MS)
    assert.equal(built.code, 0, built.stderr.join('\n'))
    assert.ok(built.lines.includes(`wishem: Godot pack at ${out}/godot/product.pck`), built.lines.join('\n'))
    assert.deepEqual((await readdir(out)).sort(), [
      'NOTICE.txt',
      'README.txt',
      'THIRD-PARTY-NOTICES.txt',
      'construct.mjs',
      'godot',
      'model',
      'product.json',
      'run.mjs',
    ])

    // Step 11: the run in the container.
    const lines: string[] = []
    run = runInGodotImage({
      archive: `${out}.tar.gz`,
      paused: true,
      label,
      log: (line) => lines.push(line),
    })
    await waitFor(
      'connected (link 1)',
      () => lines.find((line) => line.includes('wishem-godot: connected (link 1)')),
      WAIT_MS,
    )
    await waitFor(
      'the first picture',
      () => lines.find((line) => line === `wishem-godot: picture 1 seq 1 color ${BLUE}`),
      WAIT_MS,
    )
    assert.notEqual(containersOf(label), '', 'the container of the run exists')

    run.interrupt()
    assert.equal(await within('the stop', run.exited, WAIT_MS), 0, lines.slice(-5).join('\n'))
    await run.close()
    assert.equal(containersOf(label), '', 'no container of the run remains')
  } finally {
    await run?.close()
    execFileSync('sh', ['-c', 'docker ps -aq --filter "label=$0" | xargs -r docker rm --force', label])
  }
})
