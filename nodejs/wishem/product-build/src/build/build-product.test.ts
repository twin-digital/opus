// @vitest-environment node
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import type { Readable } from 'node:stream'
import { access, cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { DOCKER_REQUIRED_MESSAGE } from '@thrashplay/wishem-renderer-godot'
import { extract } from 'tar'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { BuildError } from './build-error.js'
import { buildProduct } from './build-product.js'
import type { BuildProductOptions, ProductBuild } from './build-product.js'
import { reapWhenParentDies } from '../run/reap.js'

const SAMPLE = resolve(import.meta.dirname, '..', '..', '..', 'sample-product')
const MODEL = join(SAMPLE, 'model')
const VIEWS = join(SAMPLE, 'views', 'react')
// The product code runs in plain Node.js, so it needs the built files.
const CODE = pathToFileURL(join(SAMPLE, 'dist', 'index.js')).href
const README_SOURCE = join(import.meta.dirname, 'readme.txt')
const MANAGER_INDEX = resolve(SAMPLE, '..', 'construct-manager', 'dist', 'index.js')
const BUILD_MS = 120_000
const RUN_MS = 30_000

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  )

const names = async (folder: string) =>
  (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
    .sort()

describe('buildProduct', () => {
  let root: string
  let build: ProductBuild
  let lines: string[]
  const base = (name: string, extra: Partial<BuildProductOptions> = {}): BuildProductOptions => ({
    product: MODEL,
    name,
    stepMs: 50,
    out: join(root, name),
    log: (line) => lines.push(line),
    ...extra,
  })
  const refused = async (options: BuildProductOptions) => {
    const error = await buildProduct(options).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(BuildError)
    return error as BuildError
  }

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-build-product-'))
    lines = []
    build = await buildProduct(
      base('sample-product', {
        productCodeUrl: CODE,
        productViews: VIEWS,
        stepMs: 500,
        out: join(root, 'sample-product'),
      }),
    )
  }, BUILD_MS)

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('writes the files of a build with a page, and no godot folder', async () => {
    const files = await names(build.folder)

    expect(files).toEqual(
      expect.arrayContaining([
        'run.mjs',
        'product.json',
        'README.txt',
        'NOTICE.txt',
        'THIRD-PARTY-NOTICES.txt',
        'page/index.html',
        'model/state.json',
      ]),
    )
    expect(files.some((file) => file.startsWith('model/definitions/'))).toBe(true)
    expect(files.some((file) => file.startsWith('godot/'))).toBe(false)
    expect(build.archive).toBe(`${build.folder}.tar.gz`)
    expect(lines).toContain('wishem: 2 component types, 1 entity')
  })

  it('writes product.json with the name and the step', async () => {
    const text = await readFile(join(build.folder, 'product.json'), 'utf8')

    expect(JSON.parse(text)).toEqual({
      name: 'sample-product',
      stepMs: 500,
      page: true,
      godot: false,
    })
    expect(text.endsWith('}\n')).toBe(true)
  })

  it('writes README.txt with the text of the readme of the builder', async () => {
    expect(await readFile(join(build.folder, 'README.txt'), 'utf8')).toBe(await readFile(README_SOURCE, 'utf8'))
  })

  it('holds no module of the workbench, and no hub in the page', () => {
    const all = [...build.modules.page, ...build.modules.run]

    expect(all.length).toBeGreaterThan(0)
    expect(all.filter((id) => /\/(?:workbench|workbench-app|command)\//.test(id))).toEqual([])
    expect(build.modules.page.some((id) => id.endsWith('/hub/src/hub.ts'))).toBe(false)
    expect(build.modules.run.some((id) => id.endsWith('/product-construct.ts'))).toBe(true)
    expect(build.modules.run.some((id) => id.includes('/sample-product/'))).toBe(true)
  })

  it('names react, react-dom, and ws in the third-party notices', async () => {
    const text = await readFile(join(build.folder, 'THIRD-PARTY-NOTICES.txt'), 'utf8')

    expect(text).toMatch(/^react \d/m)
    expect(text).toMatch(/^react-dom \d/m)
    expect(text).toMatch(/^ws \d/m)
    expect(await readFile(join(build.folder, 'NOTICE.txt'), 'utf8')).toContain('All rights reserved.')
  })

  it(
    'runs from the archive outside the repository, with no node_modules',
    async () => {
      const target = join(root, 'extracted')
      await mkdir(target)
      await extract({ file: build.archive, cwd: target })
      expect(await readdir(target)).toEqual(['sample-product'])
      const folder = join(target, 'sample-product')
      expect(await exists(join(folder, 'node_modules'))).toBe(false)

      const child: ChildProcess = spawn(process.execPath, ['run.mjs', '--port', '0'], {
        cwd: folder,
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      if (child.pid !== undefined) {
        reapWhenParentDies(child.pid)
      }
      const exited = new Promise<void>((done) =>
        child.once('close', () => {
          done()
        }),
      )
      try {
        const pageUrl = await new Promise<string>((done, fail) => {
          const timer = setTimeout(() => {
            fail(new Error('no page line'))
          }, RUN_MS / 2)
          child.once('close', () => {
            fail(new Error('the process ended'))
          })
          createInterface({ input: child.stdout as Readable }).on('line', (line) => {
            const match = /^wishem: page at (\S+)$/.exec(line)
            if (match?.[1] !== undefined) {
              clearTimeout(timer)
              done(match[1])
            }
          })
        })
        const response = await fetch(pageUrl, { signal: AbortSignal.timeout(RUN_MS / 2) })

        expect(response.status).toBe(200)
        expect(await response.text()).toContain('<html')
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
    },
    RUN_MS * 2,
  )

  it('refuses a model that is not correct, and writes no file', async () => {
    const model = join(root, 'bad-model')
    await mkdir(model)
    await writeFile(join(model, 'state.json'), '{ not json')
    const options = base('bad-model-out', { product: model, productViews: VIEWS })

    const error = await refused(options)

    expect(error.reason).toBe('model')
    expect(error.message).toContain('state.json')
    expect(await exists(options.out)).toBe(false)
    expect(await exists(`${options.out}.tar.gz`)).toBe(false)
  })

  it(
    'refuses product code that cannot be loaded, and writes no file',
    async () => {
      const options = base('no-code', {
        productViews: VIEWS,
        productCodeUrl: 'file:///does/not/exist.js',
        productCodeName: './missing.js',
      })

      const error = await refused(options)

      expect(error.reason).toBe('product-code')
      expect(error.lines[0]).toMatch(/^wishem: the product code \.\/missing\.js cannot be loaded: /)
      expect(await exists(options.out)).toBe(false)
    },
    RUN_MS,
  )

  it('bundles each package into run.mjs, so that it imports no package', async () => {
    const run = await readFile(join(build.folder, 'run.mjs'), 'utf8')
    const imported = [...run.matchAll(/\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((match) => match[1])

    expect(imported.length).toBeGreaterThan(0)
    expect(imported.filter((name) => !name.startsWith('node:'))).toEqual([])
    expect(build.modules.run.some((id) => id.includes('/node_modules/ws/'))).toBe(true)
  })

  it('refuses a Godot views folder that does not exist, and writes no file', async () => {
    const missing = join(root, 'no-godot-views')
    const options = base('no-godot-views-out', { godotViews: missing })

    const error = await refused(options)

    expect(error.reason).toBe('views')
    expect(error.lines).toEqual([`wishem: the folder ${missing} does not exist`])
    expect(await exists(options.out)).toBe(false)
    expect(await exists(`${options.out}.tar.gz`)).toBe(false)
  })

  it('refuses product code that has no list behaviors, and writes no file', async () => {
    const code = join(root, 'no-behaviors-code.js')
    await writeFile(code, 'export const behaviors = 5\n')
    const options = base('no-behaviors', { productViews: VIEWS, productCodeUrl: `file://${code}` })

    const error = await refused(options)

    expect(error.reason).toBe('product-code')
    expect(error.lines[0]).toMatch(/^wishem: the product code has no correct list behaviors: /)
    expect(await exists(options.out)).toBe(false)
  })

  it('refuses a views folder with no React view, and writes no file', async () => {
    const views = join(root, 'no-views')
    await mkdir(views)
    await writeFile(join(views, 'G.view.json'), JSON.stringify({ kind: 'godot', componentType: 'ct' }))
    const options = base('no-views-out', { productViews: views })

    const error = await refused(options)

    expect(error.reason).toBe('views')
    expect(error.lines).toEqual([`wishem: the folder ${views} holds no React view`])
    expect(await exists(options.out)).toBe(false)
  })

  it('refuses an output folder that is not empty, and changes no file', async () => {
    const out = join(root, 'full')
    await mkdir(out)
    await writeFile(join(out, 'keep.txt'), 'keep')

    const error = await refused(base('full', { productViews: VIEWS }))

    expect(error.reason).toBe('exists')
    expect(error.lines).toEqual([`wishem: ${out} exists`])
    expect(await readdir(out)).toEqual(['keep.txt'])
  })

  it('refuses an archive that exists, and writes no folder', async () => {
    await writeFile(join(root, 'taken.tar.gz'), 'keep')
    const options = base('taken', { productViews: VIEWS })

    const error = await refused(options)

    expect(error.reason).toBe('exists')
    expect(error.lines).toEqual([`wishem: ${options.out}.tar.gz exists`])
    expect(await exists(options.out)).toBe(false)
  })

  it(
    'writes no archive when the product code holds a module of the workbench',
    async () => {
      const code = join(root, 'workbench-code.js')
      await writeFile(
        code,
        `import { createConstructList } from ${JSON.stringify(MANAGER_INDEX)}\nexport const behaviors = (createConstructList.name, [])\n`,
      )
      const options = base('with-workbench', { productViews: VIEWS, productCodeUrl: `file://${code}` })

      const error = await refused(options)

      expect(error.reason).toBe('workbench-module')
      expect(error.lines[0]).toMatch(
        /^wishem: the build holds \S*construct-manager\/\S+, which is not part of a product$/,
      )
      expect(await exists(`${options.out}.tar.gz`)).toBe(false)
    },
    BUILD_MS,
  )

  it(
    'writes godot/product.pck with a Godot renderer only, and no page',
    async () => {
      const views = join(root, 'godot-views')
      await mkdir(views, { recursive: true })
      const options = base('godot-only', {
        godotViews: views,
        exportPack: async ({ viewsDir, outFile }) => {
          expect(viewsDir).toBe(views)
          await writeFile(outFile, 'pack')
        },
      })

      const built = await buildProduct(options)

      expect(JSON.parse(await readFile(join(built.folder, 'product.json'), 'utf8'))).toMatchObject({
        page: false,
        godot: true,
      })
      expect(await readFile(join(built.folder, 'godot', 'product.pck'), 'utf8')).toBe('pack')
      expect(await exists(join(built.folder, 'page'))).toBe(false)
      expect(lines).toContain(`wishem: Godot pack at ${join(built.folder, 'godot', 'product.pck')}`)
    },
    BUILD_MS,
  )

  it(
    'writes no archive when the export of the pack fails',
    async () => {
      const views = join(root, 'godot-views')
      await mkdir(views, { recursive: true })
      const options = base('godot-fails', {
        godotViews: views,
        exportPack: () => Promise.reject(new Error('wishem-godot: Docker is required. `docker info` failed.')),
      })

      const error = await refused(options)

      expect(error.reason).toBe('godot')
      expect(error.message).toContain('Docker is required')
      expect(await exists(`${options.out}.tar.gz`)).toBe(false)
      expect(await exists(options.out)).toBe(false)
    },
    BUILD_MS,
  )

  it('refuses when Docker is not available, and writes no file', async () => {
    const views = join(root, 'godot-views')
    await mkdir(views, { recursive: true })
    let exported = false
    const options = base('no-docker', {
      godotViews: views,
      isDockerAvailable: () => false,
      exportPack: () => {
        exported = true
        return Promise.resolve()
      },
    })

    const error = await refused(options)

    expect(error.reason).toBe('godot')
    expect(error.lines).toEqual(['wishem-godot: Docker is required. `docker info` failed.'])
    expect(exported).toBe(false)
    expect(await exists(options.out)).toBe(false)
    expect(await exists(`${options.out}.tar.gz`)).toBe(false)
  })

  it(
    'removes the folder that it made when a build fails, and a second build can use the path',
    async () => {
      const views = join(root, 'godot-views')
      await mkdir(views, { recursive: true })
      const options = base('retry', {
        godotViews: views,
        exportPack: () => Promise.reject(new Error('the export failed')),
      })
      await refused(options)
      expect(await exists(options.out)).toBe(false)

      const built = await buildProduct({
        ...options,
        exportPack: async ({ outFile }) => {
          await writeFile(outFile, 'pack')
        },
      })

      expect(await exists(join(built.folder, 'godot', 'product.pck'))).toBe(true)
    },
    BUILD_MS,
  )

  it(
    'keeps an existing empty output folder when a build fails',
    async () => {
      const views = join(root, 'godot-views')
      await mkdir(views, { recursive: true })
      const options = base('empty-out', {
        godotViews: views,
        exportPack: () => Promise.reject(new Error('the export failed')),
      })
      await mkdir(options.out)

      await refused(options)

      expect(await readdir(options.out)).toEqual([])
    },
    BUILD_MS,
  )

  describe('the checks before the first file', () => {
    const copyModel = async (name: string, edit: (state: { entities: { components: unknown[] }[] }) => void) => {
      const model = join(root, name)
      await cp(MODEL, model, { recursive: true })
      const file = join(model, 'state.json')
      const state = JSON.parse(await readFile(file, 'utf8')) as { entities: { components: unknown[] }[] }
      edit(state)
      await writeFile(file, JSON.stringify(state))
      return model
    }

    it('refuses an archive path that is an empty folder', async () => {
      const options = base('archive-folder', { productViews: VIEWS })
      await mkdir(`${options.out}.tar.gz`)

      const error = await refused(options)

      expect(error.reason).toBe('exists')
      expect(error.lines).toEqual([`wishem: ${options.out}.tar.gz exists`])
    })

    it('refuses an output path that is a file, and keeps the file', async () => {
      const options = base('out-file', { productViews: VIEWS })
      await writeFile(options.out, 'keep')

      const error = await refused(options)

      expect(error.reason).toBe('exists')
      expect(error.lines).toEqual([`wishem: ${options.out} exists`])
      expect(await readFile(options.out, 'utf8')).toBe('keep')
    })

    it('passes on an error of the output path that is not a missing file', async () => {
      const file = join(root, 'not-a-folder')
      await writeFile(file, 'x')

      const error: unknown = await buildProduct(base('x', { out: join(file, 'sub'), productViews: VIEWS })).catch(
        (caught: unknown) => caught,
      )

      expect(error).not.toBeInstanceOf(BuildError)
      expect((error as NodeJS.ErrnoException).code).toBe('ENOTDIR')
    })

    it('names the file of a problem of the model, and ends with the line that nothing was built', async () => {
      const model = await copyModel('unknown-type-model', (state) => {
        state.entities[0].components.push({
          id: 'c_00000000-0000-4000-8000-000000000001',
          type: 'ct_unknown',
          enabled: true,
          fields: {},
        })
      })

      const error = await refused(base('unknown-type-out', { product: model, productViews: VIEWS }))

      expect(error.reason).toBe('model')
      expect(error.lines[0]).toMatch(/^wishem: problem in state\.json: /)
      expect(error.lines.at(-1)).toBe('wishem: the model is not correct, so nothing was built')
    })

    it('logs the warnings of the model before a later check refuses', async () => {
      const model = join(root, 'warning-model')
      await cp(MODEL, model, { recursive: true })
      for (const name of await readdir(join(model, 'definitions'))) {
        const file = join(model, 'definitions', name)
        const definition = JSON.parse(await readFile(file, 'utf8')) as { label: string }
        definition.label = 'Same'
        await writeFile(file, JSON.stringify(definition))
      }
      const log: string[] = []

      await refused(
        base('warning-out', {
          product: model,
          productViews: join(root, 'missing-views'),
          log: (line) => log.push(line),
        }),
      )

      expect(log).toHaveLength(1)
      expect(log[0]).toMatch(/^wishem: warning in definitions\/ct_[^:]+\.json: .*same label "Same"/)
    })

    it('names a views folder that does not exist, and a views path that is a file', async () => {
      const missing = join(root, 'missing-views')
      const file = join(root, 'views-file')
      await writeFile(file, 'x')

      const first = await refused(base('views-missing', { productViews: missing }))
      const second = await refused(base('views-file-out', { productViews: file }))

      expect(first.reason).toBe('views')
      expect(first.lines).toEqual([`wishem: the folder ${missing} does not exist`])
      expect(second.lines).toEqual([`wishem: the folder ${file} does not exist`])
    })

    it(
      'names product code that has no correct list of behaviors',
      async () => {
        const code = join(root, 'no-behaviors.js')
        await writeFile(code, 'export const behaviors = "no"\n')

        const error = await refused(base('no-behaviors', { productCodeUrl: `file://${code}` }))

        expect(error.reason).toBe('product-code')
        expect(error.lines[0]).toMatch(/^wishem: the product code has no correct list behaviors: /)
      },
      RUN_MS,
    )
  })

  describe('the Godot pack of a build', () => {
    const godotViews = async () => {
      const views = join(root, 'godot-views')
      await mkdir(views, { recursive: true })
      return views
    }

    it(
      'gives the export the full path of the views, its log, and the file of the pack',
      async () => {
        const views = await godotViews()
        let received = ''
        const log: string[] = []

        await buildProduct(
          base('export-args', {
            godotViews: relative(process.cwd(), views),
            log: (line) => log.push(line),
            exportPack: async ({ viewsDir, outFile, log: exportLog }) => {
              received = viewsDir
              exportLog?.('from the export')
              await writeFile(outFile, 'pack')
            },
          }),
        )

        expect(received).toBe(views)
        expect(log).toContain('from the export')
      },
      BUILD_MS,
    )

    it('gives one line for each line of the message of a failed export', async () => {
      const views = await godotViews()

      const error = await refused(
        base('export-lines', { godotViews: views, exportPack: () => Promise.reject(new Error('first\nsecond')) }),
      )

      expect(error.lines).toEqual(['first', 'second'])
    })

    it('checks Docker with the docker program when the build gets no check and no export', async () => {
      const views = await godotViews()
      const empty = await mkdtemp(join(tmpdir(), 'wishem-no-docker-'))
      const log: string[] = []
      vi.stubEnv('PATH', empty)
      try {
        const error = await refused(base('docker-default', { godotViews: views, log: (line) => log.push(line) }))

        expect(error.reason).toBe('godot')
        expect(error.lines).toEqual([DOCKER_REQUIRED_MESSAGE])
        expect(log).toEqual([])
      } finally {
        vi.unstubAllEnvs()
        await rm(empty, { recursive: true, force: true })
      }
    })

    it(
      'does not check Docker when the build gets an export',
      async () => {
        const views = await godotViews()
        const empty = await mkdtemp(join(tmpdir(), 'wishem-no-docker-'))
        vi.stubEnv('PATH', empty)
        try {
          const built = await buildProduct(
            base('docker-skipped', { godotViews: views, exportPack: (options) => writeFile(options.outFile, 'pack') }),
          )

          expect(await exists(join(built.folder, 'godot', 'product.pck'))).toBe(true)
        } finally {
          vi.unstubAllEnvs()
          await rm(empty, { recursive: true, force: true })
        }
      },
      BUILD_MS,
    )
  })

  it(
    'writes no archive when a module of the workbench is in the page',
    async () => {
      const views = join(root, 'workbench-views')
      const workbench = join(root, 'nodejs', 'wishem', 'workbench', 'src', 'x.ts')
      await mkdir(views, { recursive: true })
      await mkdir(join(workbench, '..'), { recursive: true })
      await writeFile(
        workbench,
        'globalThis.marker = "workbench"\nexport const x = (): string => String(globalThis.marker)\n',
      )
      await writeFile(join(views, 'W.view.json'), JSON.stringify({ kind: 'react', componentType: 'ct' }))
      await writeFile(
        join(views, 'W.tsx'),
        `import { x } from ${JSON.stringify(workbench)}\nexport default () => x()\n`,
      )
      const options = base('page-workbench', { productViews: views })

      const error = await refused(options)

      expect(error.reason).toBe('workbench-module')
      expect(error.lines[0]).toContain(workbench)
      expect(await exists(`${options.out}.tar.gz`)).toBe(false)
    },
    BUILD_MS,
  )
})
