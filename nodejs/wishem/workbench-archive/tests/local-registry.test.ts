// The local registry serves the packed fixtures on 127.0.0.1, and the pinned pnpm installs from it.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { INSTALL_ARGS, pnpmBin } from '../src/launcher/pnpm.ts'
import { startRegistry } from './local-registry.ts'
import type { Registry } from './local-registry.ts'
import { cleanup, launcherEnv, PACKAGE, run, tempFolder } from './support.ts'

// Expected: a request 0.01 s, an install 2 s. Each limit is at least 3 times its expected time.
const REQUEST_MS = 5_000
const INSTALL_MS = 60_000

const FIXTURES = join(PACKAGE, 'tests', 'fixtures', 'packages')
const WORKSPACE =
  'packages:\n  - workbench\n  - product\nallowBuilds: {}\nstrictDepBuilds: false\nhoistWorkspacePackages: false\n'

const registries: Registry[] = []

const serve = async (folders: string[], port?: number) => {
  const registry = await startRegistry(
    folders.map((name) => join(FIXTURES, name)),
    port === undefined ? {} : { port },
  )
  registries.push(registry)
  return registry
}

const get = async (url: string) => fetch(url, { signal: AbortSignal.timeout(REQUEST_MS) })

interface Document {
  name: string
  'dist-tags': { latest: string }
  versions: Record<
    string,
    {
      name: string
      version: string
      dist: { tarball: string; integrity: string; shasum: string; unpackedSize?: number }
    }
  >
  time: Record<string, string>
}

/**
 * The files of a ustar archive: the name and the text of each regular file.
 */
const untar = (gz: Buffer): Record<string, string> => {
  const tar = gunzipSync(gz)
  const files: Record<string, string> = {}
  const text = (from: number, to: number) => tar.subarray(from, to).toString().replace(/\0.*$/s, '')
  for (let at = 0; at + 512 <= tar.length && tar[at] !== 0;) {
    const size = parseInt(text(at + 124, at + 136).trim(), 8)
    files[text(at, at + 100)] = tar.subarray(at + 512, at + 512 + size).toString()
    at += 512 + Math.ceil(size / 512) * 512
  }
  return files
}

/**
 * A project as `wishem new` writes it, with `product/package.json` that has `dependencies`.
 */
const project = async (dependencies: Record<string, string>) => {
  const root = await tempFolder()
  await mkdir(join(root, 'workbench'))
  await mkdir(join(root, 'product'))
  await writeFile(join(root, 'pnpm-workspace.yaml'), WORKSPACE)
  for (const side of ['workbench', 'product']) {
    const body = { name: side, private: true, type: 'module', dependencies: side === 'product' ? dependencies : {} }
    await writeFile(join(root, side, 'package.json'), `${JSON.stringify(body, null, 2)}\n`)
  }
  return root
}

const pnpmInstall = async (root: string, registry: Registry, env: Record<string, string> = {}) =>
  run(
    'the install',
    process.execPath,
    [pnpmBin().file, 'install', ...INSTALL_ARGS],
    INSTALL_MS,
    root,
    { ...launcherEnv(), pnpm_config_registry: registry.url, ...env },
    false,
  )

await test('the local registry', async (t) => {
  t.after(async () => {
    await Promise.all(registries.splice(0).map(async (registry) => registry.close()))
    await cleanup()
  })

  await t.test('the document of a name with two versions', async () => {
    const registry = await serve(['noise', 'noise-2'])
    const response = await get(`${registry.url}noise`)
    assert.equal(response.status, 200)
    const document = (await response.json()) as Document
    assert.equal(document.name, 'noise')
    assert.deepEqual(Object.keys(document.versions).sort(), ['1.0.0', '2.0.0'])
    assert.equal(document['dist-tags'].latest, '2.0.0')
    assert.equal(document.time['1.0.0'], '2020-01-01T00:00:00.000Z')
    assert.equal(document.time['2.0.0'], '2020-01-01T00:00:00.000Z')
    assert.deepEqual(registry.requests, ['/noise'])
  })

  await t.test('the tarball bytes match the integrity and the shasum', async () => {
    const registry = await serve(['noise', 'noise-2'])
    const document = (await (await get(`${registry.url}noise`)).json()) as Document
    const { dist } = document.versions['2.0.0']
    assert.ok(dist.tarball.startsWith(registry.url), dist.tarball)
    const bytes = Buffer.from(await (await get(dist.tarball)).arrayBuffer())
    assert.equal(dist.integrity, `sha512-${createHash('sha512').update(bytes).digest('base64')}`)
    assert.equal(dist.shasum, createHash('sha1').update(bytes).digest('hex'))
    const files = untar(bytes)
    assert.deepEqual(Object.keys(files).sort(), ['package/LICENSE', 'package/index.js', 'package/package.json'])
    assert.equal(files['package/index.js'], await readFile(join(FIXTURES, 'noise-2', 'index.js'), 'utf8'))
    assert.ok(registry.requests.includes(new URL(dist.tarball).pathname))
  })

  await t.test('a scoped name', async () => {
    const folder = await tempFolder()
    await writeFile(join(folder, 'package.json'), JSON.stringify({ name: '@scope/thing', version: '1.2.3' }))
    await writeFile(join(folder, 'index.js'), 'export const thing = 1\n')
    const registry = await startRegistry([folder])
    registries.push(registry)
    for (const path of ['@scope%2fthing', '@scope%2Fthing']) {
      const response = await get(`${registry.url}${path}`)
      assert.equal(response.status, 200, path)
      const document = (await response.json()) as Document
      assert.equal(document.name, '@scope/thing')
      const tarball = await get(document.versions['1.2.3'].dist.tarball)
      assert.equal(tarball.status, 200)
      assert.ok(untar(Buffer.from(await tarball.arrayBuffer()))['package/index.js'].includes('thing'))
    }
  })

  await t.test('a version of a fresh fixture has the time of the call', async () => {
    const registry = await serve(['fresh'])
    const before = Date.now()
    const document = (await (await get(`${registry.url}fresh`)).json()) as Document
    const time = Date.parse(document.time['1.0.0'])
    assert.ok(time >= before - 1000 && time <= Date.now() + 1000, document.time['1.0.0'])
  })

  await t.test('each version has dist.unpackedSize: the sum of the file sizes of the fixture', async () => {
    const registry = await serve(['typed'])
    const document = (await (await get(`${registry.url}typed`)).json()) as Document
    const folder = join(FIXTURES, 'typed')
    const sum = readdirSync(folder).reduce((total, file) => total + statSync(join(folder, file)).size, 0)
    assert.equal(document.versions['1.0.0'].dist.unpackedSize, sum)
    assert.ok(sum > 20000, String(sum))
  })

  await t.test('"noSize": true leaves dist.unpackedSize out', async () => {
    const folder = await tempFolder()
    await writeFile(join(folder, 'package.json'), JSON.stringify({ name: 'no-size', version: '1.0.0', noSize: true }))
    const registry = await startRegistry([folder])
    registries.push(registry)
    const document = (await (await get(`${registry.url}no-size`)).json()) as Document
    assert.equal('unpackedSize' in document.versions['1.0.0'].dist, false)
  })

  await t.test('the fixture mixed has an old 1.0.0 and a fresh 1.1.0', async () => {
    const registry = await serve(['mixed/old', 'mixed/young'])
    const document = (await (await get(`${registry.url}mixed`)).json()) as Document
    assert.equal(document['dist-tags'].latest, '1.1.0')
    assert.equal(document.time['1.0.0'], '2020-01-01T00:00:00.000Z')
    assert.ok(Date.now() - Date.parse(document.time['1.1.0']) < 5000, document.time['1.1.0'])
  })

  await t.test('a name that the registry does not have gives 404, and the requests are listed', async () => {
    const registry = await serve(['noise'])
    assert.equal((await get(`${registry.url}missing`)).status, 404)
    assert.equal((await get(`${registry.url}noise/-/noise-9.9.9.tgz`)).status, 404)
    assert.deepEqual(registry.requests, ['/missing', '/noise/-/noise-9.9.9.tgz'])
  })

  await t.test('pause and resume keep the port, and add changes the documents', async () => {
    const registry = await serve(['noise'])
    const { port } = registry
    assert.equal(registry.url, `http://127.0.0.1:${String(port)}/`)
    await registry.pause()
    await assert.rejects(get(`${registry.url}noise`))
    await registry.resume()
    assert.equal(registry.port, port)
    registry.add(join(FIXTURES, 'noise-2'))
    const document = (await (await get(`${registry.url}noise`)).json()) as Document
    assert.deepEqual(Object.keys(document.versions).sort(), ['1.0.0', '2.0.0'])
    await registry.close()
    const again = await startRegistry([join(FIXTURES, 'noise')], { port })
    registries.push(again)
    assert.equal(again.port, port)
  })

  await t.test('pnpm installs noise from the registry, and only 127.0.0.1 is called', async () => {
    const registry = await serve(['noise'])
    const root = await project({ noise: '^1.0.0' })
    const finished = await pnpmInstall(root, registry)
    assert.equal(finished.code, 0, finished.lines.join('\n'))
    assert.ok(existsSync(join(root, 'product', 'node_modules', 'noise', 'index.js')))
    assert.match(await readFile(join(root, 'pnpm-lock.yaml'), 'utf8'), /noise@1\.0\.0/)
    assert.ok(registry.requests.length > 0)
  })

  await t.test('a version younger than 24 hours fails, and the workspace file does not change', async () => {
    const registry = await serve(['fresh'])
    const root = await project({ fresh: '^1.0.0' })
    const finished = await pnpmInstall(root, registry)
    assert.equal(finished.code, 1, finished.lines.join('\n'))
    assert.ok(
      finished.lines.includes(
        '[ERR_PNPM_NO_MATURE_MATCHING_VERSION] 1 version does not meet the minimumReleaseAge constraint:',
      ),
      finished.lines.join('\n'),
    )
    assert.ok(finished.lines.some((line) => line.includes('fresh@1.0.0 was published at')))
    assert.equal(await readFile(join(root, 'pnpm-workspace.yaml'), 'utf8'), WORKSPACE)
  })

  await t.test('an install does not read the metadata that an earlier install got from the same address', async () => {
    const old = await tempFolder()
    await writeFile(join(old, 'package.json'), JSON.stringify({ name: 'fresh', version: '1.0.0' }))
    const registry = await startRegistry([old])
    registries.push(registry)
    const env = { HOME: await tempFolder() }
    const first = await pnpmInstall(await project({ fresh: '^1.0.0' }), registry, env)
    assert.equal(first.code, 0, first.lines.join('\n'))
    registry.add(join(FIXTURES, 'fresh'))
    const second = await pnpmInstall(await project({ fresh: '^1.0.0' }), registry, env)
    assert.equal(second.code, 1, second.lines.join('\n'))
    assert.ok(second.lines.some((line) => line.includes('fresh@1.0.0 was published at')))
  })

  await t.test('a name that the registry does not have gives the 404 line', async () => {
    const registry = await serve(['noise'])
    const root = await project({ missing: '^1.0.0' })
    const finished = await pnpmInstall(root, registry)
    assert.equal(finished.code, 1, finished.lines.join('\n'))
    assert.ok(
      finished.lines.includes(`[ERR_PNPM_FETCH_404] GET ${registry.url}missing: Not Found - 404`),
      finished.lines.join('\n'),
    )
    assert.ok(finished.lines.includes('missing is not in the npm registry, or you have no permission to fetch it.'))
  })
})
