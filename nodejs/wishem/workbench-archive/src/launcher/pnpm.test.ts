import { spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, readdirSync, realpathSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  INSTALL_ARGS,
  installMessage,
  installPackages,
  pnpmBin,
  type InstallOptions,
  type InstallResult,
} from './pnpm.js'
import { WORKSPACE_FILES, writeWorkspace } from './workspace.js'

const spawned = vi.hoisted((): { children: ChildProcess[]; failSpawn: boolean } => ({ children: [], failSpawn: false }))

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>()
  return {
    ...actual,
    // The tests end each pnpm process that they start. A flag makes the program not exist.
    spawn: ((command: string, ...rest: unknown[]) => {
      const child = (actual.spawn as (...args: unknown[]) => ChildProcess)(
        spawned.failSpawn ? '/nonexistent/wishem-test-program' : command,
        ...rest,
      )
      spawned.children.push(child)
      return child
    }) as typeof actual.spawn,
  }
})

const PACKAGES = join(import.meta.dirname, '..', '..', 'tests', 'fixtures', 'packages')
const TEST_PNPM = join(import.meta.dirname, '..', '..', 'tests', 'fixtures', 'test-pnpm.mjs')
const RECORD_PNPM = join(import.meta.dirname, '..', '..', 'tests', 'fixtures', 'record-pnpm.mjs')
const PNPM_VERSION = '11.25.0'

/** The time that a real install needs is about 2 seconds. Each wait is far longer, and shorter than the test timeout. */
const INSTALL_LIMIT_MS = 40_000
const TEST_MS = 60_000

const folders: string[] = []
const servers: Server[] = []
const holdPids: number[] = []

afterEach(async () => {
  for (const child of spawned.children.splice(0)) {
    child.kill('SIGKILL')
  }
  for (const pid of holdPids.splice(0)) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      // The process has ended.
    }
  }
  for (const server of servers.splice(0)) {
    server.close()
  }
  spawned.failSpawn = false
  vi.unstubAllEnvs()
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

const temp = async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-pnpm-unit-'))
  folders.push(folder)
  return folder
}

/** A port on which nothing listens. */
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

/** No test calls the npm registry: the store is in a temporary folder and the registry is a closed port. */
beforeEach(async () => {
  vi.stubEnv('pnpm_config_store_dir', await temp())
  vi.stubEnv('pnpm_config_registry', `http://127.0.0.1:${String(await closedPort())}/`)
})

const fixture = (name: string) => `file:${join(PACKAGES, name)}`

const manifest = (extra: Record<string, unknown>) =>
  `${JSON.stringify({ name: 'product', private: true, type: 'module', dependencies: {}, devDependencies: {}, ...extra }, null, 2)}\n`

const project = async (dependencies: Record<string, string> = {}, extra: Record<string, unknown> = {}) => {
  const root = await temp()
  await writeWorkspace(root)
  await writeFile(join(root, 'product', 'package.json'), manifest({ dependencies, ...extra }))
  return root
}

const install = async (root: string, limitMs = INSTALL_LIMIT_MS, extra: Partial<InstallOptions> = {}) => {
  const lines: string[] = []
  const result = await installPackages({
    root,
    limitMs,
    ...extra,
    log: (line) => {
      lines.push(line)
    },
  })
  return { result, lines }
}

const WORKBENCH_STARTS = 'The workbench starts with the packages that node_modules holds.'

describe('pnpmBin', () => {
  it('finds bin/pnpm.mjs of the pinned package and its version', () => {
    const { file, version } = pnpmBin()
    expect(file.endsWith(join('pnpm', 'bin', 'pnpm.mjs'))).toBe(true)
    expect(existsSync(file)).toBe(true)
    expect(version).toBe(PNPM_VERSION)
  })

  it('names the same version as the dependency of the package', async () => {
    const own = JSON.parse(await readFile(join(import.meta.dirname, '..', '..', 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
    }
    expect(own.dependencies.pnpm).toBe(pnpmBin().version)
    expect(own.dependencies.pnpm).toMatch(/^\d+\.\d+\.\d+$/)
  })
})

describe('INSTALL_ARGS', () => {
  it('has the options of an install and the options of the layout', () => {
    expect(INSTALL_ARGS).toEqual([
      '--ignore-scripts',
      '--ignore-pnpmfile',
      '--no-frozen-lockfile',
      '--prefer-offline',
      '--pm-on-fail=ignore',
      '--config.confirm-modules-purge=false',
      '--fetch-retries=1',
      '--fetch-retry-mintimeout=1000',
      '--fetch-retry-maxtimeout=1000',
      '--reporter=append-only',
      '--config.minimum-release-age-strict=true',
      '--config.node-linker=isolated',
      '--config.enable-global-virtual-store=false',
      '--config.virtual-store-dir=node_modules/.pnpm',
      '--config.modules-dir=node_modules',
      '--config.public-hoist-pattern=',
      '--config.shamefully-hoist=false',
      '--config.hoist-workspace-packages=false',
      '--config.hoist=false',
    ])
  })
})

describe('installPackages with the pinned pnpm', () => {
  it(
    'installs a file: package for the product and writes the lockfile',
    async () => {
      const root = await project({ noise: fixture('noise') })
      const { result, lines } = await install(root)
      expect(result).toEqual({ ok: true })
      expect(lines).toEqual([
        `wishem: install the packages with pnpm ${PNPM_VERSION}`,
        'wishem: the packages are installed',
      ])
      expect(existsSync(join(root, 'product', 'node_modules', 'noise', 'index.js'))).toBe(true)
      const lock = await readFile(join(root, 'pnpm-lock.yaml'), 'utf8')
      expect(lock).toContain('noise')
      expect(lock).toMatch(/^ {2}product:$/m)
      expect(lock).toMatch(/^ {2}workbench:/m)
    },
    TEST_MS,
  )

  it(
    'installs a project with no package',
    async () => {
      const root = await project()
      const { result } = await install(root)
      expect(result).toEqual({ ok: true })
    },
    TEST_MS,
  )

  const SETTINGS: Record<string, string> = {
    pnpm_config_enable_global_virtual_store: 'true',
    pnpm_config_node_linker: 'hoisted',
    pnpm_config_shamefully_hoist: 'true',
    pnpm_config_virtual_store_dir: '.moved',
    pnpm_config_modules_dir: 'moved_modules',
    pnpm_config_public_hoist_pattern: '*',
    pnpm_config_hoist_workspace_packages: 'true',
    pnpm_config_hoist: 'true',
  }

  const expectPinnedLayout = async (settings: Record<string, string>) => {
    const root = await project({ noise: fixture('noise'), png: fixture('png') })
    for (const [name, value] of Object.entries(settings)) {
      vi.stubEnv(name, value)
    }
    const { result } = await install(root)
    expect(result).toEqual({ ok: true })
    const virtualStore = realpathSync(join(root, 'node_modules', '.pnpm'))
    const link = realpathSync(join(root, 'product', 'node_modules', 'noise'))
    expect(link.startsWith(`${virtualStore}${sep}`)).toBe(true)
    expect(readdirSync(join(root, 'node_modules'))).not.toContain('noise')
    expect(readdirSync(join(root, 'node_modules'))).not.toContain('png')
    expect(existsSync(join(virtualStore, 'node_modules'))).toBe(false)
    expect(existsSync(join(root, '.moved'))).toBe(false)
    expect(existsSync(join(root, 'moved_modules'))).toBe(false)
    expect(existsSync(join(root, 'product', 'moved_modules'))).toBe(false)
  }

  it(
    'links the packages below node_modules/.pnpm of the project when the environment moves the layout',
    async () => {
      await expectPinnedLayout(SETTINGS)
    },
    TEST_MS,
  )

  it.each(Object.keys(SETTINGS))(
    'keeps the layout when the environment sets only %s',
    async (name) => {
      await expectPinnedLayout({ [name]: SETTINGS[name] })
    },
    TEST_MS,
  )

  it(
    'makes no node_modules/.pnpm/node_modules folder',
    async () => {
      const root = await project({ noise: fixture('noise') })
      const { result } = await install(root)
      expect(result).toEqual({ ok: true })
      expect(existsSync(join(root, 'node_modules', '.pnpm', 'node_modules'))).toBe(false)
    },
    TEST_MS,
  )

  it(
    'fails the load of a package that imports a package of the other side',
    async () => {
      const root = await project({ reexport: fixture('reexport') })
      await writeFile(
        join(root, 'workbench', 'package.json'),
        manifest({ name: 'workbench', dependencies: { png: fixture('png') } }),
      )
      const { result } = await install(root)
      expect(result).toEqual({ ok: true })
      const run = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('reexport')"], {
        cwd: join(root, 'product'),
        encoding: 'utf8',
      })
      expect(run.status).not.toBe(0)
      expect(run.stderr).toContain('ERR_MODULE_NOT_FOUND')
      expect(run.stderr).toContain("Cannot find package 'png'")
    },
    TEST_MS,
  )

  it(
    'links no workspace package when the workspace file has no hoistWorkspacePackages line',
    async () => {
      const root = await project({ noise: fixture('noise') })
      await writeFile(
        join(root, 'pnpm-workspace.yaml'),
        WORKSPACE_FILES['pnpm-workspace.yaml'].replace('hoistWorkspacePackages: false\n', ''),
      )
      vi.stubEnv('pnpm_config_hoist_workspace_packages', 'true')
      const { result } = await install(root)
      expect(result).toEqual({ ok: true })
      expect(existsSync(join(root, 'node_modules', '.pnpm', 'node_modules'))).toBe(false)
    },
    TEST_MS,
  )

  it(
    'runs no code of a pnpmfile of the project',
    async () => {
      const root = await project({ noise: fixture('noise') })
      const marker = join(root, 'pnpmfile-ran.txt')
      const code = `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(marker)}, 'ran')\nexport const hooks = {}\n`
      await writeFile(join(root, '.pnpmfile.mjs'), code)
      await writeFile(
        join(root, '.pnpmfile.cjs'),
        `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'ran')\nmodule.exports = { hooks: {} }\n`,
      )
      const { result } = await install(root)
      expect(result).toEqual({ ok: true })
      expect(existsSync(marker)).toBe(false)
    },
    TEST_MS,
  )

  it(
    'runs no install script of a package, also when allowBuilds gives it true, in two installs',
    async () => {
      const ran = join(await temp(), 'ran.txt')
      vi.stubEnv('WISHEM_RAN_FILE', ran)
      const root = await project({ 'with-script': fixture('with-script') })
      const workspace = `${WORKSPACE_FILES['pnpm-workspace.yaml'].replace('allowBuilds: {}\n', '')}allowBuilds:\n  "with-script@${fixture('with-script')}": true\n`
      await writeFile(join(root, 'pnpm-workspace.yaml'), workspace)
      for (let count = 0; count < 2; count++) {
        const { result, lines } = await install(root)
        expect(result).toEqual({ ok: true })
        expect(lines.at(-1)).toBe('wishem: the packages are installed')
        expect(existsSync(ran)).toBe(false)
        expect(await readFile(join(root, 'pnpm-workspace.yaml'), 'utf8')).toBe(workspace)
      }
      expect(existsSync(join(root, 'product', 'node_modules', 'with-script', 'index.js'))).toBe(true)
    },
    TEST_MS,
  )

  it(
    'runs no lifecycle script of a package.json of the project',
    async () => {
      const ran = join(await temp(), 'ran.txt')
      vi.stubEnv('WISHEM_RAN_FILE', ran)
      const script = `node -e "require('node:fs').appendFileSync(process.env.WISHEM_RAN_FILE, 'ran')"`
      const scripts = { preinstall: script, install: script, postinstall: script, prepare: script }
      const root = await project({ noise: fixture('noise') }, { scripts })
      await writeFile(join(root, 'workbench', 'package.json'), manifest({ name: 'workbench', scripts }))
      const { result } = await install(root)
      expect(result).toEqual({ ok: true })
      expect(existsSync(ran)).toBe(false)
    },
    TEST_MS,
  )

  it(
    'uses the pinned pnpm and downloads no pnpm for a packageManager field of a different version',
    async () => {
      const root = await project({ noise: fixture('noise') }, { packageManager: 'pnpm@10.0.0' })
      const { result } = await install(root)
      expect(result).toEqual({ ok: true })
      expect(existsSync(join(root, 'product', 'node_modules', 'noise'))).toBe(true)
    },
    TEST_MS,
  )

  it(
    'writes the lockfile for a changed package.json when CI is true',
    async () => {
      const root = await project({ noise: fixture('noise') })
      expect((await install(root)).result).toEqual({ ok: true })
      vi.stubEnv('CI', 'true')
      await writeFile(
        join(root, 'product', 'package.json'),
        manifest({ dependencies: { noise: fixture('noise'), png: fixture('png') } }),
      )
      const { result } = await install(root)
      expect(result).toEqual({ ok: true })
      expect(await readFile(join(root, 'pnpm-lock.yaml'), 'utf8')).toContain('png')
    },
    TEST_MS,
  )

  it(
    'fails in a few seconds with the lines of pnpm for a package that the store lacks and a registry that is down',
    async () => {
      const root = await project({ 'is-odd': '1.0.0' })
      const started = Date.now()
      const { result, lines } = await install(root, INSTALL_LIMIT_MS)
      expect(result).toMatchObject({ ok: false, reason: 'exit', code: 1 })
      expect(Date.now() - started).toBeLessThan(15_000)
      expect(lines[0]).toBe(`wishem: install the packages with pnpm ${PNPM_VERSION}`)
      expect(lines.some((line) => line.startsWith('wishem: pnpm: ') && line.includes('ERR_PNPM_META_FETCH_FAIL'))).toBe(
        true,
      )
      expect(lines.at(-1)).toBe(
        `wishem: warning: the install of the packages failed (exit code 1). ${WORKBENCH_STARTS}`,
      )
    },
    TEST_MS,
  )
})

describe('the arguments of pnpm', () => {
  const recorded = async (options: Partial<InstallOptions>) => {
    const file = join(await temp(), 'args.jsonl')
    vi.stubEnv('WISHEM_TEST_PNPM', RECORD_PNPM)
    vi.stubEnv('WISHEM_TEST_PNPM_ARGS', file)
    const root = await project({ noise: fixture('noise') })
    const { result } = await install(root, INSTALL_LIMIT_MS, options)
    expect(result).toEqual({ ok: true })
    return (await readFile(file, 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as string[])
  }

  it(
    'are install and the options, with the strict release age, and no name or range',
    async () => {
      expect(await recorded({})).toEqual([['install', ...INSTALL_ARGS]])
    },
    TEST_MS,
  )

  it(
    'have --force after install for a forced install, and also the strict release age',
    async () => {
      const [args] = await recorded({ force: true, phase: 'run' })
      expect(args).toEqual(['install', '--force', ...INSTALL_ARGS])
      expect(args).toContain('--config.minimum-release-age-strict=true')
    },
    TEST_MS,
  )
})

describe('installMessage', () => {
  it('names the exit code', () => {
    expect(installMessage({ ok: false, reason: 'exit', code: 1, lines: [] })).toBe('pnpm ended with the exit code 1.')
  })

  it('names the limit in seconds', () => {
    expect(installMessage({ ok: false, reason: 'limit', lines: [] })).toBe('The install did not end in 300 seconds.')
    expect(installMessage({ ok: false, reason: 'limit', lines: [] }, 2000)).toBe(
      'The install did not end in 2 seconds.',
    )
  })

  it('names the message of a pnpm that does not start', () => {
    expect(installMessage({ ok: false, reason: 'spawn', message: 'spawn x ENOENT', lines: [] })).toBe(
      'pnpm did not start: spawn x ENOENT.',
    )
  })

  it('says that a signal stopped the install', () => {
    expect(installMessage({ ok: false, reason: 'signal', lines: [] })).toBe('The install was stopped.')
  })
})

describe('installPackages while the workbench runs', () => {
  it(
    'prints the sentence of the run phase for each result that is not ok, and the last 20 lines in the result',
    async () => {
      const script = join(await temp(), 'fail.mjs')
      await writeFile(script, "console.error('ERR_PNPM_FETCH_404 missing')\nprocess.exit(1)\n")
      vi.stubEnv('WISHEM_TEST_PNPM', script)
      const root = await project()
      const { result, lines } = await install(root, INSTALL_LIMIT_MS, { phase: 'run' })
      expect(result).toEqual({ ok: false, reason: 'exit', code: 1, lines: ['ERR_PNPM_FETCH_404 missing'] })
      expect(lines.at(-2)).toBe('wishem: pnpm: ERR_PNPM_FETCH_404 missing')
      expect(lines.at(-1)).toBe(
        'wishem: warning: the install of the packages failed (exit code 1). The workbench keeps the packages that node_modules holds.',
      )
    },
    TEST_MS,
  )

  it(
    'prints the run sentence for the limit and for a pnpm that does not start',
    async () => {
      vi.stubEnv('WISHEM_TEST_PNPM', TEST_PNPM)
      const root = await project()
      const limit = await install(root, 1500, { phase: 'run' })
      expect(limit.lines.at(-1)).toBe(
        'wishem: warning: the install of the packages did not end in 1.5 seconds. The workbench keeps the packages that node_modules holds.',
      )
      spawned.failSpawn = true
      const spawnFail = await install(root, INSTALL_LIMIT_MS, { phase: 'run' })
      expect(spawnFail.lines.at(-1)).toMatch(/ The workbench keeps the packages that node_modules holds\.$/)
    },
    TEST_MS,
  )
})

describe('installPackages with the test pnpm', () => {
  /** Listens on a Unix socket. The test pnpm tells there that it holds. */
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
          holdPids.push(Number(pid))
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

  /** Rejects when the promise does not settle in `ms`. Each wait is shorter than the test timeout. */
  const within = <T>(what: string, promise: Promise<T>, ms: number) =>
    Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        setTimeout(() => {
          reject(new Error(`Timeout while waiting for: ${what}`))
        }, ms).unref()
      }),
    ])

  const isAlive = (pid: number) => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }

  it(
    'stops pnpm at the limit and prints the warning with the seconds',
    async () => {
      const { held } = await holds()
      const root = await project()
      const started = Date.now()
      const lines: string[] = []
      const result: InstallResult = await within(
        'the limit',
        installPackages({
          root,
          limitMs: 2000,
          log: (line) => {
            lines.push(line)
          },
        }),
        15_000,
      )
      const pid = await within('the hold point', held, 5000)
      expect(result).toEqual({ ok: false, reason: 'limit', lines: ['test pnpm holds'] })
      expect(Date.now() - started).toBeGreaterThanOrEqual(1900)
      expect(lines).toEqual([
        `wishem: install the packages with pnpm ${PNPM_VERSION}`,
        `wishem: warning: the install of the packages did not end in 2 seconds. ${WORKBENCH_STARTS}`,
      ])
      expect(isAlive(pid)).toBe(false)
    },
    TEST_MS,
  )

  it(
    'stops pnpm at the abort signal, at the hold point of the install',
    async () => {
      const { held } = await holds()
      const root = await project()
      const controller = new AbortController()
      const lines: string[] = []
      const done = installPackages({
        root,
        signal: controller.signal,
        log: (line) => {
          lines.push(line)
        },
      })
      const pid = await within('the hold point', held, 15_000)
      controller.abort()
      expect(await within('the end of the install', done, 15_000)).toEqual({
        ok: false,
        reason: 'signal',
        lines: expect.any(Array) as string[],
      })
      expect(lines).toEqual([`wishem: install the packages with pnpm ${PNPM_VERSION}`])
      expect(isAlive(pid)).toBe(false)
    },
    TEST_MS,
  )

  it(
    'runs no pnpm for a signal that came before the install',
    async () => {
      vi.stubEnv('WISHEM_TEST_PNPM', TEST_PNPM)
      const root = await project()
      const before = spawned.children.length
      const result = await installPackages({ root, signal: AbortSignal.abort(), log: () => undefined })
      expect(result).toEqual({ ok: false, reason: 'signal', lines: [] })
      expect(spawned.children.length).toBe(before)
    },
    TEST_MS,
  )

  it(
    'prints the last 20 lines of the output that are not empty, and the exit code',
    async () => {
      const script = join(await temp(), 'noisy.mjs')
      await writeFile(
        script,
        [
          "for (let i = 1; i <= 15; i++) { console.log('out ' + i); console.log('') }",
          'for (let i = 16; i <= 30; i++) console.error(`err ${i}`)',
          'process.exit(3)',
          '',
        ].join('\n'),
      )
      vi.stubEnv('WISHEM_TEST_PNPM', script)
      const root = await project()
      const { result, lines } = await install(root)
      expect(result).toMatchObject({ ok: false, reason: 'exit', code: 3 })
      const printed = lines.filter((line) => line.startsWith('wishem: pnpm: '))
      expect(result.ok ? [] : result.lines).toEqual(printed.map((line) => line.slice('wishem: pnpm: '.length)))
      expect(printed).toHaveLength(20)
      expect(printed.at(-1)).toBe('wishem: pnpm: err 30')
      expect(printed.every((line) => line.length > 'wishem: pnpm: '.length)).toBe(true)
      expect(lines.at(-1)).toBe(
        `wishem: warning: the install of the packages failed (exit code 3). ${WORKBENCH_STARTS}`,
      )
    },
    TEST_MS,
  )

  it(
    'prints the warning of a pnpm that does not start',
    async () => {
      spawned.failSpawn = true
      const root = await project()
      const { result, lines } = await install(root)
      expect(result).toMatchObject({ ok: false, reason: 'spawn' })
      expect(lines[0]).toBe(`wishem: install the packages with pnpm ${PNPM_VERSION}`)
      expect(lines.at(-1)).toMatch(
        /^wishem: warning: pnpm did not start: .*ENOENT.*\. The workbench starts with the packages that node_modules holds\.$/,
      )
    },
    TEST_MS,
  )
})
