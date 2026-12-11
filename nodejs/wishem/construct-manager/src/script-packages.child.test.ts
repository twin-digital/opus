import { fork } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { ensurePackageFolders } from '@thrashplay/wishem-scripts/node'
import { COLOR_FIELD, COLOR_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { checkProductScripts, childProcessLauncher, scriptProcessOptions } from './node.js'
import { SIDECAR, context, input, send, untilNone } from './script-host/host-test-support.js'
import { startScriptHost } from './script-host/host.js'
import type { ScriptHost } from './script-host/host.js'
import type { LaunchedConstruct } from './node.js'
import { NOISE, PNG, addPackage, makeLayout } from './script-packages-support.js'

const PROCESS_FILE = fileURLToPath(new URL('../dist/product-construct-process.js', import.meta.url))
const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

const SECRET = 'wishem-packages-model-secret-4d1e'

/**
 * The limit of a wait: at least 3 times the expected time of less than 5 seconds.
 */
const WAIT_MS = 15000
const TEST_MS = 40000
// Below WAIT_MS, so the host closes its process before the wait ends.
const HOST_START_MS = 12000

type State = Readonly<Record<string, unknown>>

const colorOf = (state: State): unknown =>
  (state.store as Model).entities
    .find((e) => e.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COLOR_TYPE)?.fields[COLOR_FIELD]

const updateOf = (state: State) =>
  state.update as { version: number; fault: { message: string } | null; reloadError: { message: string } | null }

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const within = async <T>(promise: Promise<T>, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`timeout: ${what}`))
        }, WAIT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The text of the script `Probe` with the handler `start`: `body` is its code, `head` holds the imports.
 */
const probe = (body: string, head = '') => `${head}\nexport default { start: () => { ${body} } }\n`

describe('the packages of the side in the script processes of a project', () => {
  let model: Model
  let root = ''
  const pids: number[] = []
  const launched: LaunchedConstruct[] = []
  const hosts: ScriptHost[] = []

  beforeAll(async () => {
    model = (await readModelFolder(MODEL_FOLDER)).data as Model
  })

  afterEach(async () => {
    for (const construct of launched.splice(0)) {
      await construct.close()
    }
    for (const host of hosts.splice(0)) {
      await host.close()
    }
    for (const pid of pids.splice(0)) {
      if (alive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    if (root !== '') {
      expect(await untilNone(root, 9000)).toEqual([])
      await rm(root, { recursive: true, force: true })
      root = ''
    }
  })

  const makeProject = async (packages = [NOISE, PNG]) => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-script-packages-')))
    await makeLayout(root, packages, SECRET)
    return join(root, 'product', 'scripts')
  }

  const writeProbe = async (scripts: string, code: string) => {
    await writeFile(
      join(scripts, 'Probe.script.json'),
      JSON.stringify({ componentType: COLOR_TYPE, props: { color: COLOR_FIELD } }),
    )
    await writeFile(join(scripts, 'Probe.ts'), code)
  }

  /**
   * Starts the construct `play` for the scripts folder, and gives the process.
   */
  const play = async (scripts: string): Promise<LaunchedConstruct> => {
    const construct = await within(
      childProcessLauncher({ productScripts: scripts })(
        { id: 'play', model, running: false },
        {
          onProcess: (pid) => {
            pids.push(pid)
          },
        },
      ),
      'the start',
    )
    launched.push(construct)
    return construct
  }

  /**
   * Starts the workbench script process, and applies the handler `read`, which reads the file `path`.
   */
  const readInWorkbench = async (path: string, readPathsLimit?: number) => {
    const scripts = join(root, 'workbench', 'scripts')
    await writeFile(join(scripts, 'Widget.script.json'), SIDECAR)
    await writeFile(
      join(scripts, 'Widget.ts'),
      `import { readFileSync } from 'node:fs'
export default { read: () => ({ title: readFileSync(${JSON.stringify(path)}, 'utf8') }) }
`,
    )
    const lines: string[] = []
    const warnings: string[] = []
    const host = await within(
      startScriptHost({
        folder: scripts,
        startTimeoutMs: HOST_START_MS,
        onLine: (line) => lines.push(line),
        onWarning: (line) => warnings.push(line),
        ...(readPathsLimit === undefined ? {} : { readPathsLimit }),
      }),
      'the start of the host',
    )
    hosts.push(host)
    pids.push(host.pid)
    const started = host.update.apply(host.update.initial, input('update/start'), context())
    return { part: host.update.apply(started, send('read'), context()), lines, warnings }
  }

  const storeFile = (...parts: string[]) => join(root, 'node_modules', '.pnpm', ...parts)

  it('reads a file of a package of the workbench by its path', { timeout: TEST_MS }, async () => {
    await makeProject()
    const { part, warnings } = await readInWorkbench(storeFile('png@1.0.0', 'node_modules', 'png', 'LICENSE'))
    expect(part.fault).toBeNull()
    expect(JSON.stringify(part)).toContain('LICENSE of png')
    expect(warnings).toEqual([])
  })

  it('denies a workbench script the read of a file of a product package', { timeout: TEST_MS }, async () => {
    await makeProject()
    const { part } = await readInWorkbench(storeFile('noise@1.0.0', 'node_modules', 'noise', 'package.json'))
    expect(part.fault?.message).toContain('ERR_ACCESS_DENIED')
  })

  it('denies a workbench script the read of node_modules/.pnpm/lock.yaml', { timeout: TEST_MS }, async () => {
    await makeProject()
    await writeFile(storeFile('lock.yaml'), 'lockfileVersion: 9\n')
    const { part } = await readInWorkbench(storeFile('lock.yaml'))
    expect(part.fault?.message).toContain('ERR_ACCESS_DENIED')
    expect(JSON.stringify(part)).not.toContain('lockfileVersion')
  })

  it('prints the warning of too many read paths at the start of the host', { timeout: TEST_MS }, async () => {
    await makeProject()
    const path = storeFile('noise@1.0.0', 'node_modules', 'noise', 'LICENSE')
    const { part, lines, warnings } = await readInWorkbench(path, 1)
    expect(warnings).toEqual([
      'wishem: warning: the scripts of workbench/ use 1 packages, which are too many read paths for the command line. ' +
        'They read each package of node_modules/.pnpm.',
    ])
    expect(lines.filter((line) => line.includes('read paths'))).toEqual([])
    expect(JSON.stringify(part)).toContain('LICENSE of noise')
  })

  it('fails the check of a product script that reads a package of the workbench', { timeout: TEST_MS }, async () => {
    const scripts = await makeProject()
    const path = JSON.stringify(storeFile('png@1.0.0', 'node_modules', 'png', 'package.json'))
    await writeProbe(
      scripts,
      probe('return undefined', `import { readFileSync } from 'node:fs'\nreadFileSync(${path}, 'utf8')`),
    )
    const result = await within(checkProductScripts(scripts), 'the check')
    expect(result).toMatchObject({ ok: false, reason: 'scripts' })
    expect(result.ok ? '' : result.message).toContain('ERR_ACCESS_DENIED')
  })

  it('runs a product script that imports a package of product/package.json', { timeout: TEST_MS }, async () => {
    const scripts = await makeProject()
    await writeProbe(scripts, probe('return { color: `n${String(noise())}` }', "import { noise } from 'noise'"))
    const state = (await play(scripts)).reader.read()
    expect(updateOf(state).fault).toBeNull()
    expect(colorOf(state)).toBe('n42')
  })

  it('fails the check of a product script that imports a package of the workbench', { timeout: TEST_MS }, async () => {
    const scripts = await makeProject()
    await writeProbe(scripts, probe('return undefined', "import { bonus } from 'png'\nvoid bonus"))
    const result = await within(checkProductScripts(scripts), 'the check')
    expect(result).toMatchObject({ ok: false, reason: 'scripts' })
    const message = result.ok ? '' : result.message
    expect(message).toContain('Probe.ts')
    expect(message).toContain("Cannot find package 'png'")
  })

  it('denies the read of product/model/state.json', { timeout: TEST_MS }, async () => {
    const scripts = await makeProject()
    const path = JSON.stringify(join(root, 'product', 'model', 'state.json'))
    await writeProbe(
      scripts,
      probe(`return { color: readFileSync(${path}, 'utf8') }`, "import { readFileSync } from 'node:fs'"),
    )
    const state = (await play(scripts)).reader.read()
    expect(updateOf(state).fault?.message).toContain('ERR_ACCESS_DENIED')
    expect(JSON.stringify(state.store)).not.toContain(SECRET)
  })

  it('denies the read of the model through a link in .pnpm/node_modules', { timeout: TEST_MS }, async () => {
    const scripts = await makeProject()
    await mkdir(join(root, 'node_modules', '.pnpm', 'node_modules'), { recursive: true })
    await symlink(join('..', '..', '..', 'product'), join(root, 'node_modules', '.pnpm', 'node_modules', 'product'))
    const path = JSON.stringify(join(root, 'node_modules', '.pnpm', 'node_modules', 'product', 'model', 'state.json'))
    await writeProbe(
      scripts,
      probe(`return { color: readFileSync(${path}, 'utf8') }`, "import { readFileSync } from 'node:fs'"),
    )
    const state = (await play(scripts)).reader.read()
    expect(updateOf(state).fault?.message).toContain('ERR_ACCESS_DENIED')
    expect(JSON.stringify(state.store)).not.toContain(SECRET)
  })

  it('denies the read of the model through a link named .bin', { timeout: TEST_MS }, async () => {
    const scripts = await makeProject()
    await symlink(join('..', 'model'), join(root, 'product', 'node_modules', '.bin'))
    const path = JSON.stringify(join(root, 'product', 'node_modules', '.bin', 'state.json'))
    await writeProbe(
      scripts,
      probe(`return { color: readFileSync(${path}, 'utf8') }`, "import { readFileSync } from 'node:fs'"),
    )
    const state = (await play(scripts)).reader.read()
    expect(updateOf(state).fault?.message).toContain('ERR_ACCESS_DENIED')
    expect(JSON.stringify(state.store)).not.toContain(SECRET)
  })

  it('denies the read of the model through a link at the level of a slot', { timeout: TEST_MS }, async () => {
    const scripts = await makeProject()
    await symlink(join('..', '..', '..', 'product'), join(root, 'node_modules', '.pnpm', 'evil'))
    const path = JSON.stringify(join(root, 'node_modules', '.pnpm', 'evil', 'model', 'state.json'))
    await writeProbe(
      scripts,
      probe(`return { color: readFileSync(${path}, 'utf8') }`, "import { readFileSync } from 'node:fs'"),
    )
    const state = (await play(scripts)).reader.read()
    expect(updateOf(state).fault?.message).toContain('ERR_ACCESS_DENIED')
    expect(JSON.stringify(state.store)).not.toContain(SECRET)
  })

  it.each([
    ['a real package folder of the side', 'product/node_modules/real'],
    ['a package folder of a slot', 'node_modules/.pnpm/a@1/node_modules/a'],
  ])('denies the read of the model through a link in %s', { timeout: TEST_MS }, async (_name, folder) => {
    const scripts = await makeProject()
    await mkdir(join(root, folder), { recursive: true })
    await symlink(join(root, 'product', 'model'), join(root, folder, 'evil'))
    const path = JSON.stringify(join(root, folder, 'evil', 'state.json'))
    await writeProbe(
      scripts,
      probe(`return { color: readFileSync(${path}, 'utf8') }`, "import { readFileSync } from 'node:fs'"),
    )
    const state = (await play(scripts)).reader.read()
    expect(updateOf(state).fault?.message).toContain('ERR_ACCESS_DENIED')
    expect(JSON.stringify(state.store)).not.toContain(SECRET)
  })

  it.each([
    ['product/node_modules', ['product', 'node_modules']],
    ['node_modules/.pnpm', ['node_modules', '.pnpm']],
  ])(
    'denies the read of the model through a link at %s to a folder of the project',
    { timeout: TEST_MS },
    async (_name, parts) => {
      const scripts = await makeProject([])
      await mkdir(join(root, 'product', 'extra'), { recursive: true })
      await symlink(join('..', 'model'), join(root, 'product', 'extra', 'evil'))
      await rm(join(root, ...parts), { recursive: true, force: true })
      await symlink(join('..', 'product', 'extra'), join(root, ...parts))
      const path = JSON.stringify(join(root, 'product', 'extra', 'evil', 'state.json'))
      await writeProbe(
        scripts,
        probe(`return { color: readFileSync(${path}, 'utf8') }`, "import { readFileSync } from 'node:fs'"),
      )
      const state = (await play(scripts)).reader.read()
      expect(updateOf(state).fault?.message).toContain('ERR_ACCESS_DENIED')
      expect(JSON.stringify(state.store)).not.toContain(SECRET)
    },
  )

  it('gives a product process no package read path for a link out of the project', { timeout: TEST_MS }, async () => {
    const scripts = await makeProject()
    const outside = await realpath(await mkdtemp(join(tmpdir(), 'wishem-script-packages-outside-')))
    try {
      await symlink(outside, join(root, 'product', 'node_modules', 'x'))
      await writeProbe(scripts, probe('return { color: JSON.stringify(process.execArgv) }'))
      const state = (await play(scripts)).reader.read()
      expect(updateOf(state).fault).toBeNull()
      const flags = JSON.parse(String(colorOf(state))) as string[]
      expect(flags.filter((flag) => flag.startsWith(`--allow-fs-read=${root}`))).toEqual([`--allow-fs-read=${scripts}`])
    } finally {
      await rm(outside, { recursive: true, force: true })
    }
  })

  it('does not load in play a package that an install adds after the start', { timeout: TEST_MS }, async () => {
    const scripts = await makeProject([])
    ensurePackageFolders(root)
    await writeProbe(scripts, probe('return undefined'))
    const construct = await play(scripts)
    await addPackage(root, NOISE)
    const next = join(root, 'next.ts')
    await writeFile(
      next,
      "import { noise } from 'noise'\nexport default { start: () => undefined, reload: () => ({ color: `n${String(noise())}` }) }\n",
    )
    await rename(next, join(scripts, 'Probe.ts'))
    await vi.waitFor(
      () => {
        expect(updateOf(construct.reader.read()).reloadError?.message).toBe(
          'Probe.ts: the code file cannot be loaded: The package noise was installed after the start of play. ' +
            'Play starts again to load noise when no task runs and no fault is held.',
        )
      },
      { timeout: WAIT_MS, interval: 10 },
    )
    expect(colorOf(construct.reader.read())).not.toBe('n42')
  })

  /**
   * Forks the product construct process with the options that exist before the package `noise` is added, adds
   * `noise`, sends `request`, and gives the first answer of the type `type`.
   */
  const afterInstall = async (request: (scripts: string) => object, type: string): Promise<Record<string, unknown>> => {
    const scripts = await makeProject([])
    ensurePackageFolders(root)
    await writeFile(join(scripts, 'Count.script.json'), JSON.stringify({ componentType: COLOR_TYPE, props: {} }))
    await writeFile(
      join(scripts, 'Count.ts'),
      "import { noise } from 'noise'\nexport default { start: () => noise() }\n",
    )
    const { execArgv, env } = scriptProcessOptions(scripts, { link: true, slots: true })
    await addPackage(root, NOISE)
    const child = fork(PROCESS_FILE, [], {
      execArgv,
      env,
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      serialization: 'json',
    })
    if (child.pid !== undefined) {
      pids.push(child.pid)
    }
    try {
      const answer = within(
        new Promise<Record<string, unknown>>((resolve) => {
          child.on('message', (message: Record<string, unknown>) => {
            if (message.t === type) {
              resolve(message)
            }
          })
        }),
        type,
      )
      child.send(request(scripts))
      return await answer
    } finally {
      child.kill('SIGKILL')
    }
  }

  const start = (scripts: string, playTest: boolean) => ({
    t: 'start',
    id: 'play-test',
    model,
    running: false,
    productScripts: scripts,
    ...(playTest ? { playTest: true } : {}),
  })

  it(
    'fails with the text of the play-test for a package that an install adds in a play-test',
    { timeout: TEST_MS },
    async () => {
      const answer = await afterInstall((scripts) => start(scripts, true), 'failed')
      expect(answer.message).toBe(
        'Count.ts: the code file cannot be loaded: The package noise was installed after the start of the play-test. ' +
          'Start the play-test again to load noise.',
      )
      expect(String(answer.message)).not.toContain('Play starts again')
    },
  )

  it(
    'refuses with the text of the check for a package that an install adds in the check',
    { timeout: TEST_MS },
    async () => {
      const answer = await afterInstall((scripts) => ({ t: 'check-scripts', folder: scripts }), 'refused')
      expect(answer).toMatchObject({ reason: 'scripts' })
      expect(answer.message).toBe(
        'Count.ts: the code file cannot be loaded: The package noise was installed after the start of the check. ' +
          'Check the scripts again to load noise.',
      )
    },
  )

  it(
    'fails with the text of play in play when the read path of a package is absent',
    { timeout: TEST_MS },
    async () => {
      const answer = await afterInstall((scripts) => start(scripts, false), 'failed')
      expect(answer.message).toBe(
        'Count.ts: the code file cannot be loaded: The package noise was installed after the start of play. ' +
          'Play starts again to load noise when no task runs and no fault is held.',
      )
    },
  )
})
