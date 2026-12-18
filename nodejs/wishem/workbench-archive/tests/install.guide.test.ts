// Steps 2, 3, and 15 of the test guide of the change 544-distribute-workbench, and the launcher of the installed workbench.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import {
  cleanup,
  launcherEnv,
  PACKAGE,
  REPO,
  run,
  start,
  tempFolder,
  waitFor,
  within,
  writeArchive,
} from './support.ts'

// Measured: the install 40 s in CI, the launcher 0.3 s, the start of a construct 2 s.
// The sum of the limits is 1120 s: 3 writers, 3 quick commands, the install, the removal, 3 launcher runs, 2 construct waits. The test limit is 1130 s.
const QUICK_MS = 15_000
const INSTALL_MS = 120_000
const REMOVE_MS = 60_000
const LAUNCHER_MS = 15_000
const START_MS = 20_000
const VERSION = '0.1.0-test'
const NAME = `wishem-workbench-${VERSION}`

after(cleanup)

const gitStatus = async () => (await run('git status', 'git', ['status', '--short'], QUICK_MS, REPO)).lines.join('\n')

await test('the archive, the install, the launcher, and the removal', { timeout: 1_130_000 }, async (t) => {
  const out = await tempFolder()
  const prefix = await tempFolder()
  const archive = join(out, `${NAME}.tgz`)
  const root = join(prefix, 'lib', 'node_modules', '@thrashplay', 'wishem')
  const wishem = join(prefix, 'bin', 'wishem')

  // Step 2: the writer.
  const before = await gitStatus()
  const written = await writeArchive(t, 'the writer', ['--version', VERSION, '--out', out])
  assert.equal(written.code, 0, written.lines.join('\n'))
  assert.deepEqual(written.lines, [`wishem: archive at ${archive}`])
  assert.equal(await gitStatus(), before, 'the writer changed the checkout')

  const listing = (await run('the listing', 'tar', ['-tzf', archive], QUICK_MS)).lines
  assert.deepEqual(
    listing.filter((line) => /\.test\.(?:d\.)?[cm]?[jt]sx?(?:\.map)?$/.test(line)),
    [],
  )
  assert.deepEqual(
    listing.filter((line) => /\/node_modules\/(react|vite)\//.test(line)),
    [],
  )
  for (const file of ['package.json', 'NOTICE.txt', 'GUIDE.md']) {
    assert.ok(listing.includes(`${NAME}/${file}`), `${file} is not in the archive`)
  }
  for (const name of ['wishem-command', 'wishem-workbench-app', 'wishem-product-build', 'wishem-hub']) {
    assert.ok(
      listing.some((line) => line.startsWith(`${NAME}/node_modules/@thrashplay/${name}/package.json`)),
      `${name} is not in the archive`,
    )
  }

  const packageFiles = [
    '@thrashplay/wishem-hub/src/index.ts',
    '@thrashplay/wishem-product-build/src/run/main.ts',
    '@thrashplay/wishem-workbench/model/state.json',
    '@thrashplay/wishem-workbench-app/src/main.tsx',
    '@thrashplay/wishem-workbench-app/index.html',
    '@thrashplay/wishem-workbench-app/vite.config.ts',
    '@thrashplay/wishem-workbench-app/vite.config.d/50-react.js',
    '@twin-digital/vite-config/package.json',
    '@thrashplay/wishem-workbench-app/scripts/start.js',
    '@thrashplay/wishem-renderer-godot/godot/project.godot',
  ]
  assert.deepEqual(
    listing.filter((line) =>
      /\/node_modules\/@thrashplay\/wishem-(?:pixi-page|three-renderers|renderer-pixi|sample-product|browser-server)\//.test(
        line,
      ),
    ),
    [],
  )
  for (const file of packageFiles) {
    assert.ok(listing.includes(`${NAME}/node_modules/${file}`), `${file} is not in the archive`)
  }
  assert.deepEqual(
    listing.filter((line) => /\/tsconfig[^/]*\.json$/.test(line)),
    [],
  )

  const again = await writeArchive(t, 'the second write', ['--version', VERSION, '--out', out])
  assert.equal(again.code, 1)
  assert.deepEqual(again.lines, [`wishem: ${archive} exists`])

  // No version is given: the version of the package.
  const { version } = JSON.parse(await readFile(join(PACKAGE, 'package.json'), 'utf8')) as { version: string }
  const defaultOut = await tempFolder()
  const unversioned = await writeArchive(t, 'the writer without a version', ['--out', defaultOut])
  assert.equal(unversioned.code, 0, unversioned.lines.join('\n'))
  assert.deepEqual(unversioned.lines, [`wishem: archive at ${join(defaultOut, `wishem-workbench-${version}.tgz`)}`])

  // Step 3: the install outside the repository. The Wishem packages stay, npm gets the others.
  const install = await run('the install', 'npm', ['install', '--global', '--prefix', prefix, archive], INSTALL_MS, out)
  assert.equal(install.code, 0, install.lines.join('\n'))
  for (const name of ['wishem-command', 'wishem-workbench-app', 'wishem-product-build', 'wishem-hub']) {
    assert.ok(existsSync(join(root, 'node_modules', '@thrashplay', name, 'package.json')), `${name} is not installed`)
  }
  assert.ok(existsSync(join(root, 'node_modules', 'react', 'package.json')), 'npm did not install react')
  assert.doesNotMatch(await readFile(join(root, 'package.json'), 'utf8'), /pixi\.js/)
  const notice = await readFile(join(root, 'NOTICE.txt'), 'utf8')
  assert.match(notice, /All rights reserved\./)
  assert.match(notice, /Wishem/)

  // The launcher and the packages resolve under the prefix, with an environment that has no NODE_PATH and no NODE_OPTIONS.
  const resolution = await run(
    'the resolution',
    process.execPath,
    [
      '--input-type=module',
      '-e',
      "for (const name of ['@thrashplay/wishem-command/cli', 'react', 'vite', '@twin-digital/vite-config']) console.log(import.meta.resolve(name))",
    ],
    LAUNCHER_MS,
    root,
    launcherEnv(),
    false,
  )
  assert.equal(resolution.code, 0, resolution.lines.join('\n'))
  assert.equal(resolution.lines.length, 4)
  for (const line of resolution.lines) {
    assert.ok(line.startsWith(pathToFileURL(root).href), `${line} is not under ${root}`)
  }

  // The launcher: the usage lines and the exit codes.
  const bare = await run('wishem', wishem, [], LAUNCHER_MS, undefined, launcherEnv(), false)
  assert.equal(bare.code, 2)
  assert.equal(bare.lines.length, 8)
  assert.deepEqual(
    bare.lines.map((line) => /^(?:usage: |\s+)(wishem \w+)/.exec(line)?.[1]),
    [
      'wishem new',
      'wishem workbench',
      'wishem start',
      'wishem build',
      'wishem export',
      'wishem test',
      'wishem actions',
      'wishem id',
    ],
  )
  const unknown = await run('wishem open', wishem, ['open'], LAUNCHER_MS, undefined, launcherEnv(), false)
  assert.equal(unknown.code, 2)
  assert.deepEqual(unknown.lines, bare.lines)

  // The start of a construct for the base workbench model, and the stop on SIGTERM.
  const model = join(root, 'node_modules', '@thrashplay', 'wishem-workbench', 'model')
  const construct = start(wishem, ['start', model, '--port', '0'], undefined, launcherEnv(), false)
  await waitFor(
    'the line of the link',
    () => construct.lines.find((line) => line.startsWith('wishem: link at ws://')),
    START_MS,
  )
  construct.kill('SIGTERM')
  assert.equal(await within('the stop', construct.exit, START_MS), 0, construct.lines.join('\n'))

  // Step 15: the removal.
  const removal = await run(
    'the removal',
    'npm',
    ['uninstall', '--global', '--prefix', prefix, '@thrashplay/wishem'],
    REMOVE_MS,
    out,
  )
  assert.equal(removal.code, 0, removal.lines.join('\n'))
  assert.equal(existsSync(wishem), false)
})
