// @vitest-environment node
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { access, cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'
import { makeLayout, PNG } from '@thrashplay/wishem-construct-manager/script-packages-support'
import type { LayoutPackage } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import { extract } from 'tar'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { reapWhenParentDies } from '../run/reap.js'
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

/** The Node.js binaries of the runs: `WISHEM_TEST_NODES` (separated by `path.delimiter`), else this one. */
const NODES = (process.env.WISHEM_TEST_NODES ?? '').split(delimiter).filter((node) => node !== '')
if (NODES.length === 0) {
  NODES.push(process.execPath)
}

const MARKER = 'noise-fixture-code'

const STEP_NOISE: LayoutPackage = {
  name: 'noise',
  side: 'product',
  code: `export const step = () => ({ marker: '${MARKER}', value: 2 }).value\nexport const noise = () => 42\n`,
}
const UNUSED: LayoutPackage = { name: 'unused', side: 'product', code: "export const unusedMarker = 'unused-code'\n" }

/** The script `Count` that adds `step()` of `noise` to the count at each tick. */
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

/** Runs `node run.mjs --port 0` with `node` in `folder`, and calls `inspect` with the link and the process. */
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

/** Gives the counts that the port shows, in order, when it has shown `length` distinct counts. */
const countsOf = (link: Awaited<ReturnType<typeof openLink>>, length: number): Promise<number[]> =>
  new Promise<number[]>((done, fail) => {
    const counts: number[] = []
    const timer = setTimeout(() => {
      fail(new Error(`no ${length} counts, only ${counts.join(', ')}`))
    }, WAIT_MS)
    const see = () => {
      const count = countOf(link)
      if (counts.at(-1) !== count) {
        counts.push(count)
      }
      if (counts.length >= length) {
        clearTimeout(timer)
        done(counts)
      }
    }
    link.ports.viewer.subscribe(see)
    see()
  })

describe('buildProduct with product packages', () => {
  let root: string
  const lines: string[] = []

  /** Makes the project `<root>/<name>` by hand and gives its scripts folder. */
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
})
