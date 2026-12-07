import { mkdir, mkdtemp, rename, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { codeDigests } from '@thrashplay/wishem-scripts/node'
import { createCode } from '@thrashplay/wishem-core'
import type { CodePart } from '@thrashplay/wishem-core'
import { startConstruct } from '@thrashplay/wishem-host-nodejs'
import type { Construct } from '@thrashplay/wishem-host-nodejs'
import type { Hub, RecordedInput } from '@thrashplay/wishem-hub'
import { createTasks, createWritesStore } from '@thrashplay/wishem-update'
import { attachScriptHost } from './attach.js'
import type { AttachedScriptHost, AttachScriptHostOptions } from './attach.js'
import { startScriptHost } from './host.js'
import type { ScriptHost, ScriptHostOptions } from './host.js'

export const BAR = 'ct_11111111-1111-4111-8111-111111111111'
export const TITLE = 'fld_11111111-1111-4111-8111-111111111111'
export const RENAMES = 'fld_22222222-2222-4222-8222-222222222222'
export const E1 = 'e_11111111-1111-4111-8111-111111111111'
export const C1 = 'c_11111111-1111-4111-8111-111111111111'

const DEFINITION = {
  id: BAR,
  label: 'AppBar',
  fields: [
    { id: TITLE, label: 'title', type: 'string' },
    { id: RENAMES, label: 'renames', type: 'number' },
  ],
}

const STATE = {
  entities: [{ id: E1, enabled: true, components: [{ id: C1, type: BAR, enabled: true, fields: { [TITLE]: 'T1' } }] }],
}

export const SIDECAR = JSON.stringify({ componentType: BAR, props: { title: TITLE, renames: RENAMES } })

/**
 * A script that adds `add` to `renames` at `changed` and writes a line.
 */
export const handlers = (add = 1): string => `
export default {
  changed: (props) => {
    console.log('changed ' + props.title)
    return { renames: (props.renames ?? 0) + ${String(add)} }
  },
  reset: () => ({ title: 'reset' }),
  clear: () => ({ title: undefined }),
  boom: () => {
    throw new Error('boom')
  },
}
`

/**
 * Makes a new temporary folder.
 */
export const makeFolder = (): Promise<string> => mkdtemp(join(tmpdir(), 'wishem-attach-'))

/**
 * Writes a model folder with the component `AppBar` (title `T1`).
 */
export const makeModel = async (): Promise<string> => {
  const folder = await makeFolder()
  await mkdir(join(folder, 'definitions'))
  await writeFile(join(folder, 'definitions', `${BAR}.json`), JSON.stringify(DEFINITION))
  await writeFile(join(folder, 'state.json'), JSON.stringify(STATE))
  return folder
}

/**
 * Writes a file in one step: a temporary file next to the folder of `file` (same file system, not watched) and a rename.
 */
export const writeWhole = async (file: string, text: string): Promise<void> => {
  const folder = dirname(file)
  const temporary = join(dirname(folder), `${basename(folder)}.${basename(file)}.tmp`)
  await writeFile(temporary, text)
  await rename(temporary, file)
}

/**
 * Writes a scripts folder with the script `AppBar`.
 */
export const makeScripts = async (code = handlers(), sidecar = SIDECAR): Promise<string> => {
  const folder = await makeFolder()
  await writeFile(join(folder, 'AppBar.script.json'), sidecar)
  await writeFile(join(folder, 'AppBar.ts'), code)
  return folder
}

/**
 * Gives a port that no program uses now.
 */
export const freePort = async (): Promise<number> => {
  const probe = createServer()
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const { port } = probe.address() as AddressInfo
  await new Promise<void>((resolve) =>
    probe.close(() => {
      resolve()
    }),
  )
  return port
}

export interface Workbench {
  construct: Construct
  host: ScriptHost
  attached: AttachedScriptHost
  /**
   * The lines of `attachScriptHost`.
   */
  lines: string[]
  /**
   * The record at the end of the call of `attachScriptHost`, before its promise resolved.
   */
  recordAtCall: string[]
}

export interface WorkbenchOptions {
  scripts: string
  model: string
  port?: number
  attach?: AttachScriptHostOptions
  host?: Partial<ScriptHostOptions>
  /**
   * Gets each line of `attachScriptHost`, also when the result has the line in `lines`.
   */
  onLine?: (line: string) => void
  /**
   * Gets the host, when the construct starts, before `attachScriptHost`.
   */
  onHost?: (host: ScriptHost) => void
  /**
   * Gets the hub before `attachScriptHost`.
   */
  onHub?: (hub: Hub) => void
  /**
   * Adds the model subsystem `tasks` after the stores.
   */
  tasks?: boolean
  /**
   * The files of the part `code` (no storage). With it, the port gets the digest of that part.
   */
  code?: CodePart
}

/**
 * Starts a script process and a construct of the workbench, as `startWorkbench` does.
 */
export const startWorkbench = async (options: WorkbenchOptions): Promise<Workbench> => {
  const lines: string[] = []
  const host = await startScriptHost({ folder: options.scripts, onLine: () => undefined, ...options.host })
  options.onHost?.(host)
  let attached: AttachedScriptHost | undefined
  let recordAtCall: string[] = []
  try {
    const construct = await startConstruct({
      folder: options.model,
      port: options.port ?? 0,
      log: () => undefined,
      ...(options.tasks === true ? { subsystems: [createTasks({ inputs: host.update.inputs })] } : {}),
      wrapStore: (store) => [
        host.update,
        createWritesStore(store),
        ...(options.code === undefined ? [] : [createCode({ id: 'code', files: options.code })]),
      ],
      onStart: async (hub) => {
        options.onHub?.(hub)
        const pending = attachScriptHost(hub, host, {
          ...(options.code === undefined ? {} : { codeDigest: () => codeDigests(hub.read().code as CodePart).digest }),
          ...options.attach,
          onLine: (line) => {
            lines.push(line)
            options.onLine?.(line)
          },
        })
        recordAtCall = hub.record().map((input) => `${input.source}:${input.type}`)
        attached = await pending
      },
    })
    return { construct, host, attached: attached as unknown as AttachedScriptHost, lines, recordAtCall }
  } catch (error) {
    await host.close()
    throw error
  }
}

const WAIT_LIMIT_MS = 10_000

/**
 * A list of items. `until` resolves with the first item that matches, a past item or a later one.
 */
export interface Collector<T> {
  readonly items: T[]
  push(item: T): void
  until(predicate: (item: T) => boolean): Promise<T>
}

/**
 * Makes a collector. Each wait ends at the arrival of an item, or after `limitMs` (default 10 seconds) with an error.
 */
export const collector = <T>(limitMs = WAIT_LIMIT_MS): Collector<T> => {
  const items: T[] = []
  const waiting: { predicate: (item: T) => boolean; resolve: (item: T) => void }[] = []
  return {
    items,
    push: (item) => {
      items.push(item)
      for (const wait of waiting.filter((candidate) => candidate.predicate(item))) {
        waiting.splice(waiting.indexOf(wait), 1)
        wait.resolve(item)
      }
    },
    until: (predicate) => {
      const found = items.find(predicate)
      if (found !== undefined) {
        return Promise.resolve(found)
      }
      return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`No matching item came in ${String(limitMs)} ms. Items: ${JSON.stringify(items)}`))
        }, limitMs)
        waiting.push({
          predicate,
          resolve: (item) => {
            clearTimeout(timer)
            resolve(item)
          },
        })
      })
    },
  }
}

/**
 * Resolves when an input that matches `predicate` is in the record, or when it is applied later.
 */
export const untilApplied = (
  hub: Hub,
  predicate: (input: RecordedInput) => boolean,
  limitMs = WAIT_LIMIT_MS,
): Promise<RecordedInput> => {
  const found = hub.record().find(predicate)
  if (found !== undefined) {
    return Promise.resolve(found)
  }
  const port = hub.attach({ id: `until-${String(Math.random()).slice(2)}`, kind: 'output' })
  return new Promise<RecordedInput>((resolve, reject) => {
    const timer = setTimeout(() => {
      unsubscribe()
      port.close()
      reject(new Error(`The input did not come in ${String(limitMs)} ms.`))
    }, limitMs)
    const unsubscribe = port.subscribe((event) => {
      if (event.type === 'applied' && predicate(event.input)) {
        clearTimeout(timer)
        unsubscribe()
        port.close()
        resolve(event.input)
      }
    })
  })
}
