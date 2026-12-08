// Steps 1, 2, 3, 5, 6, 7, 8, 9, and 12 of the test guide of the change 543-distribute-product.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import {
  addresses,
  buildSample,
  BLUE,
  cleanup,
  extract,
  EDIT_COLOR,
  openClient,
  RED,
  sleep,
  start,
  tempFolder,
  waitFor,
  within,
} from './support.ts'
import type { Client } from './support.ts'

const BUILD_MS = 90_000
const WAIT_MS = 20_000
const COLOR_ID = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const PLAYER_LINE = 'wishem: the game waits for Start on the page'
const PAUSED_LINE = 'wishem: the time of the product starts paused'
const NO_TICK_MS = 1500

after(cleanup)

const hashOf = async (file: string) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex')

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

await test('the build and the run of the sample product', { timeout: 600_000 }, async () => {
  const clients: Client[] = []
  try {
    const out = join(await tempFolder(), 'sample-product')

    // Step 1: the build.
    const built = await buildSample(out, 'page', BUILD_MS)
    assert.equal(built.code, 0, built.stderr.join('\n'))
    assert.deepEqual(built.lines, [
      `wishem: product ${join(import.meta.dirname, '..', '..', 'sample-product', 'model')}`,
      `wishem: product scripts ${join(import.meta.dirname, '..', '..', 'sample-product', 'scripts')}`,
      `wishem: views ${join(import.meta.dirname, '..', '..', 'sample-product', 'views', 'react')}`,
      'wishem: 4 component types, 1 entity',
      `wishem: build at ${out}`,
      `wishem: archive at ${out}.tar.gz`,
    ])
    assert.deepEqual((await readdir(out)).sort(), [
      'NOTICE.txt',
      'README.txt',
      'THIRD-PARTY-NOTICES.txt',
      'construct.mjs',
      'model',
      'page',
      'product.json',
      'run.mjs',
    ])

    // Step 2: a second build with the same output refuses and changes nothing.
    const before = await hashOf(join(out, 'run.mjs'))
    const again = await buildSample(out, 'page', BUILD_MS)
    assert.equal(again.code, 1)
    assert.deepEqual(again.stderr, [
      `wishem: ${out}.tar.gz exists. Add --replace to replace an earlier build, or select another --out.`,
    ])
    assert.equal(await hashOf(join(out, 'run.mjs')), before, 'run.mjs does not change')
    assert.deepEqual((await readdir(out)).sort().length, 8)

    // Step 3: the archive, extracted outside the repository, runs.
    const run = await tempFolder()
    extract(`${out}.tar.gz`, run)
    assert.deepEqual(await readdir(run), ['sample-product'])
    for (let folder = run; dirname(folder) !== folder; folder = dirname(folder)) {
      assert.equal(existsSync(join(folder, 'node_modules')), false, `no node_modules in ${folder}`)
    }
    const root = join(run, 'sample-product')
    const first = start(process.execPath, ['run.mjs', '--port', '0'], root)
    const found = await waitFor('the link line', () => addresses(first.lines), WAIT_MS)
    assert.equal(first.lines.length, 5, first.lines.join('\n'))
    assert.deepEqual(first.lines.slice(0, 3), [
      'wishem: product sample-product',
      'wishem: 4 component types, 1 entity',
      PLAYER_LINE,
    ])
    assert.match(first.lines[3], /^wishem: page at /)
    const port = new URL(found.link).port
    assert.equal(new URL(found.page).port, port, 'the page and the link have one port')

    // The page: static files, and no hub in the page bundle.
    const index = await within('the page', fetch(found.page), WAIT_MS)
    assert.equal(index.status, 200)
    const assets = await readdir(join(root, 'page', 'assets'))
    const script = assets.find((name) => name.endsWith('.js'))
    assert.notEqual(script, undefined, 'the page has a script')
    const pageBundle = await readFile(join(root, 'page', 'assets', script ?? ''), 'utf8')
    const processBundle = await readFile(join(root, 'run.mjs'), 'utf8')
    const constructBundle = await readFile(join(root, 'construct.mjs'), 'utf8')
    assert.equal(processBundle.includes('hub/src/hub.ts'), false, 'run.mjs holds no hub module')
    assert.equal(processBundle.includes('time/advance'), false, 'run.mjs holds no script')
    assert.equal(constructBundle.includes('hub/src/hub.ts'), true, 'construct.mjs holds the hub module')
    assert.equal(constructBundle.includes('time/advance'), true, 'construct.mjs holds the scripts')
    assert.equal(pageBundle.includes('hub/src/hub.ts'), false, 'the page bundle holds no hub module')
    assert.equal(constructBundle.includes('is reserved for the hub.'), true, 'construct.mjs holds the hub code')
    assert.equal(pageBundle.includes('is reserved for the hub.'), false, 'the page bundle holds no hub code')

    // Step 5: a second process on the same port.
    const second = start(process.execPath, ['run.mjs', '--port', port], root)
    assert.equal(await within('the second process', second.exit, WAIT_MS), 1)
    assert.deepEqual(second.stderr, [`wishem: port ${port} is in use`])

    // Step 6: the pictures, then the stop.
    const client = await within('the link client', openClient(found.link), WAIT_MS)
    clients.push(client)
    const picture = await waitFor('the first picture', () => client.picture(), WAIT_MS)
    assert.match(picture.color, /^#[0-9a-f]{6}$/)
    // A build with a page waits for the player: with no input, no tick comes.
    await sleep(NO_TICK_MS)
    assert.equal(client.picture().ticks, 0)
    const paused = start(process.execPath, ['run.mjs', '--port', '0', '--paused'], root)
    const pausedLink = await waitFor('the paused link line', () => addresses(paused.lines), WAIT_MS)
    assert.deepEqual(paused.lines.slice(2, 4), [PAUSED_LINE, PLAYER_LINE])
    const pausedClient = await within('the link client', openClient(pausedLink.link), WAIT_MS)
    clients.push(pausedClient)
    assert.deepEqual(
      { color: pausedClient.picture().color, count: pausedClient.picture().count },
      { color: BLUE, count: 0 },
    )
    assert.equal(await pausedClient.advance(500), true)
    assert.deepEqual(
      { color: pausedClient.picture().color, count: pausedClient.picture().count },
      { color: RED, count: 1 },
    )
    pausedClient.close()
    paused.kill('SIGINT')
    assert.equal(await within('the paused process stops', paused.exit, WAIT_MS), 0)

    clients.forEach((c) => {
      c.close()
    })
    clients.length = 0
    const pid = first.child.pid ?? 0
    first.kill('SIGINT')
    assert.equal(await within('the stop', first.exit, WAIT_MS), 0)
    assert.equal(alive(pid), false, 'the process is gone')
    await assert.rejects(within('the link', openClient(found.link), 5000), 'the port is closed')

    // Step 7: an edited state.json, a start on the same port, and a picture that stays.
    const statePath = join(root, 'model', 'state.json')
    const state = JSON.parse(await readFile(statePath, 'utf8')) as {
      entities: { components: { fields: Record<string, unknown> }[] }[]
    }
    for (const { fields } of state.entities[0].components) {
      if (COLOR_ID in fields) {
        fields[COLOR_ID] = EDIT_COLOR
      }
    }
    await writeFile(statePath, JSON.stringify(state))
    const edited = start(process.execPath, ['run.mjs', '--port', port, '--paused'], root)
    await waitFor('the line of the paused time', () => edited.lines.find((l) => l === PAUSED_LINE), WAIT_MS)
    const editedLink = await waitFor('the link line', () => addresses(edited.lines), WAIT_MS)
    assert.equal(new URL(editedLink.link).port, port, 'the same port')
    const editedClient = await within('the link client', openClient(editedLink.link), WAIT_MS)
    clients.push(editedClient)
    assert.deepEqual(
      { color: editedClient.picture().color, count: editedClient.picture().count },
      { color: EDIT_COLOR, count: 0 },
    )
    // The input is ordered after each tick that the product made before it: one tick in total means no tick ran alone.
    assert.equal(await editedClient.advance(500), true)
    assert.deepEqual(
      { count: editedClient.picture().count, ticks: editedClient.picture().ticks },
      { count: 1, ticks: 1 },
    )
    editedClient.close()
    clients.length = 0
    edited.kill('SIGINT')
    assert.equal(await within('the edited process stops', edited.exit, WAIT_MS), 0)

    // Step 8: a state.json that is not JSON.
    const good = await readFile(statePath, 'utf8')
    await writeFile(statePath, '{')
    const broken = start(process.execPath, ['run.mjs', '--port', '0'], root)
    assert.equal(await within('the broken start', broken.exit, WAIT_MS), 1)
    assert.ok(
      broken.stderr.some((line) => line.includes('state.json')),
      broken.stderr.join('\n'),
    )
    await writeFile(statePath, good)

    // Step 9: the notices.
    const notice = await readFile(join(root, 'NOTICE.txt'), 'utf8')
    assert.ok(notice.includes('All rights reserved.'))
    const third = await readFile(join(root, 'THIRD-PARTY-NOTICES.txt'), 'utf8')
    const sections = third.split(/^-{60}$/m).map((section) => section.trim())
    for (const name of ['react', 'react-dom', 'scheduler', 'ws']) {
      const section = sections.find((text) => new RegExp(`^${name} \\d+\\.\\d+\\.\\d+`).test(text))
      assert.notEqual(section, undefined, `names ${name}`)
      assert.ok(section?.includes('Permission is hereby granted'), `${name} holds its licence text`)
    }

    // Step 12: this build has no Godot application.
    const noGodot = start(process.execPath, ['run.mjs', '--godot', 'godot'], root)
    assert.equal(await within('the run with --godot', noGodot.exit, WAIT_MS), 2)
    assert.ok(noGodot.stderr.includes('wishem: this build has no Godot application'), noGodot.stderr.join('\n'))
  } finally {
    clients.forEach((c) => {
      c.close()
    })
  }
})
