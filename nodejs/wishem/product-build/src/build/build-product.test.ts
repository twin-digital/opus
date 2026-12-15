// @vitest-environment node
import { spawn } from 'node:child_process'
import { isBuiltin } from 'node:module'
import type { ChildProcess } from 'node:child_process'
import type { Readable } from 'node:stream'
import { access, cp, lstat, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, relative, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { makeLayout, NOISE } from '@thrashplay/wishem-construct-manager/script-packages-support'
import type { LayoutPackage } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { DOCKER_REQUIRED_MESSAGE } from '@thrashplay/wishem-renderer-godot'
import { extract } from 'tar'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink } from '@thrashplay/wishem-hub'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { BuildError } from './build-error.js'
import { buildProduct } from './build-product.js'
import type { BuildProductOptions, ProductBuild } from './build-product.js'
import { reapWhenParentDies } from '../run/reap.js'
import { hashOf, RING, RING2, RING2_HASH, RING_HASH, writeAssetProduct } from '../run/asset-product.js'
import type { AssetProductOptions } from '../run/asset-product.js'

const SAMPLE = resolve(import.meta.dirname, '..', '..', '..', 'sample-product')
const MODEL = join(SAMPLE, 'model')
const VIEWS = join(SAMPLE, 'views', 'react')
const SCRIPTS = join(SAMPLE, 'scripts')
const WORKBENCH_MODULE = join(SAMPLE, '..', 'workbench-app', 'src', 'outcome-text.ts')
const README_SOURCE = join(import.meta.dirname, 'readme.txt')
const INPUT_FIXTURE = join(SAMPLE, 'fixtures', 'input-map')
const RUNNER_TYPE = 'ct_9a1c5e20-4b7d-4f3a-8e61-2d0c7b5a9f14'
// Measured: a build takes under 1 s, a test of a run under 1 s, and the file ends in about 8 s.
// Limits: beforeAll 10 s, 8 tests of 10 s, 5 tests of 8 s or 16 s, and 23 tests with the default of 5 s.
const BUILD_MS = 10_000
const RUN_MS = 8_000
// A test with two builds takes under 1 s here. The limit fits a loaded CI runner.
const TWO_BUILDS_MS = 20_000
const FIX = 'Add --replace to replace an earlier build, or select another --out.'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'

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
  let scriptsCopy: string
  const base = (name: string, extra: Partial<BuildProductOptions> = {}): BuildProductOptions => ({
    product: MODEL,
    name,
    stepMs: 50,
    out: join(root, name),
    log: (line) => lines.push(line),
    ...extra,
  })
  /**
   * Writes a folder of scripts in the test folder for the component type of the count.
   */
  const scriptsFolder = async (name: string, code: string, sidecar?: string) => {
    const folder = join(root, name)
    await mkdir(folder)
    await writeFile(join(folder, 'Count.script.json'), sidecar ?? (await readFile(join(SCRIPTS, 'Count.script.json'))))
    await writeFile(join(folder, 'Count.ts'), code)
    return folder
  }
  const refused = async (options: BuildProductOptions) => {
    const error = await buildProduct(options).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(BuildError)
    return error as BuildError
  }

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-build-product-'))
    lines = []
    // The build holds the scripts, so a copy that a test removes after the build must still run.
    scriptsCopy = join(root, 'sample-scripts')
    await cp(SCRIPTS, scriptsCopy, { recursive: true })
    build = await buildProduct(
      base('sample-product', {
        productScripts: scriptsCopy,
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
        'construct.mjs',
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
    expect(lines).toContain('wishem: 4 component types, 1 entity')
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
    const all = [...build.modules.page, ...build.modules.run, ...build.modules.construct]

    expect(all.length).toBeGreaterThan(0)
    expect(all.filter((id) => /\/(?:workbench|workbench-app|command)\//.test(id))).toEqual([])
    expect(build.modules.page.some((id) => id.endsWith('/hub/src/hub.ts'))).toBe(false)
    expect(build.modules.construct.some((id) => id.endsWith('/product-construct.ts'))).toBe(true)
    expect(build.modules.construct.some((id) => id.endsWith('/sample-scripts/Count.ts'))).toBe(true)
    const manager = build.modules.construct
      .filter((id) => /\/construct-manager\/(?:src|dist)\//.test(id))
      .map((id) => id.replace(/^.*\/construct-manager\/(?:src|dist)\//, ''))
      .sort()
    expect(manager).toEqual([
      'child-ended.ts',
      'ids.ts',
      'process-bytes.ts',
      'product-construct.ts',
      'reaper.ts',
      'script-process.ts',
      'secret-guard.ts',
      'task-process-child.ts',
      'task-process.ts',
    ])
  })

  it('holds no module of a script and no module of the hub in run.mjs', async () => {
    const run = await readFile(join(build.folder, 'run.mjs'), 'utf8')

    expect(build.modules.run.length).toBeGreaterThan(0)
    expect(build.modules.run.some((id) => id.endsWith('/run/main.ts'))).toBe(true)
    const held = (pattern: RegExp) =>
      build.modules.run
        .filter((id) => pattern.test(id))
        .map((id) => id.replace(/^.*\/(?:hub|construct-manager|update)\/(?:src|dist)\//, ''))
        .sort()
    // The task process of run.mjs holds these modules of construct-manager, the module of `SECRET_MISSING` of update, and no module of the hub.
    expect(held(/\/construct-manager\//)).toEqual([
      'child-ended.ts',
      'reaper.ts',
      'script-process.ts',
      'secret-guard.ts',
      'task-process.ts',
    ])
    expect(held(/\/hub\//)).toEqual([])
    expect(held(/\/update\//)).toEqual(['run-task.ts'])
    expect(held(/\/sample-product\/|\/node_modules\/ws\/|\/sample-scripts\//)).toEqual([])
    expect(run).not.toMatch(/\brunTask\b/)
    expect(run).not.toContain('time/advance')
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
    'refuses scripts that cannot be loaded, and writes no file',
    async () => {
      const folder = join(root, 'no-code-scripts')
      await mkdir(folder)
      await writeFile(join(folder, 'Count.script.json'), '{}')
      const options = base('no-code', { productViews: VIEWS, productScripts: folder })

      const error = await refused(options)

      expect(error.reason).toBe('product-scripts')
      expect(error.lines).toEqual([
        'wishem: the product scripts are not correct: Count.script.json: the script has no code file Count.ts',
      ])
      expect(await exists(options.out)).toBe(false)
    },
    RUN_MS,
  )

  it(
    'refuses a script that Node.js cannot strip, with an enum that Vite accepts, and writes no file',
    async () => {
      const folder = await scriptsFolder(
        'enum-scripts',
        'enum Step { One = 1 }\nexport default { start: () => Step.One }\n',
      )
      const options = base('enum', { productViews: VIEWS, productScripts: folder })
      // The environment of the test can give Node.js the flag that makes an enum work.
      vi.stubEnv('NODE_OPTIONS', '')

      try {
        const error = await refused(options)

        expect(error.reason).toBe('product-scripts')
        expect(error.lines[0]).toMatch(
          /^wishem: the product scripts are not correct: Count\.ts: the code file cannot be loaded: /,
        )
        expect(await exists(options.out)).toBe(false)
        expect(await exists(`${options.out}.tar.gz`)).toBe(false)
      } finally {
        vi.unstubAllEnvs()
      }
    },
    RUN_MS,
  )

  /**
   * Runs `node run.mjs` of a build until it prints the link line, calls `inspect`, and ends the process group.
   * With `play`, the link client sends `time/set-running` with `running` true first (a build with a page waits for the player).
   */
  const running = async (
    folder: string,
    inspect: (link: RemoteLink, lines: string[]) => Promise<void>,
    play = false,
  ): Promise<void> => {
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
    const output: string[] = []
    try {
      const linkUrl = await new Promise<string>((done, fail) => {
        const timer = setTimeout(() => {
          fail(new Error(`no link line:\n${output.join('\n')}`))
        }, RUN_MS / 2)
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
      const link = await openLink(await webSocketChannel(new WebSocket(linkUrl)), [
        { id: 'viewer', kind: 'output' },
        { id: 'input', kind: 'input' },
      ])
      try {
        if (play) {
          await link.ports.input.submit({ type: 'time/set-running', payload: { running: true } })
        }
        await inspect(link, output)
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

  const eventually = async (what: string, check: () => boolean) => {
    await vi.waitFor(
      () => {
        if (!check()) {
          throw new Error(`Timeout while waiting for: ${what}`)
        }
      },
      { timeout: RUN_MS / 2, interval: 50 },
    )
  }

  it(
    'holds the scripts in construct.mjs, with no scripts folder, and runs them from the build',
    { timeout: RUN_MS },
    async () => {
      const files = await names(build.folder)
      const construct = await readFile(join(build.folder, 'construct.mjs'), 'utf8')
      await rm(scriptsCopy, { recursive: true, force: true })

      expect(files.some((file) => file.startsWith('scripts/'))).toBe(false)
      expect(construct).toContain('time/advance')

      await running(
        build.folder,
        async (link) => {
          const count = () =>
            Number(new RegExp(`"${COUNT_FIELD}":(\\d+)`).exec(JSON.stringify(link.ports.viewer.read().store))?.[1] ?? 0)
          await eventually('the count grows', () => count() > 0)
        },
        true,
      )
    },
  )

  it(
    'prints the fault line and pauses the time when a handler of the build throws',
    { timeout: RUN_MS * 2 },
    async () => {
      const folder = await scriptsFolder(
        'throwing-scripts',
        "export default { 'time/advance': () => { throw new Error('boom') } }\n",
      )
      const built = await buildProduct(base('throwing', { productScripts: folder }))

      await running(built.folder, async (link, output) => {
        await eventually('the fault line', () =>
          output.includes('wishem: the script Count failed at the event time/advance: boom'),
        )
        await eventually('the paused time', () => !(link.ports.viewer.read().time as { running: boolean }).running)
        expect(Object.keys(link.ports.viewer.read()).sort()).toEqual(['store', 'tasks', 'time', 'update'])
      })
    },
  )

  it.each(['run.mjs', 'construct.mjs'])('bundles each package into %s, so that it imports no package', async (file) => {
    const text = await readFile(join(build.folder, file), 'utf8')
    const imported = [
      ...text.matchAll(
        /^\s*(?:import|export)\b[^'"\n;]*?\bfrom\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/gm,
      ),
    ].map((match) => match[1] || match[2] || match[3])

    expect(imported.length).toBeGreaterThan(0)
    expect(imported.filter((name) => !isBuiltin(name))).toEqual([])
  })

  it('holds ws in construct.mjs only', () => {
    expect(build.modules.construct.some((id) => id.includes('/node_modules/ws/'))).toBe(true)
    expect(build.modules.run.some((id) => id.includes('/node_modules/ws/'))).toBe(false)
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
    expect(error.lines).toEqual([`wishem: ${out} exists. ${FIX}`])
    expect(await readdir(out)).toEqual(['keep.txt'])
  })

  it(
    'replaces an earlier build, and removes a file that the new build does not write',
    { timeout: TWO_BUILDS_MS },
    async () => {
      const options = base('again', { productViews: VIEWS })
      const first = await buildProduct(options)
      await writeFile(join(first.folder, 'old-only.txt'), 'old')
      await mkdir(join(first.folder, 'old-dir'))
      await writeFile(join(first.folder, 'old-dir', 'a.txt'), 'old')
      await writeFile(join(first.folder, 'run.mjs'), 'stale')

      const second = await buildProduct({ ...options, replace: true })

      expect(await exists(join(second.folder, 'old-only.txt'))).toBe(false)
      expect(await exists(join(second.folder, 'old-dir'))).toBe(false)
      expect(await readFile(join(second.folder, 'run.mjs'), 'utf8')).not.toBe('stale')
      expect(await exists(second.archive)).toBe(true)
    },
  )

  it('replaces an empty folder and an archive with replace', async () => {
    await mkdir(join(root, 'empty-replace'))
    await writeFile(join(root, 'empty-replace.tar.gz'), 'old')

    const built = await buildProduct({ ...base('empty-replace', { productViews: VIEWS }), replace: true })

    expect(await exists(join(built.folder, 'product.json'))).toBe(true)
    expect(await readFile(built.archive, 'utf8')).not.toBe('old')
  })

  it(
    'keeps the earlier build when the model is not correct and replace is set',
    { timeout: TWO_BUILDS_MS },
    async () => {
      const options = base('keep-old', { productViews: VIEWS })
      const first = await buildProduct(options)
      const before = await readFile(join(first.folder, 'run.mjs'), 'utf8')

      const error = await refused({ ...options, replace: true, product: join(root, 'no-model') })

      expect(error.reason).toBe('model')
      expect(await readFile(join(first.folder, 'run.mjs'), 'utf8')).toBe(before)
      expect(await exists(first.archive)).toBe(true)
    },
  )

  it('refuses replace for a folder that is not a build, and changes no file', async () => {
    const out = join(root, 'not-build')
    await mkdir(out)
    await writeFile(join(out, 'keep.txt'), 'keep')
    await writeFile(`${out}.tar.gz`, 'keep')

    const error = await refused({ ...base('not-build', { productViews: VIEWS }), replace: true })

    expect(error.reason).toBe('not-build')
    expect(error.lines).toEqual([`wishem: ${out} is not a Wishem build, so --replace does not remove it`])
    expect(await readdir(out)).toEqual(['keep.txt'])
    expect(await readFile(`${out}.tar.gz`, 'utf8')).toBe('keep')
  })

  it('does not follow a link inside the folder when replace removes a build', { timeout: TWO_BUILDS_MS }, async () => {
    const options = base('link-out', { productViews: VIEWS })
    const first = await buildProduct(options)
    const outside = join(root, 'outside-target')
    await mkdir(outside)
    await writeFile(join(outside, 'keep.txt'), 'keep')
    await symlink(outside, join(first.folder, 'link'))

    const second = await buildProduct({ ...options, replace: true })

    expect(await exists(join(second.folder, 'link'))).toBe(false)
    expect(await readFile(join(outside, 'keep.txt'), 'utf8')).toBe('keep')
  })

  it.each(['product', 'productScripts', 'productViews', 'godotViews'] as const)(
    'refuses replace when the input %s is in the output folder, and changes no file',
    async (option) => {
      const name = `input-${option}`
      const options = base(name, { productViews: VIEWS })
      const first = await buildProduct(options)
      const sources = { product: MODEL, productScripts: SCRIPTS, productViews: VIEWS, godotViews: VIEWS }
      const input = join(first.folder, 'inner-input')
      await cp(sources[option], input, { recursive: true })
      const before = await names(first.folder)

      const error = await refused({
        ...options,
        replace: true,
        isDockerAvailable: () => true,
        [option]: input,
      })

      expect(error.reason).toBe('not-build')
      expect(error.lines).toEqual([`wishem: ${input} is in ${first.folder}, so --replace does not remove it`])
      expect(await names(first.folder)).toEqual(before)
      expect(await exists(first.archive)).toBe(true)
    },
    BUILD_MS,
  )

  it(
    'refuses replace when an input is a link to a folder in the output folder',
    { timeout: TWO_BUILDS_MS },
    async () => {
      const options = base('input-link', { productViews: VIEWS })
      const first = await buildProduct(options)
      const outside = join(root, 'input-link-outside')
      await symlink(join(first.folder, 'model'), outside)
      const before = await names(first.folder)

      const error = await refused({ ...options, replace: true, product: outside })

      expect(error.reason).toBe('not-build')
      expect(error.lines).toEqual([`wishem: ${outside} is in ${first.folder}, so --replace does not remove it`])
      expect(await names(first.folder)).toEqual(before)
    },
  )

  it('refuses replace when --out is a link to a build, and keeps the target', { timeout: TWO_BUILDS_MS }, async () => {
    const target = await buildProduct(base('link-target', { productViews: VIEWS }))
    const out = join(root, 'link-to-build')
    await symlink(target.folder, out)
    const before = await names(target.folder)

    const error = await refused({ ...base('link-to-build', { productViews: VIEWS }), replace: true })

    expect(error.reason).toBe('not-build')
    expect(error.lines).toEqual([`wishem: ${out} is a link. Select a folder for --out.`])
    expect(await names(target.folder)).toEqual(before)
  })

  it.each([false, true])('refuses --out as a link to an empty folder, replace %s', async (replace) => {
    const name = `link-empty-${String(replace)}`
    const target = join(root, `${name}-target`)
    await mkdir(target)
    const out = join(root, name)
    await symlink(target, out)

    const error = await refused({ ...base(name, { productViews: VIEWS }), replace })

    expect(error.reason).toBe('not-build')
    expect(error.lines).toEqual([`wishem: ${out} is a link. Select a folder for --out.`])
    expect(await readdir(target)).toEqual([])
  })

  it.each(['product.json', 'run.mjs'])('refuses replace for a folder with only %s', async (file) => {
    const name = `only-${file}`
    const out = join(root, name)
    await mkdir(out)
    await writeFile(join(out, file), 'keep')

    const error = await refused({ ...base(name, { productViews: VIEWS }), replace: true })

    expect(error.reason).toBe('not-build')
    expect(error.lines).toEqual([`wishem: ${out} is not a Wishem build, so --replace does not remove it`])
    expect(await readdir(out)).toEqual([file])
  })

  it('removes the link of <out>.tar.gz and keeps the file that it points to', { timeout: TWO_BUILDS_MS }, async () => {
    const options = base('archive-link', { productViews: VIEWS })
    const first = await buildProduct(options)
    const user = join(root, 'archive-link-user.txt')
    await writeFile(user, 'keep')
    await rm(first.archive)
    await symlink(user, first.archive)

    const second = await buildProduct({ ...options, replace: true })

    expect(await readFile(user, 'utf8')).toBe('keep')
    expect(await readFile(second.archive)).not.toEqual(Buffer.from('keep'))
    expect((await lstat(second.archive)).isFile()).toBe(true)
  })

  it('refuses replace when <out>.tar.gz is a folder, and keeps its files', { timeout: TWO_BUILDS_MS }, async () => {
    const options = base('archive-dir', { productViews: VIEWS })
    const first = await buildProduct(options)
    await rm(first.archive)
    await mkdir(first.archive)
    await writeFile(join(first.archive, 'keep.txt'), 'keep')
    const before = await names(first.folder)

    const error = await refused({ ...options, replace: true })

    expect(error.reason).toBe('not-build')
    expect(error.lines).toEqual([`wishem: ${first.archive} is not an archive, so --replace does not remove it`])
    expect(await readdir(first.archive)).toEqual(['keep.txt'])
    expect(await names(first.folder)).toEqual(before)
  })

  it('refuses an archive that exists, and writes no folder', async () => {
    await writeFile(join(root, 'taken.tar.gz'), 'keep')
    const options = base('taken', { productViews: VIEWS })

    const error = await refused(options)

    expect(error.reason).toBe('exists')
    expect(error.lines).toEqual([`wishem: ${options.out}.tar.gz exists. ${FIX}`])
    expect(await exists(options.out)).toBe(false)
  })

  it(
    'writes no archive when a handler imports a module of the workbench',
    async () => {
      const folder = await scriptsFolder(
        'workbench-scripts',
        `export default { start: async () => (await import(${JSON.stringify(WORKBENCH_MODULE)})).default }\n`,
      )
      const options = base('with-workbench', { productViews: VIEWS, productScripts: folder })

      const error = await refused(options)

      expect(error.reason).toBe('workbench-module')
      expect(error.lines[0]).toContain(WORKBENCH_MODULE)
      expect(error.lines[0]).toMatch(/^wishem: the build holds \S+, which is not part of a product$/)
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

  describe('a product with an asset', () => {
    const assetProduct = async (name: string, options: AssetProductOptions = {}) => {
      const folder = join(root, name)
      await writeAssetProduct(folder, options)
      return folder
    }

    it('holds the asset file, the map, and the entry of its hash only, and no hidden store', async () => {
      const product = await assetProduct('asset-product')

      const built = await buildProduct(base('asset-out', { product }))

      const files = await names(built.folder)
      expect(files).toEqual(
        expect.arrayContaining(['model/assets/ring.png', 'model/asset-files.json', 'model/state.json', 'bytes.json']),
      )
      expect(files.some((file) => file.startsWith('model/.wishem/'))).toBe(false)
      expect(new Uint8Array(await readFile(join(built.folder, 'model', 'assets', 'ring.png')))).toEqual(RING)
      const entries = JSON.parse(await readFile(join(built.folder, 'bytes.json'), 'utf8')) as Record<string, unknown>
      expect(Object.keys(entries)).toEqual([RING_HASH])
      expect(entries[RING_HASH]).toMatchObject({ mediaType: 'image/png', size: RING.length, width: 2, height: 2 })
      expect(Object.keys(entries)).not.toContain(RING2_HASH)
      expect(built.modules.run.filter((id) => id.includes('/node_modules/image-size/'))).toEqual([])
      expect(built.modules.construct.filter((id) => id.includes('/node_modules/image-size/'))).toEqual([])
      expect(await readFile(join(built.folder, 'THIRD-PARTY-NOTICES.txt'), 'utf8')).not.toContain('image-size')
    })

    it('refuses an asset file that holds other bytes than state.json names, and names the file', async () => {
      const product = await assetProduct('asset-edited', { file: RING2 })
      const options = base('asset-edited-out', { product })

      const error = await refused(options)

      expect(error.reason).toBe('model')
      expect(error.lines.join('\n')).toContain('assets/ring.png')
      expect(await exists(options.out)).toBe(false)
      expect(await exists(`${options.out}.tar.gz`)).toBe(false)
    })

    it('refuses a map that names a missing asset file, and names the file', async () => {
      const product = await assetProduct('asset-missing', { file: null })
      const options = base('asset-missing-out', { product })

      const error = await refused(options)

      expect(error.lines.join('\n')).toContain('assets/ring.png')
      expect(await exists(options.out)).toBe(false)
      expect(await exists(`${options.out}.tar.gz`)).toBe(false)
    })

    it('refuses a hash that no file holds, and names the asset, the component, the field, and the hash', async () => {
      const lost = hashOf(new Uint8Array([1, 2, 3]))
      const product = await assetProduct('asset-lost', { hash: lost, file: null, hidden: [RING2] })
      const options = base('asset-lost-out', { product })

      const error = await refused(options)

      expect(error.lines).toContain(
        `wishem: problem in asset-files.json: The asset file "assets/ring.png" of the asset a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f, the component c_00000000-0000-4000-8000-0000000000a1, and the field "bytes" of "Image" does not exist, and no file of the hidden store holds bytes with the hash "${lost}"`,
      )
      expect(await exists(options.out)).toBe(false)
    })

    it('writes no bytes.json for the sample product', async () => {
      expect(await exists(join(build.folder, 'bytes.json'))).toBe(false)
    })
  })

  describe('a product with packages', () => {
    const NOT_INSTALLED = (name: string) =>
      `wishem: the package ${name} of product/package.json is not installed. Start the workbench to install the packages, then build again.`

    /**
     * Makes `<root>/<name>/product/scripts` with the sample scripts and a `package.json` with `manifest`.
     */
    const projectScripts = async (name: string, manifest: object, workspace = true) => {
      const project = join(root, name)
      const folder = join(project, 'product', 'scripts')
      await mkdir(folder, { recursive: true })
      await cp(SCRIPTS, folder, { recursive: true })
      if (workspace) {
        await writeFile(join(project, 'pnpm-workspace.yaml'), 'packages:\n  - product\n')
      }
      await writeFile(join(project, 'product', 'package.json'), JSON.stringify(manifest))
      return folder
    }

    /**
     * Makes a hand-made layout with `packages` and the sample scripts, and gives the scripts folder.
     */
    const installedScripts = async (name: string, packages: readonly LayoutPackage[]) => {
      const project = join(root, name)
      await mkdir(project)
      await makeLayout(project, packages)
      const folder = join(project, 'product', 'scripts')
      await cp(SCRIPTS, folder, { recursive: true })
      return { project, folder }
    }

    const expectNoFile = async (options: BuildProductOptions) => {
      expect(await exists(options.out)).toBe(false)
      expect(await exists(`${options.out}.tar.gz`)).toBe(false)
    }

    it(
      'stops with the line of a package that is not installed, before a check of the scripts and before a file',
      async () => {
        const folder = await projectScripts('with-packages', { dependencies: { late: '1.0.0', later: '1.0.0' } })
        await writeFile(join(folder, 'Count.ts'), 'throw new Error("the scripts are not loaded")\n')
        const options = base('with-packages-out', { productScripts: folder })

        const error = await refused(options)

        expect(error.reason).toBe('packages')
        expect(error.lines).toEqual([NOT_INSTALLED('late'), NOT_INSTALLED('later')])
        await expectNoFile(options)
      },
      BUILD_MS,
    )

    it(
      'stops for a real folder in product/node_modules',
      async () => {
        const { project, folder } = await installedScripts('real-folder', [
          NOISE,
          { name: 'second', side: 'product', code: '' },
        ])
        await rm(join(project, 'product', 'node_modules', 'noise'))
        await mkdir(join(project, 'product', 'node_modules', 'noise'))
        await writeFile(join(project, 'product', 'node_modules', 'noise', 'package.json'), '{"name":"noise"}')
        const options = base('real-folder-out', { productScripts: folder })

        const error = await refused(options)

        expect(error.reason).toBe('packages')
        expect(error.lines).toEqual([NOT_INSTALLED('noise')])
        await expectNoFile(options)
      },
      BUILD_MS,
    )

    it(
      'stops for a link to the folder .pnpm itself, and for a link to a folder that does not exist',
      async () => {
        const { project, folder } = await installedScripts('pnpm-link', [
          NOISE,
          { name: 'second', side: 'product', code: '' },
        ])
        const modules = join(project, 'product', 'node_modules')
        await rm(join(modules, 'noise'))
        await symlink(join('..', '..', 'node_modules', '.pnpm'), join(modules, 'noise'))
        await rm(join(modules, 'second'))
        await symlink(
          join('..', '..', 'node_modules', '.pnpm', 'second@1.0.0', 'node_modules', 'gone'),
          join(modules, 'second'),
        )
        const options = base('pnpm-link-out', { productScripts: folder })

        const error = await refused(options)

        expect(error.reason).toBe('packages')
        expect(error.lines).toEqual([NOT_INSTALLED('noise'), NOT_INSTALLED('second')])
        await expectNoFile(options)
      },
      BUILD_MS,
    )

    it(
      'builds a product with only devDependencies that are not installed',
      async () => {
        const folder = await projectScripts('dev-packages', { devDependencies: { noise: '1.0.0' } })

        const built = await buildProduct(base('dev-packages-out', { productScripts: folder }))

        expect(await exists(join(built.folder, 'run.mjs'))).toBe(true)
      },
      BUILD_MS,
    )

    it(
      'builds a product with empty dependencies',
      async () => {
        const folder = await projectScripts('empty-packages', { dependencies: {} })

        const built = await buildProduct(base('empty-packages-out', { productScripts: folder }))

        expect(await exists(join(built.folder, 'run.mjs'))).toBe(true)
      },
      BUILD_MS,
    )

    it(
      'builds a scripts folder that is not in a project, also when a package.json has dependencies',
      async () => {
        const folder = await projectScripts('no-workspace', { dependencies: { noise: '1.0.0' } }, false)

        const built = await buildProduct(base('no-workspace-out', { productScripts: folder }))

        expect(await exists(join(built.folder, 'run.mjs'))).toBe(true)
      },
      BUILD_MS,
    )

    it.each(['pnpm-workspace.yaml', 'product/package.json'])(
      'says that a folder with no %s is not a Wishem project',
      async (missing) => {
        const name = `no-project-${basename(missing)}`
        const folder = await projectScripts(name, {})
        const project = join(root, name)
        await rm(join(project, missing))
        await writeFile(
          join(folder, 'Count.ts'),
          "import { task } from '@thrashplay/wishem-scripts'\n\nexport default { 'time/advance': () => (typeof task === 'function' ? undefined : {}) }\n",
        )
        const options = base(`${name}-out`, { productScripts: folder, productViews: VIEWS })

        const error = await refused(options)

        expect(error.reason).toBe('product-scripts')
        expect(error.lines).toEqual([`wishem: ${project} is not a Wishem project: ${missing} does not exist`])
        await expectNoFile(options)
      },
      BUILD_MS,
    )
  })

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
      expect(error.lines).toEqual([`wishem: ${options.out}.tar.gz exists. ${FIX}`])
    })

    it('refuses an output path that is a file, and keeps the file', async () => {
      const options = base('out-file', { productViews: VIEWS })
      await writeFile(options.out, 'keep')

      const error = await refused(options)

      expect(error.reason).toBe('exists')
      expect(error.lines).toEqual([`wishem: ${options.out} exists. ${FIX}`])
      expect(await readFile(options.out, 'utf8')).toBe('keep')
    })

    it('passes on an error of the output path that is not a missing file', async () => {
      const file = join(root, 'not-a-folder')
      await writeFile(file, 'x')

      const logged: string[] = []

      const error: unknown = await buildProduct(
        base('x', { out: join(file, 'sub'), productViews: VIEWS, log: (line) => logged.push(line) }),
      ).catch((caught: unknown) => caught)

      expect(error).not.toBeInstanceOf(BuildError)
      expect((error as NodeJS.ErrnoException).code).toBe('ENOTDIR')
      expect(logged).toEqual([])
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

      expect(log).toHaveLength(3)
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

describe('buildProduct with input maps', () => {
  let root: string
  let map: Record<string, unknown>
  let count = 0

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-build-input-map-'))
    map = JSON.parse(await readFile(join(INPUT_FIXTURE, 'views', 'Runner.input.json'), 'utf8')) as typeof map
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  /**
   * A copy of the views of the fixture whose input maps are `files`.
   */
  const viewsWith = async (files: Record<string, unknown>) => {
    count += 1
    const views = join(root, `views-${String(count)}`)
    await cp(join(INPUT_FIXTURE, 'views'), views, { recursive: true })
    await rm(join(views, 'Runner.input.json'))
    for (const [name, content] of Object.entries(files)) {
      await writeFile(join(views, name), typeof content === 'string' ? content : JSON.stringify(content))
    }
    return views
  }

  const options = (productViews: string): BuildProductOptions => ({
    product: join(INPUT_FIXTURE, 'model'),
    productScripts: join(INPUT_FIXTURE, 'scripts'),
    productViews,
    name: 'runner',
    stepMs: 50,
    out: join(root, `out-${String(count)}`),
  })

  const refusedLines = async (productViews: string) => {
    const given = options(productViews)
    const error = await buildProduct(given).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(BuildError)
    expect((error as BuildError).reason).toBe('views')
    expect(await exists(given.out)).toBe(false)
    expect(await exists(`${given.out}.tar.gz`)).toBe(false)
    expect(await exists(`${given.out}.building`)).toBe(false)
    return (error as BuildError).lines
  }

  const tab = () => ({ ...map, actions: { sword: { button: ['Tab'] } } })

  it('refuses a map with a wrong key, with the line of the spec, and writes no file', async () => {
    expect(await refusedLines(await viewsWith({ 'Runner.input.json': tab() }))).toEqual([
      'wishem: the input map Runner is not correct: The key "Tab" is not a valid key name.',
    ])
  })

  it('ignores an editor lock, a dot file, and a link, and has a line only for a map that is not correct', async () => {
    const views = await viewsWith({ 'Runner.input.json': tab(), '._Runner.input.json': map })
    await symlink('missing', join(views, '.#Runner.input.json'))
    await symlink(join(views, 'Runner.input.json'), join(views, 'Linked.input.json'))

    expect(await refusedLines(views)).toEqual([
      'wishem: the input map Runner is not correct: The key "Tab" is not a valid key name.',
    ])
  })

  it('prints a control character of a problem as an escape', async () => {
    const bad = { ...map, actions: { sword: { button: ['Tab\u0085x'] } } }

    expect(await refusedLines(await viewsWith({ 'Runner.input.json': bad }))).toEqual([
      'wishem: the input map Runner is not correct: The key "Tab\\u{85}x" is not a valid key name.',
    ])
  })

  it('refuses a wrong file name in a views folder that holds only that file', async () => {
    const views = join(root, 'only-map')
    await mkdir(views)
    await writeFile(join(views, 'player-input.input.json'), JSON.stringify(map))

    expect(await refusedLines(views)).toEqual([
      'wishem: the input map player-input is not correct: The name "player-input" is not a valid name.',
    ])
  })

  it('refuses a file that is not JSON', async () => {
    expect(await refusedLines(await viewsWith({ 'Runner.input.json': '{ not json' }))).toEqual([
      'wishem: the input map Runner is not correct: The file is not JSON.',
    ])
  })

  it('refuses the second map of a component type in the order of the names', async () => {
    expect(await refusedLines(await viewsWith({ 'Second.input.json': map, 'Runner.input.json': map }))).toEqual([
      `wishem: the input map Second is not correct: The component type ${RUNNER_TYPE} already has the input map Runner.`,
    ])
  })

  it('gives a file with a wrong name no component type, so only that file has a line', async () => {
    expect(await refusedLines(await viewsWith({ 'Old-Runner.input.json': map, 'Runner.input.json': map }))).toEqual([
      'wishem: the input map Old-Runner is not correct: The name "Old-Runner" is not a valid name.',
    ])
  })

  it('refuses a component type that the model does not have, and gives a line for each problem', async () => {
    const missing = 'ct_00000000-0000-4000-8000-000000000000'
    const views = await viewsWith({
      'Ghost.input.json': { ...map, componentType: missing },
      'Runner.input.json': tab(),
    })

    expect(await refusedLines(views)).toEqual([
      'wishem: the input map Runner is not correct: The key "Tab" is not a valid key name.',
      `wishem: the input map Ghost is not correct: The component type ${missing} does not exist.`,
    ])
  })

  it(
    'puts the input map into the page bundle',
    async () => {
      const built = await buildProduct(options(await viewsWith({ 'Runner.input.json': map })))

      expect(built.modules.page.some((id) => id.endsWith('/Runner.input.json'))).toBe(true)
      const files = await names(join(built.folder, 'page'))
      const texts = await Promise.all(files.map((file) => readFile(join(built.folder, 'page', file), 'utf8')))
      expect(texts.some((text) => text.includes('player-input') && text.includes('ArrowRight'))).toBe(true)
    },
    BUILD_MS,
  )
})
