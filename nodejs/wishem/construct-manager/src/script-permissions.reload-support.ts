import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { COLOR_FIELD, COLOR_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { afterEach, beforeAll } from 'vitest'
import { childProcessLauncher } from './node.js'
import type { LaunchedConstruct } from './node.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

/**
 * The limit of the wait for a start or for a reload: at least 3 times the expected time of less than 5 seconds.
 */
const WAIT_MS = 15000

export type State = Readonly<Record<string, unknown>>

export const colorOf = (state: State): unknown =>
  (state.store as Model).entities
    .find((e) => e.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COLOR_TYPE)?.fields[COLOR_FIELD]

export const updateOf = (state: State) =>
  state.update as { version: number; fault: { message: string } | null; reloadError: { message: string } | null }

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * The text of a script with the members `handlers` of the default export. `head` holds the imports.
 */
export const script = (handlers: string, head = '') => `${head}\nexport default { ${handlers} }\n`

/**
 * A folder, a product construct process that runs the script `Probe`, and the change of the script.
 * The hooks end each process and remove the folder after each test.
 */
export const useReloadFixture = () => {
  let model: Model
  let folder = ''
  let scripts = ''
  let counter = 0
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
    if (folder !== '') {
      await rm(folder, { recursive: true, force: true })
      folder = ''
    }
  })

  const makeFolder = async () => {
    if (folder === '') {
      folder = await mkdtemp(join(tmpdir(), 'wishem-permissions-reload-'))
    }
    return folder
  }

  const within = async <T>(promise: Promise<T>, what: string): Promise<T> => {
    let timer: NodeJS.Timeout | undefined
    const limit = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`timeout: ${what}`))
      }, WAIT_MS)
    })
    try {
      return await Promise.race([promise, limit])
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * Writes `file` in the scripts folder in one step: a temporary file outside the folder, and a rename.
   */
  const write = async (file: string, content: string) => {
    counter += 1
    const temporary = join(await makeFolder(), `${file}.${String(counter)}.tmp`)
    await writeFile(temporary, content)
    await rename(temporary, join(scripts, file))
  }

  /**
   * Starts a process with the script `Probe` (the text `code`). Gives the process.
   */
  const start = async (code: string) => {
    scripts = join(await makeFolder(), 'scripts')
    await mkdir(scripts)
    await writeFile(
      join(scripts, 'Probe.script.json'),
      JSON.stringify({ componentType: COLOR_TYPE, props: { color: COLOR_FIELD } }),
    )
    await writeFile(join(scripts, 'Probe.ts'), code)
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
   * Waits until the process applies the version `version` (`update/reload`, with a fault or not). Gives the state.
   */
  const reloaded = async (construct: LaunchedConstruct, version: number): Promise<State> => {
    const deadline = Date.now() + WAIT_MS
    for (;;) {
      const state = construct.reader.read()
      if (updateOf(state).version === version) {
        return state
      }
      if (Date.now() > deadline) {
        throw new Error(`timeout: version ${String(version)}`)
      }
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
  }

  return { folder: makeFolder, write, start, reloaded }
}
