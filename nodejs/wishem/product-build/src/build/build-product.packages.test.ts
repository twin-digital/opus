// @vitest-environment node
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { access, cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'
import { makeLayout, PNG } from '@thrashplay/wishem-construct-manager/script-packages-support'
import type { LayoutPackage } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import { extract, list } from 'tar'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { reapWhenParentDies } from '../run/reap.js'
import { HOLD_EARLY } from '../run/run-process.js'
import { buildProduct } from './build-product.js'
import type { BuildProductOptions, ProductBuild } from './build-product.js'

const SAMPLE = resolve(import.meta.dirname, '..', '..', '..', 'sample-product')
const COUNT_SIDECAR = join(SAMPLE, 'scripts', 'Count.script.json')
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
// Measured: a build takes under 2 s, and a run shows 4 counts in under 2 s. Each limit is at least 3 times that time.
const BUILD_MS = 30_000
const WAIT_MS = 15_000
const RUN_MS = 40_000
// A step that is longer than the delay of the link, so that no event holds two ticks.
const RUN_STEP_MS = 200

/**
 * The Node.js binaries of the runs: `WISHEM_TEST_NODES` (separated by `path.delimiter`), else this one.
 */
const NODES = (process.env.WISHEM_TEST_NODES ?? '').split(delimiter).filter((node) => node !== '')
if (NODES.length === 0) {
  NODES.push(process.execPath)
}

const READ_MAP = join(import.meta.dirname, 'read-map.ts')

const MARKER = 'noise-fixture-code'

const STEP_NOISE: LayoutPackage = {
  name: 'noise',
  side: 'product',
  code: `export const step = () => ({ marker: '${MARKER}', value: 2 }).value\nexport const noise = () => 42\n`,
}
const UNUSED: LayoutPackage = { name: 'unused', side: 'product', code: "export const unusedMarker = 'unused-code'\n" }

/**
 * The script `Count` that adds `step()` of `noise` to the count at each tick.
 */
const COUNT_CODE = `import { step } from 'noise'

export default {
  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + step() } : undefined),
}
`

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  )

const names = async (folder: string) =>
  (await readdir(folder, { recursive: true, withFileTypes: true }))
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
    .sort()

/**
 * Runs `node run.mjs --port 0` with `node` in `folder`, and calls `inspect` with the link and the process.
 */
const running = async (
  node: string,
  folder: string,
  inspect: (
    link: Awaited<ReturnType<typeof openLink>>,
    child: ChildProcess,
    exited: Promise<number | null>,
  ) => Promise<void>,
): Promise<void> => {
  const child: ChildProcess = spawn(node, ['run.mjs', '--port', '0'], {
    cwd: folder,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  if (child.pid !== undefined) {
    reapWhenParentDies(child.pid)
  }
  const exited = new Promise<number | null>((done) => {
    child.once('close', (code) => {
      done(code)
    })
    child.once('error', () => {
      done(null)
    })
  })
  const output: string[] = []
  try {
    const linkUrl = await new Promise<string>((done, fail) => {
      const timer = setTimeout(() => {
        fail(new Error(`no link line:\n${output.join('\n')}`))
      }, WAIT_MS)
      child.once('error', fail)
      child.once('close', () => {
        fail(new Error(`the process ended:\n${output.join('\n')}`))
      })
      for (const stream of [child.stdout, child.stderr]) {
        createInterface({ input: stream as Readable }).on('line', (line) => {
          output.push(line)
          const match = /^wishem: link at (\S+)$/.exec(line)
          if (match?.[1] !== undefined) {
            clearTimeout(timer)
            done(match[1])
          }
        })
      }
    })
    const link = await openLink(await webSocketChannel(new WebSocket(linkUrl)), [{ id: 'viewer', kind: 'output' }])
    try {
      await inspect(link, child, exited)
    } finally {
      link.close()
    }
  } finally {
    if (child.pid !== undefined) {
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {
        // The group has ended.
      }
    }
    await exited
  }
}

const countOf = (link: Awaited<ReturnType<typeof openLink>>) =>
  Number(new RegExp(`"${COUNT_FIELD}":(\\d+)`).exec(JSON.stringify(link.ports.viewer.read().store))?.[1] ?? 0)

/**
 * Gives the first `length` distinct counts that the port shows, in order.
 * The subscription ends at `length` counts, so later ticks do not change the result.
 */
const countsOf = (link: Awaited<ReturnType<typeof openLink>>, length: number): Promise<number[]> =>
  new Promise<number[]>((done, fail) => {
    const counts: number[] = []
    const timer = setTimeout(() => {
      fail(new Error(`no ${length} counts, only ${counts.join(', ')}`))
    }, WAIT_MS)
    const see = () => {
      if (counts.length >= length) {
        return
      }
      const count = countOf(link)
      if (counts.at(-1) !== count) {
        counts.push(count)
      }
      if (counts.length >= length) {
        clearTimeout(timer)
        unsubscribe()
        done(counts)
      }
    }
    const unsubscribe = link.ports.viewer.subscribe(see)
    see()
  })

describe('buildProduct with product packages', () => {
  let root: string
  const lines: string[] = []

  /**
   * Makes the project `<root>/<name>` by hand and gives its scripts folder.
   */
  const project = async (name: string, packages: readonly LayoutPackage[], code = COUNT_CODE) => {
    const folder = join(root, name)
    await mkdir(folder)
    await makeLayout(folder, packages)
    await cp(join(SAMPLE, 'model'), join(folder, 'product', 'model'), { recursive: true })
    const scripts = join(folder, 'product', 'scripts')
    await cp(COUNT_SIDECAR, join(scripts, 'Count.script.json'))
    await writeFile(join(scripts, 'Count.ts'), code)
    return { folder, scripts }
  }
  const options = (name: string, scripts: string, extra: Partial<BuildProductOptions> = {}): BuildProductOptions => ({
    product: join(scripts, '..', 'model'),
    productScripts: scripts,
    name,
    stepMs: 50,
    out: join(root, `${name}-out`),
    log: (line) => lines.push(line),
    ...extra,
  })

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-build-packages-'))
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  describe('a project whose Count script adds step() of noise', () => {
    let built: ProductBuild

    beforeAll(async () => {
      // `png` is a package of the workbench, `unused` is a dependency that no script imports.
      const { scripts } = await project('with-noise', [STEP_NOISE, UNUSED, PNG])
      built = await buildProduct(options('with-noise', scripts, { stepMs: RUN_STEP_MS }))
    }, BUILD_MS)

    it('builds', async () => {
      expect(await exists(join(built.folder, 'run.mjs'))).toBe(true)
    })

    it('holds the code of step in construct.mjs', async () => {
      expect(await readFile(join(built.folder, 'construct.mjs'), 'utf8')).toContain(MARKER)
    })

    it('names noise 1.0.0 with its licence text in the notices, and no other package of the project', async () => {
      const text = await readFile(join(built.folder, 'THIRD-PARTY-NOTICES.txt'), 'utf8')

      expect(text).toContain('noise 1.0.0\n\nLICENSE of noise\n')
      expect(text).not.toMatch(/^(?:png|unused) /m)
    })

    it('holds no node_modules folder and no source map', async () => {
      const files = await names(built.folder)

      expect(files.filter((file) => file.split('/').includes('node_modules'))).toEqual([])
      expect(files.filter((file) => file.endsWith('.map'))).toEqual([])
    })

    it('has no module of a dependency that no script imports and no module of the workbench side', () => {
      const all = [...built.modules.page, ...built.modules.run, ...built.modules.construct]

      expect(built.modules.construct.some((id) => id.includes('/noise@1.0.0/'))).toBe(true)
      expect(all.filter((id) => /\/(?:unused|png)@1\.0\.0\//.test(id))).toEqual([])
    })

    it.each(NODES)(
      'runs from the archive with no node_modules, adds 2 at each tick, and ends on SIGINT with exit code 0 (%s)',
      { timeout: RUN_MS },
      async (node) => {
        const target = await mkdtemp(join(root, 'extracted-'))
        await extract({ file: built.archive, cwd: target })
        const folder = join(target, 'with-noise-out')
        expect(await exists(join(folder, 'node_modules'))).toBe(false)

        await running(node, folder, async (link, child, exited) => {
          const counts = await countsOf(link, 4)
          expect(counts.slice(1).map((count, at) => count - (counts[at] ?? 0))).toEqual([2, 2, 2])

          child.kill('SIGINT')
          expect(await exited).toBe(0)
        })
      },
    )
  })

  it(
    'names a product package with no version in the notices',
    async () => {
      const { scripts } = await project('no-version', [{ ...STEP_NOISE, version: null }])

      const built = await buildProduct(options('no-version', scripts))

      expect(await readFile(join(built.folder, 'THIRD-PARTY-NOTICES.txt'), 'utf8')).toContain(
        'noise (no version)\n\nLICENSE of noise\n',
      )
    },
    BUILD_MS,
  )

  describe('a build that the guards stop', () => {
    const LEAKED = 'LEAKED-OUTSIDE-TEXT'
    const COUNT_LEAK =
      "import { leak } from 'leak'\nexport default { 'time/advance': () => { void leak(); return undefined } }\n"
    const VIEW_JSON = JSON.stringify({ kind: 'react', componentType: 'ct_a', props: {} })

    /**
     * Writes a views folder with the view `A` whose code is `code`, and gives its path.
     */
    const viewsFolder = async (folder: string, code: string) => {
      const views = join(folder, 'product', 'views', 'react')
      await mkdir(views, { recursive: true })
      await writeFile(join(views, 'A.view.json'), VIEW_JSON)
      await writeFile(join(views, 'A.tsx'), code)
      return views
    }

    /**
     * A folder outside every project, with a JavaScript file and a text file.
     */
    const outsideFolder = async () => {
      const outside = await realpath(await mkdtemp(join(root, 'outside-')))
      await writeFile(join(outside, 'lib.js'), `export const outsideValue = '${LEAKED}'\n`)
      await writeFile(join(outside, 'secret.txt'), LEAKED)
      return outside
    }

    const leakPackage = (code: string): LayoutPackage => ({ name: 'leak', side: 'product', code })

    const expectNothingWritten = async (name: string) => {
      expect(await exists(join(root, `${name}-out`))).toBe(false)
      expect(await exists(join(root, `${name}-out.tar.gz`))).toBe(false)
    }

    it(
      'stops for a link out of the project before it writes a file',
      async () => {
        const { folder, scripts } = await project('link-out', [STEP_NOISE])
        const outside = await outsideFolder()
        await rm(join(folder, 'product', 'node_modules', 'noise'))
        await symlink(outside, join(folder, 'product', 'node_modules', 'noise'))

        await expect(buildProduct(options('link-out', scripts))).rejects.toMatchObject({
          name: 'BuildError',
          reason: 'packages',
          lines: [
            `wishem: the link product/node_modules/noise leads to ${outside}, which is outside the project. A build bundles no file outside the project.`,
          ],
        })

        await expectNothingWritten('link-out')
      },
      BUILD_MS,
    )

    it(
      'stops for a link in the store, which has no side, before it writes a file',
      async () => {
        const { folder, scripts } = await project('link-store', [STEP_NOISE])
        const outside = await outsideFolder()
        await symlink(outside, join(folder, 'node_modules', '.pnpm', 'out'))

        await expect(buildProduct(options('link-store', scripts))).rejects.toMatchObject({
          name: 'BuildError',
          reason: 'packages',
          lines: [
            `wishem: the link node_modules/.pnpm/out leads to ${outside}, which is outside the project. A build bundles no file outside the project.`,
          ],
        })

        await expectNothingWritten('link-store')
      },
      BUILD_MS,
    )

    it(
      'builds when only a link of the side workbench leads out of the project',
      async () => {
        const { folder, scripts } = await project('link-workbench', [STEP_NOISE])
        const outside = await outsideFolder()
        await mkdir(join(folder, 'workbench', 'node_modules'), { recursive: true })
        await symlink(outside, join(folder, 'workbench', 'node_modules', 'out'))

        const built = await buildProduct(options('link-workbench', scripts))

        expect(await exists(join(built.folder, 'construct.mjs'))).toBe(true)
      },
      BUILD_MS,
    )

    it(
      'stops for a package that imports the model as text, with the line of the spec, and writes no archive',
      async () => {
        const specifier = '../../../../../product/model/state.json?raw'
        const { scripts } = await project(
          'leak-model',
          [leakPackage(`export const leak = () => import('${specifier}')\n`)],
          COUNT_LEAK,
        )

        await expect(buildProduct(options('leak-model', scripts))).rejects.toMatchObject({
          reason: 'packages',
          lines: [`wishem: the package leak 1.0.0 imports ${specifier}, which is not a file of a product package`],
        })

        await expectNothingWritten('leak-model')
      },
      BUILD_MS,
    )

    it(
      'stops for a view that imports a package that reads a file outside the project',
      async () => {
        const outside = await outsideFolder()
        const { folder, scripts } = await project(
          'leak-view',
          [leakPackage(`import text from '${join(outside, 'secret.txt')}?raw'\nexport const leak = () => text\n`)],
          COUNT_CODE.replace("import { step } from 'noise'", 'const step = () => 1'),
        )
        const views = await viewsFolder(folder, "import { leak } from 'leak'\nexport default () => leak()\n")

        await expect(buildProduct(options('leak-view', scripts, { productViews: views }))).rejects.toMatchObject({
          reason: 'packages',
          lines: ['wishem: the view A.tsx imports the package leak; a view cannot use a product package'],
        })

        await expectNothingWritten('leak-view')
      },
      BUILD_MS,
    )

    it(
      'stops for a view that imports the model as text, with the line of the module',
      async () => {
        const { folder, scripts } = await project('view-model', [STEP_NOISE])
        const views = await viewsFolder(
          folder,
          "import text from '../../model/state.json?raw'\nexport default () => text\n",
        )
        const model = join(await realpath(folder), 'product', 'model', 'state.json')

        await expect(buildProduct(options('view-model', scripts, { productViews: views }))).rejects.toMatchObject({
          reason: 'workbench-module',
          lines: [`wishem: the build holds ${model}, which is not part of a product`],
        })

        await expectNothingWritten('view-model')
      },
      BUILD_MS,
    )

    it(
      'stops for a view that imports a file outside the project and outside Wishem',
      async () => {
        const outside = await outsideFolder()
        const { folder, scripts } = await project('view-outside', [STEP_NOISE])
        const views = await viewsFolder(
          folder,
          `import { outsideValue } from '${join(outside, 'lib.js')}'\nexport default () => outsideValue\n`,
        )

        await expect(buildProduct(options('view-outside', scripts, { productViews: views }))).rejects.toMatchObject({
          reason: 'workbench-module',
          lines: [`wishem: the build holds ${join(outside, 'lib.js')}, which is not part of a product`],
        })

        await expectNothingWritten('view-outside')
      },
      BUILD_MS,
    )
  })

  describe('a build that stops for a package that cannot run in the product construct', () => {
    const PACKAGE_LINE = (name: string) => `wishem: the package ${name} 1.0.0 cannot run in the product construct: `
    // A script that fails only in `construct.mjs`: the check of the scripts loads the code file itself.
    const IN_BUILD = (body: string) => `if (import.meta.url.endsWith('construct.mjs')) { ${body} }\nexport default {}\n`
    const importing = (name: string) =>
      `import { f } from '${name}'\nexport default { 'time/advance': () => { void f(); return undefined } }\n`

    /**
     * The folder of a package of the layout in the virtual store.
     */
    const slot = (folder: string, name: string) =>
      join(folder, 'node_modules', '.pnpm', `${name}@1.0.0`, 'node_modules', name)

    const expectNothingWritten = async (name: string) => {
      expect(await exists(join(root, `${name}-out`))).toBe(false)
      expect(await exists(join(root, `${name}-out.tar.gz`))).toBe(false)
    }

    it(
      'names a package that requires a native addon in a function, with the reason of the bundler',
      async () => {
        const { folder, scripts } = await project(
          'native-lazy',
          [{ name: 'native-lazy', side: 'product', code: '' }],
          importing('native-lazy'),
        )
        const home = slot(folder, 'native-lazy')
        await writeFile(join(home, 'package.json'), JSON.stringify({ name: 'native-lazy', version: '1.0.0' }))
        await writeFile(join(home, 'index.js'), "exports.f = () => require('./x.node')\n")
        await writeFile(join(home, 'x.node'), Buffer.from([0x4d, 0x5a, 0x00, 0x00, 0x01]))

        const error = await buildProduct(options('native-lazy', scripts)).then(
          () => undefined,
          (caught: unknown) => caught,
        )

        expect(error).toMatchObject({ name: 'BuildError', reason: 'packages' })
        const [line, ...more] = (error as { lines: string[] }).lines
        expect(more).toEqual([])
        expect(line.startsWith(PACKAGE_LINE('native-lazy'))).toBe(true)
        expect(line).toContain('PARSE_ERROR')
        expect(line.split('\n')).toHaveLength(1)
        await expectNothingWritten('native-lazy')
      },
      BUILD_MS,
    )

    it(
      'names a package that reads its own file at the load, with ENOENT and the file',
      async () => {
        const code = [
          "import { readFileSync } from 'node:fs'",
          "export const text = readFileSync(new URL('./data.txt', import.meta.url), 'utf8')",
          'export const f = () => text',
        ].join('\n')
        const { folder, scripts } = await project(
          'selfread',
          [{ name: 'selfread', side: 'product', code }],
          importing('selfread'),
        )
        await writeFile(join(slot(folder, 'selfread'), 'data.txt'), 'data')

        const error = await buildProduct(options('selfread', scripts)).then(
          () => undefined,
          (caught: unknown) => caught,
        )

        expect(error).toMatchObject({ name: 'BuildError', reason: 'packages' })
        const [line, ...more] = (error as { lines: string[] }).lines
        expect(more).toEqual([])
        expect(line.startsWith(PACKAGE_LINE('selfread'))).toBe(true)
        expect(line).toContain('ENOENT')
        expect(line).toContain('data.txt')
        await expectNothingWritten('selfread')
      },
      BUILD_MS,
    )

    describe('the check of the scripts', () => {
      const CHECK_LINE = 'wishem: the product scripts are not correct: Count.ts: the code file cannot be loaded: '
      const failure = async (name: string, scripts: string) =>
        (await buildProduct(options(name, scripts)).then(
          () => undefined,
          (caught: unknown) => caught,
        )) as { reason: string; lines: string[] }

      it(
        'prints the package line and the line of the check for a package that has only the condition browser',
        async () => {
          const { folder, scripts } = await project(
            'browser-only',
            [{ name: 'browser-only', side: 'product', code: 'exports.f = () => 1\n' }],
            importing('browser-only'),
          )
          const home = slot(folder, 'browser-only')
          await writeFile(
            join(home, 'package.json'),
            JSON.stringify({ name: 'browser-only', version: '1.0.0', exports: { browser: './index.js' } }),
          )

          const error = await failure('browser-only', scripts)

          expect(error.reason).toBe('packages')
          expect(error.lines).toHaveLength(2)
          expect(error.lines[0]?.startsWith(PACKAGE_LINE('browser-only'))).toBe(true)
          expect(error.lines[1]?.startsWith(CHECK_LINE)).toBe(true)
          await expectNothingWritten('browser-only')
        },
        BUILD_MS,
      )

      it(
        'prints the package line and the line of the check for a package that throws when it loads',
        async () => {
          const { scripts } = await project(
            'throws-at-load',
            [{ name: 'throws-at-load', side: 'product', code: "throw new Error('needs a browser window')\n" }],
            "import 'throws-at-load'\nexport default {}\n",
          )

          const error = await failure('throws-at-load', scripts)

          expect(error.reason).toBe('packages')
          expect(error.lines).toEqual([
            `${PACKAGE_LINE('throws-at-load')}needs a browser window`,
            `${CHECK_LINE}needs a browser window`,
          ])
          await expectNothingWritten('throws-at-load')
        },
        BUILD_MS,
      )

      it(
        'prints only the line of the check for a script that throws when it loads',
        async () => {
          const { scripts } = await project('script-throws', [STEP_NOISE], "throw new Error('boom')\n")

          const error = await failure('script-throws', scripts)

          expect(error).toMatchObject({ reason: 'product-scripts', lines: [`${CHECK_LINE}boom`] })
          await expectNothingWritten('script-throws')
        },
        BUILD_MS,
      )
    })

    it(
      'gives the line of the scripts for a script that fails only in the build',
      async () => {
        const { scripts } = await project('script-only', [STEP_NOISE], IN_BUILD("throw new Error('script boom')"))

        await expect(buildProduct(options('script-only', scripts))).rejects.toMatchObject({
          name: 'BuildError',
          reason: 'product-scripts',
          lines: ['wishem: the product scripts cannot be loaded in the build: script boom'],
        })

        await expectNothingWritten('script-only')
      },
      BUILD_MS,
    )

    it(
      'names the package and writes no control character for a reason with control characters',
      async () => {
        const code = [
          'export const f = () => 1',
          "if (import.meta.url.endsWith('construct.mjs')) throw new Error('bad\\u0000\\r\\u001b]0;title\\u0007x')",
          '',
        ].join('\n')
        const { scripts } = await project('control', [{ name: 'control', side: 'product', code }], importing('control'))

        const error = (await buildProduct(options('control', scripts)).then(
          () => undefined,
          (caught: unknown) => caught,
        )) as { lines: string[] }

        expect(error.lines).toEqual([`${PACKAGE_LINE('control')}bad\\u{0}\\u{d}x`])
        await expectNothingWritten('control')
      },
      BUILD_MS,
    )

    it(
      'stops with the line of the limit when the load check does not end, and leaves no file',
      async () => {
        const { scripts } = await project('held', [STEP_NOISE])

        await expect(
          buildProduct(options('held', scripts, { loadCheckMs: 1500, loadCheckPreload: HOLD_EARLY })),
        ).rejects.toMatchObject({
          reason: 'product-scripts',
          lines: ['wishem: the load check of construct.mjs did not end in 1.5 seconds'],
        })

        await expectNothingWritten('held')
      },
      BUILD_MS,
    )

    it(
      'gives the load check a source map with sources and no source text',
      async () => {
        const { scripts } = await project('map', [STEP_NOISE])

        await expect(buildProduct(options('map', scripts, { loadCheckPreload: READ_MAP }))).rejects.toMatchObject({
          reason: 'product-scripts',
          lines: ['wishem: the product scripts cannot be loaded in the build: map {"content":false,"sources":true}'],
        })
      },
      BUILD_MS,
    )

    it(
      'builds the sample product with no source map in the build or in the archive',
      async () => {
        const { scripts } = await project('sample', [STEP_NOISE])
        const built = await buildProduct(options('sample', scripts))
        const inArchive: string[] = []
        await list({
          file: built.archive,
          onReadEntry: (entry) => {
            inArchive.push(entry.path)
          },
        })

        expect((await names(built.folder)).filter((file) => file.endsWith('.map'))).toEqual([])
        expect(inArchive.length).toBeGreaterThan(0)
        expect(inArchive.filter((path) => path.endsWith('.map'))).toEqual([])
      },
      BUILD_MS,
    )
  })
})
