import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import type { ProductConstruct } from '@thrashplay/wishem-construct-manager/node'
import { createDockerCli, ensureImage } from '../src/runner/docker.ts'
import { exportGodotPack, packLabel } from '../src/runner/export-pack.ts'
import { startRelay } from '../src/runner/relay.ts'
import { startSampleConstruct } from './sample-construct.ts'

const OUT_DIR = join(import.meta.dirname, '..', '.out', 'pack')
const PACK = join(OUT_DIR, 'product.pck')
const VIEWS = join(import.meta.dirname, '..', 'godot', 'views')
const DOCKER_DIR = join(import.meta.dirname, '..', 'docker')
const WAIT_MS = 60_000
const EXPORT_MS = 90_000
// Greater than EXPORT_MS + WAIT_MS + the 30 s limit of each of the Docker commands.
const TEST_MS = 400_000
const PICTURE = 'wishem-godot: picture 1 seq 1 color #1d4ed8'

// eslint-disable-next-line wishem/no-fixed-wait -- the retry interval of a poll with a time limit (node:test has no waitFor)
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const containersOf = (label: string): string =>
  execFileSync('docker', ['ps', '-a', '--filter', `label=${label}`, '--format', '{{.Names}}'], {
    encoding: 'utf8',
  }).trim()

await test('a pack of the Godot application draws the construct and writes no file', { timeout: TEST_MS }, async () => {
  const docker = createDockerCli()
  const lines: string[] = []
  const label = 'wishem-godot-packtest=1'
  const container = `wishem-godot-packtest-${String(process.pid)}`
  let construct: ProductConstruct | undefined
  let relay: ReturnType<typeof startRelay> | undefined
  let child: ReturnType<typeof docker.spawn> | undefined
  try {
    // Step 1: the pack.
    rmSync(OUT_DIR, { recursive: true, force: true })
    mkdirSync(OUT_DIR, { recursive: true })
    await exportGodotPack({ viewsDir: VIEWS, outFile: PACK, limitMs: EXPORT_MS, log: (line) => lines.push(line) })
    const bytes = readFileSync(PACK).toString('latin1')
    assert.equal(bytes.includes('res://main.gd'), true, 'the pack holds the application')
    assert.equal(bytes.includes('res://views/ClearColor'), true, 'the pack holds the views')
    assert.equal(bytes.includes('res://tests/'), false, 'the pack holds no test')
    assert.equal(containersOf(packLabel(PACK)), '', 'no export container remains')

    // Step 2: run the pack with no --shots, through the relay.
    construct = await startSampleConstruct({ paused: true })
    const hubPort = Number(new URL(construct.linkUrl).port)
    const tag = ensureImage(docker, DOCKER_DIR, (line) => lines.push(line))
    const created = docker.run([
      'create',
      '--name',
      container,
      '--label',
      label,
      tag,
      'sh',
      '-c',
      '"$@"',
      'sh',
      'xvfb-run',
      '-a',
      '-s',
      '-screen 0 640x360x24',
      'godot',
      '--audio-driver',
      'Dummy',
      '--rendering-driver',
      'opengl3',
      '--resolution',
      '640x360',
      '--main-pack',
      '/srv/product.pck',
      '--',
      '--link',
      `ws://127.0.0.1:${String(hubPort)}/link`,
    ])
    assert.notEqual(created, undefined, 'the container is created')
    assert.notEqual(docker.run(['cp', PACK, `${container}:/srv/product.pck`]), undefined, 'the pack is copied')
    child = docker.spawn(['start', '--attach', container])
    for (const input of [child.stdout, child.stderr]) {
      createInterface({ input }).on('line', (line) => lines.push(line))
    }
    relay = startRelay({
      hubPort,
      spawnInner: () => docker.spawn(['exec', '-i', container, 'node', '/srv/relay.mjs', String(hubPort)]),
    })

    // Step 3: the picture line.
    const deadline = Date.now() + WAIT_MS
    while (!lines.includes(PICTURE)) {
      assert.equal(Date.now() < deadline, true, `Timeout while waiting for: ${PICTURE}\n${lines.join('\n')}`)
      await sleep(50)
    }
    assert.equal(
      lines.some((line) => line.startsWith('wishem-godot: shot ')),
      false,
      'no shot line',
    )
    const files = docker.run([
      'exec',
      container,
      'sh',
      '-c',
      'find /out /srv /tmp /root -name "*.png" -newer /srv/product.pck 2>/dev/null',
    ])
    assert.equal((files ?? '').trim(), '', 'no PNG file')
  } finally {
    await relay?.close()
    child?.kill()
    docker.run(['rm', '--force', container])
    await construct?.close()
  }
  assert.equal(containersOf(label), '', 'no container remains')
})
