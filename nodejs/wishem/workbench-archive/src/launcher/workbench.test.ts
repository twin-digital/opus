import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nodeVersionProblem } from './node-version.js'
import { USAGE } from './usage.js'
import {
  parseWorkbenchArgs,
  prepareProject,
  projectPackages,
  runWorkbenchCommand,
  workbenchOptions,
  type ProjectPackages,
  type ProjectWorkbenchOptions,
} from './workbench.js'
import { WORKSPACE_FILES } from './workspace.js'

const started = vi.hoisted((): { options: unknown[] } => ({ options: [] }))

vi.mock('@thrashplay/wishem-workbench-app/scripts/start.js', () => ({
  runWorkbench: (options: unknown) => {
    started.options.push(options)
    return Promise.resolve()
  },
}))

const root = '/install/root'

describe('workbenchOptions', () => {
  it('maps a project to the options of runWorkbench', () => {
    const project = {
      root: '/p',
      workbenchModel: '/p/workbench/model',
      workbenchViews: '/p/workbench/views/react',
      productModel: '/p/product/model',
      productViews: '/p/product/views/react',
      productScripts: '/p/product/scripts',
      productTests: '/p/product/tests',
      workbenchScripts: '/p/workbench/scripts',
    }
    expect(workbenchOptions(project, { port: 5000, hubPort: 6000 }, root)).toEqual({
      model: '/p/workbench/model',
      views: '/p/workbench/views/react',
      product: '/p/product/model',
      productScripts: '/p/product/scripts',
      productViews: '/p/product/views/react',
      productTests: '/p/product/tests',
      scripts: '/p/workbench/scripts',
      project: { root: '/p' },
      port: 5000,
      hubPort: 6000,
      viewTypes: false,
      writeViews: true,
      cacheDir: join('/p', '.wishem', 'vite'),
      sessions: join('/p', '.wishem', 'sessions'),
      serveFolders: [root, '/p'],
    })
  })

  it('leaves out productScripts when the project has none', () => {
    const options = workbenchOptions(
      {
        root: '/p',
        workbenchModel: '/p/w',
        workbenchViews: '/p/wv',
        productModel: '/p/m',
        productViews: '/p/v',
        productTests: '/p/t',
      },
      { port: 0, hubPort: 0 },
      root,
    )
    expect(options).not.toHaveProperty('productScripts')
    expect(options.port).toBe(0)
  })

  it('leaves out scripts when the project has no workbench scripts', () => {
    const options = workbenchOptions(
      {
        root: '/p',
        workbenchModel: '/p/w',
        workbenchViews: '/p/wv',
        productModel: '/p/m',
        productViews: '/p/v',
        productTests: '/p/t',
      },
      { port: 0, hubPort: 0 },
      root,
    )
    expect(options).not.toHaveProperty('scripts')
    expect(options).not.toHaveProperty('noScripts')
  })
})

describe('parseWorkbenchArgs', () => {
  it('uses the defaults', () => {
    expect(parseWorkbenchArgs([])).toEqual({ folder: undefined, port: 5173, hubPort: 4747 })
  })

  it('reads the folder and the ports', () => {
    expect(parseWorkbenchArgs(['my-game', '--port', '0', '--hub-port', '12'])).toEqual({
      folder: 'my-game',
      port: 0,
      hubPort: 12,
    })
  })

  it.each([
    ['--port', 'x'],
    ['--port', '70000'],
    ['--hub-port', '1.5'],
  ])('refuses %s %s', (name, value) => {
    expect(() => parseWorkbenchArgs([name, value])).toThrow(`${name} must be a number from 0 to 65535`)
  })

  it('refuses a second folder', () => {
    expect(() => parseWorkbenchArgs(['a', 'b'])).toThrow()
  })
})

describe('runWorkbenchCommand', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const failure = async (args: string[]) => {
    const lines: string[] = []
    vi.spyOn(console, 'error').mockImplementation((line: string) => {
      lines.push(line)
    })
    vi.spyOn(process, 'exit').mockImplementation((code) => {
      throw new Error(`exit ${String(code)}`)
    })
    const error = await runWorkbenchCommand(args).catch((caught: unknown) => caught)
    return { lines, error }
  }

  it('prints the error and the usage for an unknown option, and ends with exit code 2', async () => {
    const { lines, error } = await failure(['--nope'])
    expect((error as Error).message).toBe('exit 2')
    expect(lines[0]).toMatch(/^wishem: Unknown option '--nope'/)
    expect(lines.slice(1)).toEqual([USAGE])
  })

  it('prints the error and the usage for a port that is not a number', async () => {
    const { lines, error } = await failure(['--port', 'x'])
    expect((error as Error).message).toBe('exit 2')
    expect(lines).toEqual(['wishem: --port must be a number from 0 to 65535', USAGE])
  })

  it('prints no usage for a folder that is not a project', async () => {
    const { lines, error } = await failure(['/nonexistent-wishem-folder'])
    expect((error as Error).message).toBe('exit 1')
    expect(lines).toHaveLength(1)
  })
})

const PACKAGES = join(import.meta.dirname, '..', '..', 'tests', 'fixtures', 'packages')
const TEST_PNPM = join(import.meta.dirname, '..', '..', 'tests', 'fixtures', 'test-pnpm.mjs')
const HOLD_FORCE_PNPM = join(import.meta.dirname, '..', '..', 'tests', 'fixtures', 'hold-force-pnpm.mjs')
const BIN = join(import.meta.dirname, '..', '..', 'bin', 'wishem.js')
const INSTALLED = 'wishem: the packages are installed'
const STARTS = 'The workbench starts with the packages that node_modules holds.'

/**
 * A real install takes about 2 seconds. Each wait is far longer, and shorter than the test timeout.
 */
const TEST_MS = 90_000
const WAIT_MS = 20_000

const folders: string[] = []
const servers: Server[] = []
const groups: number[] = []
const pids: number[] = []

const kill = (pid: number, signal: NodeJS.Signals) => {
  try {
    process.kill(pid, signal)
  } catch {
    // The process has ended.
  }
}

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Waits until the process is gone. The test gets no exit event, because the process is not a child of the test.
 */
const untilGone = async (pid: number, ms: number) => {
  await vi.waitFor(
    () => {
      if (isAlive(pid)) {
        throw new Error(`The process ${String(pid)} is still alive after ${String(ms)} ms.`)
      }
    },
    { timeout: ms, interval: 25 },
  )
}

const temp = async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-workbench-unit-'))
  folders.push(folder)
  return folder
}

/**
 * A port on which nothing listens.
 */
const closedPort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address !== null ? address.port : 0
      server.close(() => {
        resolve(port)
      })
    })
    server.on('error', reject)
  })

describe('the start of the workbench with pnpm', () => {
  beforeEach(async () => {
    vi.stubEnv('pnpm_config_store_dir', await temp())
    vi.stubEnv('pnpm_config_cache_dir', await temp())
    vi.stubEnv('pnpm_config_registry', `http://127.0.0.1:${String(await closedPort())}/`)
  })

  afterEach(async () => {
    for (const group of groups.splice(0)) {
      kill(-group, 'SIGKILL')
    }
    for (const pid of pids.splice(0)) {
      kill(pid, 'SIGKILL')
    }
    for (const server of servers.splice(0)) {
      server.close()
    }
    vi.unstubAllEnvs()
    for (const folder of folders.splice(0)) {
      await rm(folder, { recursive: true, force: true })
    }
  })

  /**
   * A project of an earlier version: two model folders and no workspace file.
   */
  const earlierProject = async (gitignore?: string) => {
    const root = await temp()
    await mkdir(join(root, 'workbench', 'model'), { recursive: true })
    await mkdir(join(root, 'product', 'model'), { recursive: true })
    if (gitignore !== undefined) {
      await writeFile(join(root, '.gitignore'), gitignore)
    }
    return root
  }

  const prepare = async (root: string, signal?: AbortSignal) => {
    const lines: string[] = []
    let links: unknown
    let first: unknown
    const outcome = await prepareProject(
      root,
      (line) => {
        lines.push(line)
      },
      signal,
      (found) => {
        links = found
      },
      (result) => {
        first = result
      },
    )
    return { outcome, lines, links, first }
  }

  /**
   * Listens on a Unix socket. The test pnpm tells there that it holds.
   */
  const holds = async () => {
    const path = join(await temp(), 'events.sock')
    let resolveHold: (pid: number) => void = () => undefined
    const held = new Promise<number>((resolve) => {
      resolveHold = resolve
    })
    const server = createServer((socket) => {
      let text = ''
      socket.on('data', (chunk: Buffer) => {
        text += chunk.toString()
      })
      socket.on('end', () => {
        const [line, pid] = text.split('\n')
        if (line === 'test pnpm holds') {
          pids.push(Number(pid))
          resolveHold(Number(pid))
        }
      })
    })
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(path, resolve))
    vi.stubEnv('WISHEM_TEST_PNPM', TEST_PNPM)
    vi.stubEnv('WISHEM_TEST_PNPM_EVENTS', path)
    return { held }
  }

  const within = <T>(what: string, promise: Promise<T>, ms: number) =>
    Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        setTimeout(() => {
          reject(new Error(`Timeout while waiting for: ${what}`))
        }, ms).unref()
      }),
    ])

  describe('prepareProject', () => {
    it(
      'gives the result of the start install: ok, and the message and the lines of a failure',
      async () => {
        const root = await earlierProject()
        expect((await prepare(root)).first).toEqual({ ok: true })
        await writeFile(
          join(root, 'product', 'package.json'),
          JSON.stringify({ name: 'product', dependencies: { 'is-odd': '1.0.0' } }),
        )
        const failed = await prepare(root)
        expect(failed.first).toMatchObject({ ok: false, message: 'pnpm ended with the exit code 1.' })
        const lines = (failed.first as { lines: string[] }).lines
        expect(lines.some((line) => line.includes('ERR_PNPM_META_FETCH_FAIL'))).toBe(true)
      },
      TEST_MS,
    )

    it(
      'makes an earlier project a workspace, prints one line, and installs',
      async () => {
        const root = await earlierProject('build/')
        const first = await prepare(root)
        expect(first.outcome).toBe('ready')
        expect(first.lines).toEqual([
          'wishem: the project is a pnpm workspace now: wrote pnpm-workspace.yaml, workbench/package.json, product/package.json, .gitignore',
          'wishem: install the packages with pnpm 11.25.0',
          INSTALLED,
        ])
        expect(await readFile(join(root, 'pnpm-workspace.yaml'), 'utf8')).toBe(WORKSPACE_FILES['pnpm-workspace.yaml'])
        const second = await prepare(root)
        expect(second.lines).toEqual(['wishem: install the packages with pnpm 11.25.0', INSTALLED])
      },
      TEST_MS,
    )

    it(
      'installs a package of the product and prints the two lines of the install',
      async () => {
        const root = await earlierProject()
        await writeFile(
          join(root, 'product', 'package.json'),
          JSON.stringify({ name: 'product', dependencies: { noise: `file:${join(PACKAGES, 'noise')}` } }),
        )
        const { lines } = await prepare(root)
        expect(lines.slice(-2)).toEqual(['wishem: install the packages with pnpm 11.25.0', INSTALLED])
        expect(existsSync(join(root, 'product', 'node_modules', 'noise', 'index.js'))).toBe(true)
        expect(await readFile(join(root, 'pnpm-lock.yaml'), 'utf8')).toContain('noise')
      },
      TEST_MS,
    )

    it(
      'warns about each lockfile of a different package manager, at each start, and changes none',
      async () => {
        const root = await earlierProject()
        await writeFile(join(root, 'yarn.lock'), 'y')
        await writeFile(join(root, 'product', 'package-lock.json'), '{}')
        const warning = (path: string) =>
          `wishem: warning: the project has ${path}. Wishem installs the packages with pnpm and does not read this file.`
        for (let count = 0; count < 2; count++) {
          const { lines } = await prepare(root)
          expect(lines.filter((line) => line.includes('warning'))).toEqual([
            warning('yarn.lock'),
            warning('product/package-lock.json'),
          ])
          expect(lines.at(-1)).toBe(INSTALLED)
        }
        expect(await readFile(join(root, 'yarn.lock'), 'utf8')).toBe('y')
        expect(await readFile(join(root, 'product', 'package-lock.json'), 'utf8')).toBe('{}')
      },
      TEST_MS,
    )

    it(
      'prints the lines of pnpm and the warning for a failed install, and still gives ready',
      async () => {
        const root = await earlierProject()
        await writeFile(
          join(root, 'product', 'package.json'),
          JSON.stringify({ name: 'product', dependencies: { 'is-odd': '1.0.0' } }),
        )
        const { outcome, lines } = await prepare(root)
        expect(outcome).toBe('ready')
        expect(
          lines.some((line) => line.startsWith('wishem: pnpm: ') && line.includes('ERR_PNPM_META_FETCH_FAIL')),
        ).toBe(true)
        expect(lines.at(-1)).toBe(`wishem: warning: the install of the packages failed (exit code 1). ${STARTS}`)
      },
      TEST_MS,
    )

    it(
      'stops the install at the limit of WISHEM_TEST_INSTALL_LIMIT_MS and gives ready',
      async () => {
        const { held } = await holds()
        vi.stubEnv('WISHEM_TEST_INSTALL_LIMIT_MS', '2000')
        const root = await earlierProject()
        const { outcome, lines } = await within('the limit', prepare(root), WAIT_MS)
        const pid = await within('the hold point', held, WAIT_MS)
        expect(outcome).toBe('ready')
        expect(lines.at(-1)).toBe(`wishem: warning: the install of the packages did not end in 2 seconds. ${STARTS}`)
        await untilGone(pid, WAIT_MS)
      },
      TEST_MS,
    )

    it(
      'makes the folders of the read paths after the install, and warns about no link',
      async () => {
        const root = await earlierProject()
        const { lines } = await prepare(root)
        for (const path of ['product/node_modules', 'workbench/node_modules', 'node_modules/.pnpm']) {
          expect(existsSync(join(root, path))).toBe(true)
        }
        expect(lines.filter((line) => line.includes('the link'))).toEqual([])
        const again = await prepare(root)
        expect(again.lines).toEqual(['wishem: install the packages with pnpm 11.25.0', INSTALLED])
      },
      TEST_MS,
    )

    it(
      'warns about a link in a side that leads out of the project',
      async () => {
        const root = await earlierProject()
        const outside = await realpath(await temp())
        await writeFile(
          join(root, 'product', 'package.json'),
          JSON.stringify({ name: 'product', dependencies: { x: `link:${outside}` } }),
        )
        const { lines, links } = await prepare(root)
        expect(lines.slice(-2)).toEqual([
          INSTALLED,
          `wishem: warning: the link product/node_modules/x leads to ${outside}, which is outside the project. The scripts of product/ import no package.`,
        ])
        expect(links).toEqual([{ path: 'product/node_modules/x', target: outside, side: 'product' }])
      },
      TEST_MS,
    )

    it(
      'warns about a link in .pnpm that leads out of the project',
      async () => {
        const root = await earlierProject()
        const outside = await realpath(await temp())
        const withLink = await temp()
        await writeFile(
          join(withLink, 'package.json'),
          JSON.stringify({ name: 'with-link', version: '1.0.0', dependencies: { y: `link:${outside}` } }),
        )
        await writeFile(
          join(root, 'product', 'package.json'),
          JSON.stringify({ name: 'product', dependencies: { 'with-link': `file:${withLink}` } }),
        )
        const { lines } = await prepare(root)
        const warnings = lines.filter((line) => line.startsWith('wishem: warning: the link '))
        expect(warnings).toHaveLength(1)
        expect(warnings[0]).toMatch(
          new RegExp(
            `^wishem: warning: the link node_modules/\\.pnpm/[^ ]+/node_modules/y leads to ${outside}, which is outside the project\\. The scripts of the project import no package\\.$`,
          ),
        )
        expect(lines.at(-1)).toBe(warnings[0])
      },
      TEST_MS,
    )

    it(
      'gives signal and stops pnpm when the signal aborts at the hold point',
      async () => {
        const { held } = await holds()
        const root = await earlierProject()
        const controller = new AbortController()
        const done = prepare(root, controller.signal)
        const pid = await within('the hold point', held, WAIT_MS)
        controller.abort()
        const { outcome } = await within('the end of the install', done, WAIT_MS)
        expect(outcome).toBe('signal')
        await untilGone(pid, WAIT_MS)
      },
      TEST_MS,
    )
  })

  describe.skipIf(nodeVersionProblem(process.versions.node) !== undefined)('wishem workbench as a process', () => {
    /**
     * Starts `wishem workbench` in its own process group.
     */
    const startWorkbench = (root: string) => {
      const lines: string[] = []
      const child = spawn(process.execPath, [BIN, 'workbench', root, '--port', '0', '--hub-port', '0'], {
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          PATH: process.env.PATH ?? '',
          HOME: process.env.HOME ?? tmpdir(),
          pnpm_config_store_dir: process.env.pnpm_config_store_dir ?? '',
          pnpm_config_cache_dir: process.env.pnpm_config_cache_dir ?? '',
          pnpm_config_registry: process.env.pnpm_config_registry ?? '',
          WISHEM_TEST_PNPM: TEST_PNPM,
          WISHEM_TEST_PNPM_EVENTS: process.env.WISHEM_TEST_PNPM_EVENTS ?? '',
        },
      })
      if (child.pid !== undefined) {
        groups.push(child.pid)
      }
      for (const stream of [child.stdout, child.stderr]) {
        stream.on('data', (chunk: Buffer) => {
          lines.push(
            ...chunk
              .toString()
              .split('\n')
              .filter((line) => line !== ''),
          )
        })
      }
      const exit = new Promise<number | null>((resolve) => {
        child.on('close', resolve)
      })
      return { child, lines, exit }
    }

    it.each(['SIGTERM', 'SIGINT'] as const)(
      'ends with exit code 0 and leaves no process for %s at the hold point of the install',
      async (signal) => {
        const { held } = await holds()
        const root = await earlierProject('build/')
        const workbench = startWorkbench(root)
        const pid = await within('the hold point', held, WAIT_MS)
        expect(isAlive(pid)).toBe(true)
        workbench.child.kill(signal)
        expect(await within('the end of the command', workbench.exit, WAIT_MS)).toBe(0)
        await untilGone(pid, WAIT_MS)
        expect(workbench.lines).toEqual([
          'wishem: the project is a pnpm workspace now: wrote pnpm-workspace.yaml, workbench/package.json, product/package.json, .gitignore',
          'wishem: install the packages with pnpm 11.25.0',
        ])
      },
      TEST_MS,
    )
  })
  describe('the packages of the project', () => {
    const lastOptions = () => started.options.at(-1) as ProjectWorkbenchOptions

    it(
      'passes packages from runWorkbenchCommand: the root, the workspace text, the .npmrc text, and the result of the start install',
      async () => {
        const root = await earlierProject()
        await writeFile(join(root, '.npmrc'), 'fund=false\n')
        started.options.length = 0
        await runWorkbenchCommand([root])
        const packages = lastOptions().packages
        expect(packages).toMatchObject({
          root,
          workspaceText: WORKSPACE_FILES['pnpm-workspace.yaml'],
          npmrcText: 'fund=false\n',
          first: { ok: true },
        })
      },
      TEST_MS,
    )

    it(
      'makes product/tests in a project of an earlier version and gives it as productTests',
      async () => {
        const root = await earlierProject()
        expect(existsSync(join(root, 'product', 'tests'))).toBe(false)
        started.options.length = 0
        await runWorkbenchCommand([root])
        expect(existsSync(join(root, 'product', 'tests'))).toBe(true)
        expect(lastOptions().productTests).toBe(join(root, 'product', 'tests'))
      },
      TEST_MS,
    )

    it(
      'makes workbench/views/react in a project of an earlier version and gives it as views',
      async () => {
        const root = await earlierProject()
        expect(existsSync(join(root, 'workbench', 'views', 'react'))).toBe(false)
        started.options.length = 0
        await runWorkbenchCommand([root])
        expect(existsSync(join(root, 'workbench', 'views', 'react'))).toBe(true)
        expect(lastOptions().views).toBe(join(root, 'workbench', 'views', 'react'))
        expect(lastOptions().writeViews).toBe(true)
      },
      TEST_MS,
    )

    it(
      'keeps the files of an existing product/tests',
      async () => {
        const root = await earlierProject()
        await mkdir(join(root, 'product', 'tests'))
        await writeFile(join(root, 'product', 'tests', 'a.playtest.json'), '{}')
        await runWorkbenchCommand([root])
        expect(await readFile(join(root, 'product', 'tests', 'a.playtest.json'), 'utf8')).toBe('{}')
      },
      TEST_MS,
    )

    it(
      'runs the install of packages with --force and the run phase, and stops it at the signal',
      async () => {
        const { held } = await holds()
        vi.stubEnv('WISHEM_TEST_PNPM', HOLD_FORCE_PNPM)
        const root = await earlierProject()
        started.options.length = 0
        await runWorkbenchCommand([root])
        const packages = lastOptions().packages as ProjectPackages
        const controller = new AbortController()
        const done = packages.install({ force: true, signal: controller.signal })
        const pid = await within('the hold point of the forced install', held, WAIT_MS)
        controller.abort()
        expect(await within('the end of the install', done, WAIT_MS)).toEqual({ ok: false, stopped: true })
        await untilGone(pid, WAIT_MS)
      },
      TEST_MS,
    )

    it(
      'passes view: the metadata of a package from the pinned pnpm in the root of the project, with a stop at the signal',
      async () => {
        const root = await earlierProject()
        const script = join(await temp(), 'fake-pnpm.mjs')
        await writeFile(
          script,
          [
            "import { writeFileSync } from 'node:fs'",
            "writeFileSync('cwd.txt', process.cwd())",
            "console.log(JSON.stringify({ version: '2.0.0', versions: ['2.0.0'], dist: { unpackedSize: 9 } }))",
            '',
          ].join('\n'),
        )
        vi.stubEnv('WISHEM_TEST_PNPM', script)
        started.options.length = 0
        await runWorkbenchCommand([root])
        const packages = lastOptions().packages as ProjectPackages
        expect(await packages.view({ name: 'pkg', range: '^2.0.0', signal: new AbortController().signal })).toEqual({
          ok: true,
          version: '2.0.0',
          size: 9,
          dependencies: 0,
          installScript: false,
          published: null,
        })
        expect(await readFile(join(root, 'cwd.txt'), 'utf8')).toBe(await realpath(root))
        const stopped = new AbortController()
        stopped.abort()
        expect(await packages.view({ name: 'pkg', range: '^2.0.0', signal: stopped.signal })).toEqual({
          ok: false,
          reason: 'The view was stopped.',
        })
      },
      TEST_MS,
    )

    it(
      'gives the message and the lines of a failed install, and prints the warning of the run phase',
      async () => {
        const root = await earlierProject()
        await writeFile(
          join(root, 'product', 'package.json'),
          JSON.stringify({ name: 'product', dependencies: { 'is-odd': '1.0.0' } }),
        )
        await prepare(root)
        const lines: string[] = []
        const packages = projectPackages(root, { ok: true }, undefined, (line) => {
          lines.push(line)
        })
        const run = await within(
          'the install',
          packages.install({ force: false, signal: new AbortController().signal }),
          WAIT_MS,
        )
        expect(run).toMatchObject({ ok: false, message: 'pnpm ended with the exit code 1.' })
        expect(lines.at(-1)).toBe(
          'wishem: warning: the install of the packages failed (exit code 1). The workbench keeps the packages that node_modules holds.',
        )
      },
      TEST_MS,
    )
  })
})
