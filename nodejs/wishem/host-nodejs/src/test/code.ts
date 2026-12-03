import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { codeInputs, createCode } from '@thrashplay/wishem-core'
import type { CodePart, CodeRole } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, ModelSubsystem, Port, RecordedInput } from '@thrashplay/wishem-hub'
import { vi } from 'vitest'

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
   * Gives no views folder.
   */
  noViews?: boolean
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

export const makeRig = async (options: RigOptions = {}): Promise<Rig> => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'code-storage-')))
  const model = path.join(root, 'model')
  const scripts = path.join(root, 'scripts')
  const views = path.join(root, 'views')
  fs.mkdirSync(model)
  write(scripts, options.scripts ?? {})
  if (!options.noViews) {
    write(views, options.views ?? {})
  }
  const folders: CodeFolders = {
    scripts,
    ...(options.noViews ? {} : { views }),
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
        hub,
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
