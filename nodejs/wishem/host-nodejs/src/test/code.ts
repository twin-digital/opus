import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { codeInputs, createCode } from '@thrashplay/wishem-core'
import type { CodePart, CodeRole } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, Input, ModelSubsystem, Port, RecordedInput } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, vi } from 'vitest'

import { readCodeFolders } from '../code-folders.js'
import type { CodeFolders } from '../code-folders.js'
import { attachCodeStorage } from '../code-storage.js'
import type { CodeStorage, CodeSync } from '../code-storage.js'
import type { OnCommitStep } from '../replace-file.js'

// The real timer, kept before a test fakes the timers.
const realSetTimeout = globalThis.setTimeout
const realClearTimeout = globalThis.clearTimeout

export const WAIT_MS = 15_000

export interface RigOptions {
  scripts?: Record<string, string>
  views?: Record<string, string>
  /**
   * Gives a tests folder with these files. Default: no tests folder.
   */
  tests?: Record<string, string>
  /**
   * Gives no views folder.
   */
  noViews?: boolean
  /**
   * The views folder is in the folders and does not exist.
   */
  missingViews?: boolean
  /**
   * Runs before each `set-files` of the storage, with the hub.
   */
  beforeSubmit?: (input: Input, hub: Hub) => void | Promise<void>
  /**
   * Runs after the folders have their files and before the first read.
   */
  prepare?: (folders: { scripts: string; views: string }) => void
  readOnly?: CodeRole[]
  quietMs?: number
  holdWrite?: (paths: readonly string[]) => Promise<void>
  onCommitStep?: OnCommitStep
  onSync?: (sync: CodeSync) => void
  /**
   * Default `true`.
   */
  start?: boolean
  /**
   * Default `true`.
   */
  attach?: boolean
}

export interface Rig {
  root: string
  model: string
  scripts: string
  views: string
  tests: string
  folders: CodeFolders
  hub: Hub
  person: Port
  lines: string[]
  syncs: CodeSync[]
  storage: CodeStorage
  /**
   * Sends `set-files` as a different subsystem.
   */
  send: (files: Record<string, string | null>) => Promise<void>
  tick: () => Promise<void>
  part: () => CodePart
  /**
   * The `set-files` inputs of the record that the storage sent.
   */
  sent: () => RecordedInput[]
  /**
   * Waits until `count` jobs ended.
   */
  waitSyncs: (count: number, limitMs?: number) => Promise<void>
  /**
   * Waits until `check` is true. It runs at the end of each job.
   */
  until: (check: () => boolean, limitMs?: number) => Promise<void>
  /**
   * The replaced files, as `scripts/Color.ts` with the text, for each replaced folder.
   */
  replaced: () => string[]
  close: () => Promise<void>
}

const other: ModelSubsystem<number> = {
  id: 'other',
  inputs: ['other/tick'],
  initial: 0,
  apply: (part) => part + 1,
}

export const write = (folder: string, files: Record<string, string>) => {
  fs.mkdirSync(folder, { recursive: true })
  for (const [name, text] of Object.entries(files)) {
    fs.writeFileSync(path.join(folder, name), text)
  }
}

const wrapSubmit = (hub: Hub, before: NonNullable<RigOptions['beforeSubmit']>): Hub => ({
  ...hub,
  attach: (attachOptions: Parameters<Hub['attach']>[0]) => {
    const port = hub.attach(attachOptions)
    if (attachOptions.id !== 'code-files') {
      return port
    }
    return new Proxy(port, {
      get: (target, key) => {
        if (key === 'submit') {
          return async (input: Input) => {
            await before(input, hub)
            return target.submit(input)
          }
        }
        const value = (target as unknown as Record<PropertyKey, unknown>)[key]
        return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value
      },
    })
  },
})

export const makeRig = async (options: RigOptions = {}): Promise<Rig> => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'code-storage-')))
  const model = path.join(root, 'model')
  const scripts = path.join(root, 'scripts')
  const views = path.join(root, 'views')
  const tests = path.join(root, 'tests')
  fs.mkdirSync(model)
  write(scripts, options.scripts ?? {})
  if (!options.noViews && !options.missingViews) {
    write(views, options.views ?? {})
  }
  if (options.tests !== undefined) {
    write(tests, options.tests)
  }
  options.prepare?.({ scripts, views })
  const folders: CodeFolders = {
    scripts,
    ...(options.noViews ? {} : { views }),
    ...(options.tests === undefined ? {} : { tests }),
    ...(options.readOnly === undefined ? {} : { readOnly: options.readOnly }),
  }
  const first = await readCodeFolders(folders)
  const hub = createHub({ subsystems: [createCode({ id: 'code', files: first.files }), other] })
  const lines: string[] = []
  const syncs: CodeSync[] = []
  const waiters: { count: number; resolve: () => void }[] = []
  const watchers: (() => void)[] = []
  const person = hub.attach({ id: 'person', kind: 'input' })
  const storage =
    (options.attach ?? true) ?
      attachCodeStorage({
        hub: options.beforeSubmit === undefined ? hub : wrapSubmit(hub, options.beforeSubmit),
        id: 'code',
        folders,
        modelFolder: model,
        first,
        log: (line) => lines.push(line),
        onSync: (sync) => {
          syncs.push(sync)
          options.onSync?.(sync)
          for (const notify of [...watchers]) {
            notify()
          }
          for (const waiter of waiters.filter((entry) => syncs.length >= entry.count)) {
            waiter.resolve()
          }
        },
        holdWrite: options.holdWrite,
        onCommitStep: options.onCommitStep,
        quietMs: options.quietMs,
      })
    : { watch: () => undefined, close: () => Promise.resolve() }
  if (options.start ?? true) {
    hub.start()
  }
  return {
    root,
    model,
    scripts,
    views,
    tests,
    folders,
    hub,
    person,
    lines,
    syncs,
    storage,
    send: async (files) => {
      const outcome = await person.submit(codeInputs('code').setFiles(files))
      if (!outcome.ok) {
        throw new Error(`refused: ${JSON.stringify(outcome.problems)}`)
      }
    },
    tick: async () => {
      await person.submit({ type: 'other/tick' })
    },
    part: () => hub.read().code as CodePart,
    sent: () => hub.record().filter((input) => input.type === 'code/set-files' && input.source === 'code-files'),
    waitSyncs: (count, limitMs = WAIT_MS) =>
      new Promise<void>((resolve, reject) => {
        if (syncs.length >= count) {
          resolve()
          return
        }
        const timer = realSetTimeout(() => {
          reject(new Error(`only ${String(syncs.length)} of ${String(count)} jobs ended in ${String(limitMs)} ms`))
        }, limitMs)
        waiters.push({
          count,
          resolve: () => {
            realClearTimeout(timer)
            resolve()
          },
        })
      }),
    until: (check, limitMs = WAIT_MS) =>
      new Promise<void>((resolve, reject) => {
        const finish = () => {
          realClearTimeout(timer)
          watchers.splice(watchers.indexOf(test), 1)
        }
        const test = () => {
          if (check()) {
            finish()
            resolve()
          }
        }
        const timer = realSetTimeout(() => {
          finish()
          reject(new Error(`the condition was not true in ${String(limitMs)} ms`))
        }, limitMs)
        watchers.push(test)
        test()
      }),
    replaced: () => {
      const base = path.join(model, '.wishem', 'replaced')
      if (!fs.existsSync(base)) {
        return []
      }
      const found: string[] = []
      for (const stamp of fs.readdirSync(base).sort()) {
        for (const role of fs.readdirSync(path.join(base, stamp))) {
          for (const name of fs.readdirSync(path.join(base, stamp, role))) {
            found.push(`${role}/${name}=${fs.readFileSync(path.join(base, stamp, role, name), 'utf8')}`)
          }
        }
      }
      return found
    },
    close: async () => {
      await storage.close()
      hub.stop()
      fs.rmSync(root, { recursive: true, force: true })
    },
  }
}

/**
 * A watcher that a test controls.
 */
export class FakeWatcher extends EventEmitter {
  readonly close: () => void = vi.fn()
  constructor(readonly folder: string) {
    super()
  }
}

/**
 * Replaces `fs.watch`. `fire` gives an event of the watcher of a folder.
 */
export const mockWatch = () => {
  const watchers: { watcher: FakeWatcher; listener: (event: string, name: string | null) => void }[] = []
  vi.spyOn(fs, 'watch').mockImplementation(((folder: string, ...rest: unknown[]) => {
    const watcher = new FakeWatcher(folder)
    const listener = rest.find((value) => typeof value === 'function') as (event: string, name: string | null) => void
    watchers.push({ watcher, listener })
    return watcher
  }) as unknown as typeof fs.watch)
  return {
    watchers,
    fire: (folder: string, name: string | null) => {
      for (const entry of watchers.filter((candidate) => candidate.watcher.folder === folder)) {
        entry.listener('change', name)
      }
    },
  }
}

/**
 * Registers the hooks of a test file with a mocked watch and fake timers. `rig` is the rig of the running test.
 */
export const useControlled = () => {
  const state = { rig: undefined as unknown as Rig, mock: undefined as unknown as ReturnType<typeof mockWatch> }

  beforeEach(() => {
    state.mock = mockWatch()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })

  afterEach(async () => {
    await state.rig.close()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const start = async (options: RigOptions = {}, watching = true) => {
    state.rig = await makeRig(options)
    if (watching) {
      state.rig.storage.watch()
      await state.rig.waitSyncs(1)
    }
    return state.rig
  }

  /**
   * Fires the watch of a file and the quiet timer, and waits for the job that follows.
   */
  const settle = async (folder: string, name: string | null = null, check?: () => boolean) => {
    const before = state.rig.syncs.length
    state.mock.fire(folder, name)
    await vi.advanceTimersByTimeAsync(50)
    if (check === undefined) {
      await state.rig.waitSyncs(before + 1)
    } else {
      await state.rig.until(check)
    }
  }

  /**
   * Runs an action, waits for the job that follows, and then lets the quiet time pass.
   */
  const afterJob = async (action: () => Promise<unknown>) => {
    const count = state.rig.syncs.length
    await action()
    await state.rig.until(() => state.rig.syncs.length > count)
    await vi.advanceTimersByTimeAsync(50)
  }

  return {
    state,
    start,
    settle,
    afterJob,
    target: (name: string) => path.join(state.rig.scripts, name),
    read: (name: string) => fs.readFileSync(path.join(state.rig.scripts, name), 'utf8'),
  }
}

/**
 * Applies a `set-files` of 15 files of 256 KiB and one more file, so that `room` bytes stay free in the part.
 */
export const fillTotal = async (hub: Hub, room: number, name = 'Fill') => {
  const filler = hub.attach({ id: `filler-${name.toLowerCase()}`, kind: 'input' })
  const files: Record<string, string> = {}
  for (let index = 0; index < 15; index += 1) {
    files[`scripts/${name}${String(index).padStart(2, '0')}.ts`] = 'f'.repeat(262_144)
  }
  const used = hub.read().code as CodePart
  const taken = Object.values(used).reduce((sum, text) => sum + Buffer.byteLength(text), 0)
  files[`scripts/${name}15.ts`] = 'g'.repeat(4_194_304 - room - taken - 15 * 262_144)
  const outcome = await filler.submit(codeInputs('code').setFiles(files))
  filler.close()
  if (!outcome.ok) {
    throw new Error(`fill refused: ${JSON.stringify(outcome.problems)}`)
  }
}
