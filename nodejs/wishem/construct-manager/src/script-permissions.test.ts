import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { COLOR_FIELD, COLOR_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { checkProductScripts, childProcessLauncher } from './node.js'
import type { LaunchedConstruct } from './node.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

const SECRET = 'wishem-permission-test-secret-7f3a'
const ENV_SECRET = 'wishem-env-test-secret-91cc'

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

type State = Readonly<Record<string, unknown>>

const colorOf = (state: State): unknown =>
  (state.store as Model).entities
    .find((e) => e.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COLOR_TYPE)?.fields[COLOR_FIELD]

const faultOf = (state: State) => (state.update as { fault: { message: string } | null }).fault

/**
 * Rejects when the promise does not settle in 30 seconds.
 */
const within = <T>(promise: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error('The wait did not end in 30 seconds.'))
    }, 30000)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

describe('the permission model of the processes that load product scripts', () => {
  let folder = ''
  const pids: number[] = []
  const launched: LaunchedConstruct[] = []

  const makeFolder = async () => {
    if (folder !== '') {
      return folder
    }
    folder = await mkdtemp(join(tmpdir(), 'wishem-permissions-'))
    await writeFile(join(folder, 'secret.txt'), SECRET)
    return folder
  }

  /**
   * Writes the script `Probe`. `code` is the text of `Probe.ts`.
   */
  const writeScripts = async (code: string) => {
    const scripts = join(await makeFolder(), 'scripts')
    await mkdir(scripts)
    await writeFile(
      join(scripts, 'Probe.script.json'),
      JSON.stringify({ componentType: COLOR_TYPE, props: { color: COLOR_FIELD } }),
    )
    await writeFile(join(scripts, 'Probe.ts'), code)
    return scripts
  }

  /**
   * The text of a script with the handler `body` for `start`. `head` holds the imports.
   */
  const script = (body: string, head = '') => `${head}\nexport default { start: () => { ${body} } }\n`

  const secretPath = () => JSON.stringify(join(folder, 'secret.txt'))

  /**
   * Starts a product construct process, and gives the state of its reader.
   */
  const run = async (scripts: string): Promise<State> => {
    const construct = await within(
      childProcessLauncher({ productScripts: scripts })(
        { id: 'play', model, running: false },
        {
          onProcess: (pid) => {
            pids.push(pid)
          },
        },
      ),
    )
    launched.push(construct)
    return construct.reader.read()
  }

  afterEach(async () => {
    for (const construct of launched.splice(0)) {
      await construct.close()
    }
    for (const pid of pids.splice(0)) {
      if (alive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    if (folder !== '') {
      await rm(folder, { recursive: true, force: true })
      folder = ''
    }
  })

  it('gives a fault with ERR_ACCESS_DENIED when a handler reads a file', { timeout: 40000 }, async () => {
    await makeFolder()
    const scripts = await writeScripts(
      script(`return { color: readFileSync(${secretPath()}, 'utf8') }`, "import { readFileSync } from 'node:fs'"),
    )
    const state = await run(scripts)
    expect(faultOf(state)?.message).toContain('ERR_ACCESS_DENIED')
    expect(JSON.stringify(state.store)).not.toContain(SECRET)
  })

  it(
    'gives a fault with ERR_ACCESS_DENIED when a handler writes a file in the scripts folder',
    { timeout: 40000 },
    async () => {
      const scripts = await writeScripts('')
      const target = join(scripts, 'written.txt')
      await writeFile(
        join(scripts, 'Probe.ts'),
        script(`writeFileSync(${JSON.stringify(target)}, 'x')`, "import { writeFileSync } from 'node:fs'"),
      )
      const state = await run(scripts)
      expect(faultOf(state)?.message).toContain('ERR_ACCESS_DENIED')
      await expect(access(target)).rejects.toThrow()
    },
  )

  it('gives a fault with ERR_ACCESS_DENIED when a handler starts a child process', { timeout: 40000 }, async () => {
    const scripts = await writeScripts(
      script("spawnSync('node', ['--version'])", "import { spawnSync } from 'node:child_process'"),
    )
    expect(faultOf(await run(scripts))?.message).toContain('ERR_ACCESS_DENIED')
  })

  it('gives a fault with ERR_ACCESS_DENIED when a handler starts a worker thread', { timeout: 40000 }, async () => {
    const scripts = await writeScripts('')
    const worker = join(folder, 'worker.mjs')
    await writeFile(worker, 'export {}\n')
    await writeFile(
      join(scripts, 'Probe.ts'),
      script(`new Worker(${JSON.stringify(worker)})`, "import { Worker } from 'node:worker_threads'"),
    )
    expect(faultOf(await run(scripts))?.message).toContain('ERR_ACCESS_DENIED')
  })

  it('gives a handler no variable of the parent environment', { timeout: 40000 }, async () => {
    const scripts = await writeScripts(script("return { color: process.env.WISHEM_TEST_SECRET ?? 'none' }"))
    process.env.WISHEM_TEST_SECRET = ENV_SECRET
    try {
      const state = await run(scripts)
      expect(faultOf(state)?.message).toBeUndefined()
      expect(colorOf(state)).toBe('none')
    } finally {
      delete process.env.WISHEM_TEST_SECRET
    }
  })

  it('starts a product construct process with the flags of the permission model', { timeout: 40000 }, async () => {
    const scripts = await writeScripts(
      script(
        "return { color: JSON.stringify({ argv: process.execArgv, child: process.permission.has('child'), worker: process.permission.has('worker'), write: process.permission.has('fs.write') }) }",
      ),
    )
    const state = await run(scripts)
    expect(faultOf(state)?.message).toBeUndefined()
    const seen = JSON.parse(String(colorOf(state))) as {
      argv: string[]
      child: boolean
      worker: boolean
      write: boolean
    }
    expect(seen.argv).toContain('--permission')
    expect(seen.argv.filter((flag) => flag !== '--permission' && !flag.startsWith('--allow-fs-read='))).toEqual(
      process.versions.node.startsWith('24.') ? [] : ['--allow-net'],
    )
    expect(seen).toMatchObject({ child: false, worker: false, write: false })
  })

  it(
    'gives the reason scripts with ERR_ACCESS_DENIED when a code file reads a file at load',
    { timeout: 40000 },
    async () => {
      const scripts = await writeScripts('')
      await writeFile(
        join(scripts, 'Probe.ts'),
        script('return undefined', `import { readFileSync } from 'node:fs'\nreadFileSync(${secretPath()}, 'utf8')`),
      )
      const result = await within(checkProductScripts(scripts))
      expect(result).toMatchObject({ ok: false, reason: 'scripts' })
      const message = result.ok ? '' : result.message
      expect(message).toContain('Probe.ts')
      expect(message).toContain('ERR_ACCESS_DENIED')
    },
  )
})
