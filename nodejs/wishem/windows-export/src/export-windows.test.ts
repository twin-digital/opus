import { createWriteStream, existsSync, rmSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Writable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { makeRunBuild } from '@thrashplay/wishem-product-build/run/run-build'
import type { RunBuild } from '@thrashplay/wishem-product-build/run/run-build'
import { NtExecutable, NtExecutableResource, Resource } from 'resedit'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { openPromise } from 'yauzl'
import { ExportError, exportWindows } from './export-windows.js'
import type { ElectronRelease, ExportStep } from './export-windows.js'
import { writeFakeRelease } from './testing.js'

const BUILD_MS = 120_000
const EXPORT_MS = 60_000

let fixture: RunBuild
let root: string
let release: ElectronRelease
let cacheFolder: string
let out: string

beforeAll(async () => {
  fixture = await makeRunBuild({ page: true })
}, BUILD_MS)

afterAll(async () => {
  await fixture.dispose()
})

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'wishem-export-test-'))
  release = await writeFakeRelease(join(root, 'release'))
  cacheFolder = join(root, 'cache')
  out = join(root, 'out', 'my-game-windows.zip')
  // no test reads or writes the cache of the user
  vi.stubEnv('WISHEM_ELECTRON_CACHE', cacheFolder)
})

afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

const run = (options: Partial<Parameters<typeof exportWindows>[0]> = {}) =>
  exportWindows({ build: fixture.folder, out, name: 'my-game', release, cacheFolder, ...options })

const unzip = async (file: string) => {
  const zip = await openPromise(file, { autoClose: false })
  const entries = new Map<string, Buffer>()
  for await (const entry of zip.eachEntry()) {
    entries.set(entry.fileName, await buffer(await zip.openReadStreamPromise(entry)))
  }
  zip.close()
  return entries
}

const filesOf = async (folder: string) => {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
    .sort()
}

/**
 * A copy of the fixture build that a test can change.
 */
const copyOfBuild = async () => {
  const folder = join(root, 'build')
  await cp(fixture.folder, folder, { recursive: true })
  return folder
}

const absent = async (file: string) => {
  await expect(stat(file)).rejects.toMatchObject({ code: 'ENOENT' })
}

const failure = async (promise: Promise<unknown>) => {
  const error: unknown = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  )
  if (!(error instanceof ExportError)) {
    throw new Error(`no ExportError: ${String(error)}`)
  }
  return { reason: error.reason, lines: error.lines }
}

describe('exportWindows', () => {
  it(
    'writes the release with the exe of the game and the files of resources/app',
    async () => {
      const result = await run()

      const entries = await unzip(out)
      const build = (await filesOf(fixture.folder)).map((file) => `my-game/resources/app/build/${file}`)
      expect([...entries.keys()].sort()).toEqual(
        [
          'my-game/LICENSE',
          'my-game/LICENSES.chromium.html',
          'my-game/locales/en-US.pak',
          'my-game/my-game.exe',
          'my-game/resources/app/launch.mjs',
          'my-game/resources/app/main.cjs',
          'my-game/resources/app/package.json',
          'my-game/resources/app/shell.cjs',
          ...build,
        ].sort(),
      )
      expect(entries.get('my-game/LICENSE')?.toString()).toBe('license')
      expect(entries.get('my-game/locales/en-US.pak')?.toString()).toBe('locale')
      for (const file of ['main.cjs', 'shell.cjs', 'launch.mjs']) {
        expect(entries.get(`my-game/resources/app/${file}`)).toEqual(
          await readFile(join(import.meta.dirname, '..', 'shell', file)),
        )
      }
      expect(result).toEqual({ file: out, bytes: (await stat(out)).size })
      expect(await readdir(join(root, 'out'))).toEqual(['my-game-windows.zip'])
    },
    EXPORT_MS,
  )

  it(
    'copies each file of the build with the same bytes',
    async () => {
      await run()

      const entries = await unzip(out)
      const files = await filesOf(fixture.folder)
      expect(files).toContain('run.mjs')
      for (const file of files) {
        expect(entries.get(`my-game/resources/app/build/${file}`)).toEqual(await readFile(join(fixture.folder, file)))
      }
    },
    EXPORT_MS,
  )

  it(
    'writes the package.json of the game window',
    async () => {
      await run()

      const manifest = (await unzip(out)).get('my-game/resources/app/package.json')
      expect(JSON.parse(manifest?.toString() ?? '')).toEqual({
        name: 'wishem-game',
        productName: 'my-game',
        version: '1.0.0',
        main: 'main.cjs',
        private: true,
      })
    },
    EXPORT_MS,
  )

  it(
    'takes the name of product.json and writes it in the version text of the exe',
    async () => {
      await run({ name: undefined })

      const exe = (await unzip(out)).get('fixture/fixture.exe')
      const resources = NtExecutableResource.from(NtExecutable.from(exe!, { ignoreCert: true }))
      const [version] = Resource.VersionInfo.fromEntries(resources.entries)
      expect(version.getStringValues(version.getAllLanguagesForStringValues()[0])).toMatchObject({
        ProductName: 'fixture',
        OriginalFilename: 'fixture.exe',
      })
    },
    EXPORT_MS,
  )

  it(
    'reports the step electron and then the step zip',
    async () => {
      const steps: [ExportStep, boolean][] = []
      const cached = join(cacheFolder, release.fileName)

      await run({
        onStep: (step) => {
          steps.push([step, existsSync(cached)])
        },
      })

      // the release is not in the cache at `electron`, and is there at `zip`
      expect(steps).toEqual([
        ['electron', false],
        ['zip', true],
      ])
    },
    EXPORT_MS,
  )

  it(
    'uses the folder of WISHEM_ELECTRON_CACHE with no option cacheFolder',
    async () => {
      await run({ cacheFolder: undefined })

      expect(await readdir(cacheFolder)).toEqual([release.fileName])
    },
    EXPORT_MS,
  )

  it(
    'runs with no program on the PATH',
    async () => {
      const empty = join(root, 'empty')
      await mkdir(empty)
      vi.stubEnv('PATH', empty)

      await run()

      expect((await unzip(out)).has('my-game/my-game.exe')).toBe(true)
    },
    EXPORT_MS,
  )

  it(
    'holds no secret of the store and no file of a workbench or of a project',
    async () => {
      const secret = 'a-secret-value-of-the-test'
      const store = join(root, 'secrets.json')
      await writeFile(store, JSON.stringify({ version: 1, secrets: { image: secret } }))
      vi.stubEnv('WISHEM_SECRETS_FILE', store)

      await run()

      const entries = await unzip(out)
      expect(entries.size).toBeGreaterThan(8)
      for (const [name, bytes] of entries) {
        expect(bytes.includes(secret), name).toBe(false)
        expect(name).not.toMatch(/\.wishem\/|workbench\/|node_modules\/|secrets\.json/)
      }
    },
    EXPORT_MS,
  )

  it('refuses an existing file with no replace and does not change it', async () => {
    await mkdir(join(root, 'out'))
    await writeFile(out, 'old')
    const steps: ExportStep[] = []

    await expect(failure(run({ onStep: (step) => steps.push(step) }))).resolves.toEqual({
      reason: 'out',
      lines: [`wishem: ${out} exists; use --replace`],
    })

    expect(await readFile(out, 'utf8')).toBe('old')
    expect(steps).toEqual([])
  })

  it(
    'replaces an existing file with replace',
    async () => {
      await mkdir(join(root, 'out'))
      await writeFile(out, 'old')

      await run({ replace: true })

      expect((await unzip(out)).has('my-game/my-game.exe')).toBe(true)
    },
    EXPORT_MS,
  )

  it('refuses a file name with no .zip', async () => {
    const file = join(root, 'game.exe')

    await expect(failure(run({ out: file }))).resolves.toEqual({
      reason: 'out',
      lines: [`wishem: ${file} does not end with .zip`],
    })

    await absent(file)
  })

  it.each(['product.json', 'run.mjs', 'construct.mjs'])('refuses a folder with no %s', async (missing) => {
    const build = await copyOfBuild()
    await rm(join(build, missing))

    await expect(failure(run({ build }))).resolves.toEqual({
      reason: 'build',
      lines: [`wishem: ${build} is not a product build`],
    })

    await absent(out)
  })

  it('refuses a product.json that is not JSON', async () => {
    const build = await copyOfBuild()
    await writeFile(join(build, 'product.json'), '{')

    await expect(failure(run({ build }))).resolves.toEqual({
      reason: 'build',
      lines: [`wishem: ${build} is not a product build`],
    })
  })

  it('refuses a build with no page', async () => {
    const build = await copyOfBuild()
    const manifest = JSON.parse(await readFile(join(build, 'product.json'), 'utf8')) as object
    await writeFile(join(build, 'product.json'), JSON.stringify({ ...manifest, page: false }))

    await expect(failure(run({ build }))).resolves.toEqual({
      reason: 'build',
      lines: ['wishem: the build has no page; a Windows export needs a build with --product-views'],
    })

    await absent(out)
  })

  it.each(['file', 'folder'])(
    'refuses a build with a link to a %s',
    async (kind) => {
      const build = await copyOfBuild()
      const link = join(build, 'model', 'link')
      await symlink(kind === 'file' ? join(build, 'run.mjs') : join(build, 'page'), link)

      await expect(failure(run({ build }))).resolves.toEqual({
        reason: 'build',
        lines: [`wishem: ${link} is not a file or a folder; a Windows export takes no link`],
      })

      await absent(out)
      await absent(`${out}.partial`)
    },
    EXPORT_MS,
  )

  it('writes nothing for a name that Windows cannot use', async () => {
    const steps: ExportStep[] = []

    await expect(failure(run({ name: 'act:one', onStep: (step) => steps.push(step) }))).resolves.toEqual({
      reason: 'name',
      lines: ['wishem: the name "act:one" cannot be a Windows file name: it holds ":"'],
    })

    expect(steps).toEqual([])
    await absent(join(root, 'out'))
    await absent(cacheFolder)
  })

  it('writes no zip when the download fails', async () => {
    await expect(failure(run({ release: { ...release, url: `${release.url}.absent` } }))).resolves.toMatchObject({
      reason: 'download',
    })

    await absent(out)
    await absent(`${out}.partial`)
  })

  it(
    'fails with the reason zip when a file of the build cannot be read',
    async () => {
      const build = await copyOfBuild()
      // at the first write, the export has not read a file of the build
      const createOutput = (file: string) => {
        const target = createWriteStream(file)
        let removed = false
        return new Writable({
          write(chunk: Buffer, _encoding, callback) {
            if (!removed) {
              removed = true
              rmSync(join(build, 'run.mjs'))
            }
            target.write(chunk, callback)
          },
          final(callback) {
            target.end(callback)
          },
        })
      }

      const result = await failure(run({ build, createOutput }))

      expect(result.reason).toBe('zip')
      expect(result.lines[0]).toMatch(/^wishem: ENOENT: .*run\.mjs/)
      await absent(out)
      await absent(`${out}.partial`)
    },
    EXPORT_MS,
  )

  it(
    'leaves no .partial and keeps the old zip when a write fails after the first entry',
    async () => {
      await mkdir(join(root, 'out'))
      await writeFile(out, 'old')
      let entries = 0
      let partialAtFault = false
      const createOutput = (file: string) => {
        const target = createWriteStream(file)
        return new Writable({
          write(chunk: Buffer, _encoding, callback) {
            // a local file header starts each entry of a zip
            if (chunk.subarray(0, 4).equals(Buffer.from('PK\x03\x04'))) {
              entries += 1
            }
            if (entries < 2) {
              target.write(chunk, callback)
              return
            }
            partialAtFault = existsSync(file)
            target.end(() => {
              callback(new Error('ENOSPC: no space left on device'))
            })
          },
        })
      }

      await expect(failure(run({ replace: true, createOutput }))).resolves.toEqual({
        reason: 'zip',
        lines: ['wishem: ENOSPC: no space left on device'],
      })

      expect(partialAtFault).toBe(true)
      await absent(`${out}.partial`)
      expect(await readFile(out, 'utf8')).toBe('old')
    },
    EXPORT_MS,
  )
})
