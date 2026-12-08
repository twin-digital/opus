import { mkdir, mkdtemp, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { ensurePackageFolders } from '@thrashplay/wishem-scripts/node'
import { COLOR_FIELD, COLOR_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { checkProductScripts, childProcessLauncher } from './node.js'
import type { LaunchedConstruct } from './node.js'
import { NOISE, PNG, addPackage, makeLayout } from './script-packages-support.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

const SECRET = 'wishem-packages-model-secret-4d1e'

/**
 * The limit of a wait: at least 3 times the expected time of less than 5 seconds.
 */
const WAIT_MS = 15000
const TEST_MS = 40000

type State = Readonly<Record<string, unknown>>

const colorOf = (state: State): unknown =>
  (state.store as Model).entities
    .find((e) => e.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COLOR_TYPE)?.fields[COLOR_FIELD]

const updateOf = (state: State) => state.update as { version: number; fault: { message: string } | null }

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

  beforeAll(async () => {
    model = (await readModelFolder(MODEL_FOLDER)).data as Model
  })

  afterEach(async () => {
    for (const construct of launched.splice(0)) {
      await construct.close()
    }
    for (const pid of pids.splice(0)) {
      if (alive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    if (root !== '') {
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

  it('imports a package that a layout adds after the start of the process', { timeout: TEST_MS }, async () => {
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
    const deadline = Date.now() + WAIT_MS
    while (colorOf(construct.reader.read()) !== 'n42') {
      if (Date.now() > deadline) {
        throw new Error('timeout: the reload with the new package')
      }
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    expect(updateOf(construct.reader.read()).fault).toBeNull()
  })
})
