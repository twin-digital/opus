import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { codeInputs, isCodeFileName } from '@thrashplay/wishem-core'
import type { CodePart, CodeRole } from '@thrashplay/wishem-core'
import { REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import type { Hub, HubEvent, Port } from '@thrashplay/wishem-hub'

import { readCodeFileSync, readCodeFolders } from './code-folders.js'
import type { CodeFolders, CodeRead } from './code-folders.js'
import { copyMoved, hasHardLinks, keepMoved, makeReplacedFolder, prepareChange, putBack } from './replace-file.js'
import type { CommitResult, OnCommitStep, PreparedChange } from './replace-file.js'

/**
 * What one job of a code storage did. Tests read it through `onSync`.
 */
export interface CodeSync {
  readonly cause: 'change' | 'quiet'
  /**
   * The paths that the job sent, wrote, removed, and did not write because of their file on the disk.
   */
  readonly taken: readonly string[]
  readonly written: readonly string[]
  readonly removed: readonly string[]
  readonly held: readonly string[]
}

export interface CodeStorage {
  watch(): void
  close(): Promise<void>
}

export interface CodeStorageOptions {
  hub: Hub
  id: string
  folders: CodeFolders
  /**
   * The model folder that keeps each file that the storage overwrites or removes, in `.wishem/replaced/`.
   */
  modelFolder: string
  first: CodeRead
  log: (line: string) => void
  onSync?: (sync: CodeSync) => void
  holdWrite?: (paths: readonly string[]) => Promise<void>
  onCommitStep?: OnCommitStep
  quietMs?: number
}

type Cause = 'change' | 'quiet'

interface Identity {
  readonly id: string
  readonly fd?: number
}

interface Item {
  readonly path: string
  readonly role: CodeRole
  readonly name: string
  readonly target: string
  readonly text: string | null
  readonly expected: string | undefined
  readonly disk: string | undefined
  prepared?: PreparedChange
}

interface Kept {
  readonly path: string
  readonly place: string
  readonly expected: string
  readonly crossDevice: boolean
  readonly role: CodeRole
  readonly folder: string
}

const ROLES: readonly CodeRole[] = ['scripts', 'views', 'tests']
const SIDECAR = /\.(script|view)\.json$/
const DEFAULT_QUIET_MS = 50

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code
const message = (error: unknown) => (error instanceof Error ? error.message : String(error))
const toError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)))

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex')

const identityOf = (info: fs.BigIntStats) => `${String(info.dev)}:${String(info.ino)}`

const splitPath = (key: string): { role: CodeRole; name: string } => {
  const slash = key.indexOf('/')
  return { role: key.slice(0, slash) as CodeRole, name: key.slice(slash + 1) }
}

/**
 * Keeps one code part and its folders. It attaches the input subsystem `<id>-files` and the output subsystem
 * `<id>-files-writer` to the hub. A hand edit becomes a `set-files` input. A change of the part writes the files.
 */
export const attachCodeStorage = (options: CodeStorageOptions): CodeStorage => {
  const { hub, id, folders, modelFolder, log, quietMs = DEFAULT_QUIET_MS } = options
  const inputs = codeInputs(id)
  const input: Port = hub.attach({ id: `${id}-files`, kind: 'input' })
  let writer: Port
  try {
    writer = hub.attach({ id: `${id}-files-writer`, kind: 'output' })
  } catch (error) {
    input.close()
    throw error
  }

  const readOnly = new Set<CodeRole>(folders.readOnly ?? [])
  const roots: Partial<Record<CodeRole, string>> = {}
  const identities = new Map<CodeRole, Identity>()
  const dead = new Set<CodeRole>()
  const watchers = new Map<CodeRole, fs.FSWatcher>()
  // The last text on which the disk and the part agreed.
  const synced = new Map<string, string>(Object.entries(options.first.files))
  const refused = new Map<string, string>()
  let refusedPart: CodePart | undefined
  // The paths that got a line, with the reason of the line.
  const warned = new Map<string, string>()
  const unwritten = new Set<string>()
  const blocked = new Map<string, { disk: string | undefined; part: string | undefined }>()
  const aside = new Map<string, { moved: string; role: CodeRole }>()
  let kept: Kept[] = []
  const newEdits = new Set<string>()
  // The paths whose file was on the disk while it was not state, and the roles that could not be listed at the start.
  const foreign = new Set<string>()
  const foreignRoles = new Set<CodeRole>()
  // The paths that the storage wrote: they are state, so a rewind removes them.
  const written = new Set<string>()
  // The paths that a wish wrote over a file of a person: a rewind keeps that file.
  const overwritten = new Set<string>()
  const unremoved = new Set<string>()
  // The hashes of the texts that the storage sent and the hub took, by path.
  const handTexts = new Map<string, Set<string>>()
  // The paths that a rewind replaced, with the number before the rewind.
  const rewound = new Map<string, number>()
  // The folders whose file system has hard links (`false`: none). A missing role is not known.
  const links = new Map<CodeRole, boolean>()
  let stopping = false
  const startPart = hub.read()[id] as CodePart
  for (const [key, reason] of options.first.held) {
    warned.set(key, reason)
    if (!(key in startPart)) {
      foreign.add(key)
    }
  }
  for (const [role, reason] of options.first.unreadable) {
    if (reason.code !== 'ENOENT') {
      foreignRoles.add(role)
    }
  }
  for (const role of ROLES) {
    const folder = folders[role]
    const reason = options.first.unreadable.get(role)
    if (folder !== undefined && reason !== undefined) {
      warned.set(folder, reason.reason)
    }
  }

  let watching = false
  let closed = false
  let timer: NodeJS.Timeout | undefined
  let pending: Cause | undefined
  let draining = false
  let running: Promise<void> | undefined
  let seenPart = hub.read()[id] as CodePart
  let closing: Promise<void> | undefined

  const part = () => hub.read()[id] as CodePart
  const rootOf = (role: CodeRole) => roots[role] ?? folders[role]
  const absolute = (key: string) => {
    const { role, name } = splitPath(key)
    return path.join(rootOf(role) as string, name)
  }

  const acquire = (role: CodeRole): boolean => {
    const folder = folders[role]
    if (folder === undefined) {
      return false
    }
    try {
      const real = fs.realpathSync(folder)
      let fd: number | undefined
      try {
        fd = fs.openSync(real, 'r')
      } catch {
        fd = undefined
      }
      const info = fd === undefined ? fs.statSync(real, { bigint: true }) : fs.fstatSync(fd, { bigint: true })
      if (!info.isDirectory()) {
        if (fd !== undefined) {
          fs.closeSync(fd)
        }
        return false
      }
      roots[role] = real
      identities.set(role, fd === undefined ? { id: identityOf(info) } : { id: identityOf(info), fd })
      return true
    } catch {
      return false
    }
  }

  for (const role of ROLES) {
    if (folders[role] !== undefined) {
      acquire(role)
    }
  }

  const kill = (role: CodeRole, line: string) => {
    dead.add(role)
    watchers.get(role)?.close()
    watchers.delete(role)
    const key = String(folders[role])
    if (warned.get(key) !== line) {
      warned.set(key, line)
      log(line)
    }
  }

  /**
   * Checks the identity of the folder of a role. Gives `false` when the role is not readable.
   */
  const checkFolder = (role: CodeRole): boolean => {
    if (folders[role] === undefined || dead.has(role)) {
      return false
    }
    const known = identities.get(role)
    if (known === undefined) {
      if (!acquire(role)) {
        return false
      }
      if (watching) {
        startWatch(role)
      }
      return true
    }
    let info: fs.BigIntStats | undefined
    try {
      info = fs.statSync(rootOf(role) as string, { bigint: true, throwIfNoEntry: false })
    } catch (error) {
      kill(
        role,
        `wishem: the folder ${rootOf(role) as string} cannot be read, so its code is not kept: ${message(error)}`,
      )
      return false
    }
    if (info === undefined) {
      kill(
        role,
        `wishem: the folder ${rootOf(role) as string} cannot be read, so its code is not kept: ENOENT: no such file or directory`,
      )
      return false
    }
    if (identityOf(info) !== known.id) {
      kill(role, `wishem: the folder ${rootOf(role) as string} was replaced, so its code is not kept`)
      return false
    }
    return true
  }

  const sameIdentity = (role: CodeRole): boolean => {
    const known = identities.get(role)
    if (known === undefined) {
      return false
    }
    try {
      const info = fs.statSync(rootOf(role) as string, { bigint: true, throwIfNoEntry: false })
      return info !== undefined && identityOf(info) === known.id
    } catch {
      return false
    }
  }

  const restartTimer = () => {
    if (closed) {
      return
    }
    clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      request('quiet')
    }, quietMs)
  }

  const startWatch = (role: CodeRole) => {
    const folder = rootOf(role)
    if (folder === undefined || watchers.has(role) || dead.has(role) || closed) {
      return
    }
    try {
      const watcher = fs.watch(folder, { persistent: false }, (_event, name) => {
        const changed = name
        if (changed === null || isCodeFileName(role, changed)) {
          restartTimer()
        }
      })
      watcher.on('error', (error: Error) => {
        log(`wishem: the watch of ${folder} failed: ${error.message}`)
        watcher.close()
        watchers.delete(role)
      })
      watchers.set(role, watcher)
    } catch (error) {
      // A role that has a line for its folder gives no second line.
      if (!warned.has(String(folders[role]))) {
        log(`wishem: cannot watch ${folder}: ${message(error)}`)
      }
    }
  }

  const request = (cause: Cause) => {
    if (closed) {
      return
    }
    pending = pending === 'quiet' || cause === 'quiet' ? 'quiet' : 'change'
    if (!draining) {
      draining = true
      running = drain()
    }
  }

  const drain = async () => {
    try {
      while (pending !== undefined && !closed) {
        const cause = pending
        pending = undefined
        try {
          await job(cause)
        } catch (error) {
          log(`wishem: the code storage failed: ${message(error)}`)
        }
      }
    } finally {
      newEdits.clear()
      draining = false
    }
  }

  const restart = () => {
    pending ??= 'change'
  }

  writer.subscribe((event: HubEvent) => {
    if (event.type !== 'applied') {
      return
    }
    const current = part()
    if (current !== seenPart) {
      if (event.input.type === REWIND_INPUT_TYPE) {
        for (const key of new Set([...Object.keys(seenPart), ...Object.keys(current)])) {
          const before = seenPart[key] as string | undefined
          if (
            before !== undefined &&
            before !== (current[key] as string | undefined) &&
            handTexts.get(key)?.has(hashOf(before)) === true &&
            !rewound.has(key)
          ) {
            rewound.set(key, event.input.seq - 1)
          }
          if (before !== undefined && !(key in current) && overwritten.delete(key)) {
            foreign.add(key)
          }
        }
      }
      seenPart = current
      request('change')
    }
  })

  const warnOnce = (key: string, reason: string, line: string) => {
    if (warned.get(key) === reason) {
      return false
    }
    warned.set(key, reason)
    log(line)
    return true
  }

  const secondRead = () => {
    const files = kept
    kept = []
    for (const entry of files) {
      let place = entry.place
      if (entry.crossDevice) {
        const copied = copyMoved({
          moved: entry.place,
          target: absolute(entry.path),
          folder: entry.folder,
          role: entry.role,
          modelFolder,
        })
        if (copied.place === undefined) {
          continue
        }
        if (copied.error !== undefined) {
          log(`wishem: the file before ${absolute(entry.path)} stays in ${copied.place}: ${copied.error.message}`)
          continue
        }
        place = copied.place
      }
      const read = readCodeFileSync(place)
      if (read.kind === 'text' && read.text !== entry.expected) {
        log(`wishem: ${absolute(entry.path)} was saved during its write. The save is in ${place}`)
      }
    }
  }

  const putBackAside = () => {
    for (const [key, entry] of [...aside]) {
      const target = absolute(key)
      const outcome = putBack(entry.moved, target, links.get(entry.role) !== false, options.onCommitStep)
      if (outcome === 'aside') {
        continue
      }
      aside.delete(key)
      if (outcome === 'later') {
        const folder = makeReplacedFolder(modelFolder)
        const result = keepMoved({ moved: entry.moved, target, folder, role: entry.role, modelFolder })
        removeEmpty(folder)
        if (result.place !== undefined && result.place !== entry.moved) {
          log(`wishem: ${target} has a newer file, so the file of a write that did not end is in ${result.place}`)
        }
      }
    }
  }

  const removeEmpty = (folder: string) => {
    for (const empty of [
      path.join(folder, 'scripts'),
      path.join(folder, 'views'),
      path.join(folder, 'tests'),
      folder,
    ]) {
      try {
        fs.rmdirSync(empty)
      } catch {
        // the folder has a file, or is gone
      }
    }
  }

  const job = async (cause: Cause): Promise<void> => {
    const taken: string[] = []
    const written: string[] = []
    const removed: string[] = []
    const held: string[] = []
    try {
      await body(cause, { taken, written, removed, held })
    } finally {
      options.onSync?.({ cause, taken, written, removed, held })
    }
  }

  interface Report {
    taken: string[]
    written: string[]
    removed: string[]
    held: string[]
  }

  const body = async (cause: Cause, report: Report): Promise<void> => {
    // Step 1: identity, put back, read.
    const usable = new Set<CodeRole>()
    for (const role of ROLES) {
      if (checkFolder(role)) {
        usable.add(role)
      }
    }
    putBackAside()
    const read = await readCodeFolders(
      Object.fromEntries(ROLES.filter((role) => usable.has(role)).map((role) => [role, rootOf(role)])),
      Object.fromEntries(synced),
    )
    for (const role of ROLES) {
      const reason = read.unreadable.get(role)
      if (reason !== undefined && usable.has(role)) {
        usable.delete(role)
        const folder = rootOf(role) as string
        warnOnce(
          folder,
          reason.reason,
          `wishem: the folder ${folder} cannot be read, so its code is not kept: ${reason.reason}`,
        )
      } else if (reason === undefined && folders[role] !== undefined) {
        warned.delete(rootOf(role) as string)
      }
    }
    if (cause === 'quiet') {
      secondRead()
    }

    const current = part()
    if (refusedPart !== current) {
      refused.clear()
      refusedPart = current
    }
    const keys = new Set<string>([
      ...synced.keys(),
      ...Object.keys(read.files),
      ...Object.keys(current),
      ...read.held.keys(),
    ])
    const edits = new Map<string, string | null>()
    const handPaths: string[] = []
    for (const key of [...keys].sort()) {
      const { role } = splitPath(key)
      if (!usable.has(role)) {
        continue
      }
      const disk = read.files[key] as string | undefined
      const sync = synced.get(key)
      const wanted = current[key] as string | undefined
      if (refused.has(key) && refused.get(key) !== disk) {
        refused.delete(key)
      }
      const reason = read.held.get(key)
      const isAside = aside.has(key)
      if (wanted !== undefined) {
        unremoved.delete(key)
      }
      if (reason !== undefined || isAside) {
        report.held.push(key)
        if (reason !== undefined && wanted === undefined && !isAside) {
          foreign.add(key)
        }
        if (reason !== undefined) {
          const named = warnOnce(key, reason, `wishem: ${absolute(key)} is not kept in the state: ${reason}`)
          if (wanted !== sync && !unwritten.has(key)) {
            unwritten.add(key)
            // one line per job names the file
            if (!named) {
              log(`wishem: ${absolute(key)} is not written: ${reason}`)
            }
          }
        }
        continue
      }
      warned.delete(key)
      if (!refused.has(key)) {
        unwritten.delete(key)
      }
      if (disk !== undefined) {
        newEdits.delete(key)
      }
      const block = blocked.get(key)
      if (block !== undefined) {
        if (block.disk === disk && block.part === wanted) {
          report.held.push(key)
          continue
        }
        blocked.delete(key)
      }
      if (disk === wanted) {
        if (disk === sync) {
          rewound.delete(key)
        }
        if (disk !== sync) {
          setSynced(key, disk)
        }
        continue
      }
      if (disk !== undefined && refused.get(key) === disk) {
        report.held.push(key)
        if (wanted === undefined) {
          foreign.add(key)
        }
        continue
      }
      if (disk === sync && !readOnly.has(role)) {
        continue
      }
      edits.set(key, disk ?? null)
      handPaths.push(key)
    }

    // The stop sends nothing: a path with an edit is skipped.
    const skipped = stopping ? new Set(edits.keys()) : new Set<string>()
    if (stopping) {
      edits.clear()
    }

    // Step 3.
    if (edits.size > 0 && cause !== 'quiet') {
      restartTimer()
      return
    }

    // Step 4.
    if (edits.size > 0) {
      const lines: string[] = []
      const folderLines = new Set<CodeRole>()
      const before = new Map([...edits.keys()].map((key) => [key, current[key] as string | undefined]))
      const sent = await sendEdits(edits, report)
      if (sent === 'stop') {
        return
      }
      for (const key of sent) {
        const disk = edits.get(key) as string | null
        const sync = synced.get(key)
        const { role } = splitPath(key)
        if (readOnly.has(role) && (disk ?? undefined) === sync) {
          folderLines.add(role)
        } else if (before.get(key) !== sync) {
          lines.push(`wishem: ${absolute(key)} was edited by hand at the same time, so the edit stays`)
        }
        setSynced(key, disk ?? undefined)
        rewound.delete(key)
        if (disk === null) {
          written.delete(key)
        } else {
          const hashes = handTexts.get(key) ?? new Set<string>()
          hashes.add(hashOf(disk))
          handTexts.set(key, hashes)
        }
      }
      for (const role of folderLines) {
        lines.push(`wishem: the folder ${rootOf(role) as string} is only read, so the state follows its files`)
      }
      lines.forEach((line) => {
        log(line)
      })
    }

    // Step 5.
    const fresh = part()
    const items: Item[] = []
    for (const key of new Set([...synced.keys(), ...Object.keys(fresh)])) {
      const { role, name } = splitPath(key)
      if (
        !usable.has(role) ||
        synced.get(key) === (fresh[key] as string | undefined) ||
        read.held.has(key) ||
        skipped.has(key) ||
        aside.has(key) ||
        blocked.has(key)
      ) {
        continue
      }
      if (refused.has(key)) {
        report.held.push(key)
        if ((fresh[key] as string | undefined) !== synced.get(key) && !unwritten.has(key)) {
          unwritten.add(key)
          log(`wishem: ${absolute(key)} is not written: the hub refused its text`)
        }
        continue
      }
      if (
        (fresh[key] as string | undefined) === undefined &&
        (foreign.has(key) || (foreignRoles.has(role) && !written.has(key)))
      ) {
        report.held.push(key)
        if (!unremoved.has(key)) {
          unremoved.add(key)
          log(`wishem: ${absolute(key)} is not removed: it was not state at that position`)
        }
        continue
      }
      items.push({
        path: key,
        role,
        name,
        target: absolute(key),
        text: fresh[key] ?? null,
        expected: synced.get(key),
        disk: read.files[key],
      })
    }
    const ordered = order(items)
    if (ordered.length === 0) {
      return
    }
    await write(ordered, report)
  }

  const setSynced = (key: string, text: string | undefined) => {
    if (text === undefined) {
      synced.delete(key)
    } else {
      synced.set(key, text)
    }
  }

  const sendEdits = async (edits: Map<string, string | null>, report: Report): Promise<string[] | 'stop'> => {
    const submit = async (files: Record<string, string | null>) => {
      const outcome = await input.submit(inputs.setFiles(files))
      return outcome
    }
    const all = Object.fromEntries(edits)
    const outcome = await submit(all)
    if (outcome.ok) {
      report.taken.push(...edits.keys())
      return [...edits.keys()]
    }
    if (outcome.reason === 'not-running') {
      return 'stop'
    }
    const accepted: string[] = []
    const entries = [...edits]
    const reject = (key: string, problems: readonly { message: string }[]) => {
      refused.set(key, edits.get(key) as string)
      if (edits.get(key) !== null && !(key in part())) {
        foreign.add(key)
      }
      for (const problem of problems) {
        warnOnce(`${key}|${problem.message}`, problem.message, `wishem: ${problem.message}`)
      }
    }
    if (entries.length === 1) {
      reject(entries[0][0], outcome.problems)
      return accepted
    }
    const removals = entries.filter(([, value]) => value === null)
    if (removals.length > 0) {
      const sent = await submit(Object.fromEntries(removals))
      if (sent.ok) {
        accepted.push(...removals.map(([key]) => key))
      } else if (sent.reason === 'not-running') {
        return 'stop'
      } else {
        removals.forEach(([key]) => {
          reject(key, sent.problems)
        })
      }
    }
    for (const [key, value] of entries.filter(([, entry]) => entry !== null)) {
      const sent = await submit({ [key]: value })
      if (sent.ok) {
        accepted.push(key)
      } else if (sent.reason === 'not-running') {
        return 'stop'
      } else {
        reject(key, sent.problems)
      }
    }
    report.taken.push(...accepted)
    return accepted
  }

  const order = (items: Item[]): Item[] => {
    const writes = items.filter((item) => item.text !== null)
    const removals = items.filter((item) => item.text === null)
    const byPath = (a: Item, b: Item) =>
      a.path < b.path ? -1
      : a.path > b.path ? 1
      : 0
    const plain = [
      ...writes.filter((item) => !SIDECAR.test(item.name)).sort(byPath),
      ...writes.filter((item) => SIDECAR.test(item.name)).sort(byPath),
      ...removals.filter((item) => SIDECAR.test(item.name)).sort(byPath),
      ...removals.filter((item) => !SIDECAR.test(item.name)).sort(byPath),
    ]
    const pairOf = (write: Item) =>
      removals.find(
        (removal) =>
          removal.role === write.role &&
          removal.name !== write.name &&
          removal.name.toLowerCase() === write.name.toLowerCase(),
      )
    const paired = new Set(writes.map(pairOf).filter((item): item is Item => item !== undefined))
    const result: Item[] = []
    for (const item of plain) {
      if (paired.has(item)) {
        continue
      }
      const pair = item.text === null ? undefined : pairOf(item)
      if (pair !== undefined) {
        result.push(pair)
      }
      result.push(item)
    }
    return result
  }

  const pairedRemoval = (items: Item[], index: number): boolean => {
    const item = items[index]
    const next = items.at(index + 1)
    return (
      item.text === null &&
      next !== undefined &&
      next.text !== null &&
      next.role === item.role &&
      next.name !== item.name &&
      next.name.toLowerCase() === item.name.toLowerCase()
    )
  }

  const block = (key: string, disk: string | undefined, wanted: string | undefined, line: string) => {
    blocked.set(key, { disk, part: wanted })
    log(line)
  }

  const write = async (items: Item[], report: Report): Promise<void> => {
    // Step 6: prepare.
    let replaced: string | undefined
    const prepared: Item[] = []
    const discardAll = () => {
      for (const item of prepared) {
        item.prepared?.discard()
      }
      if (replaced !== undefined) {
        removeEmpty(replaced)
      }
    }
    const first = items.find((item) => item.expected !== undefined)
    if (first !== undefined) {
      try {
        replaced = makeReplacedFolder(modelFolder)
      } catch (error) {
        log(`wishem: cannot write ${first.target}: the file before it cannot be kept: ${message(error)}`)
        return
      }
    }
    for (const role of new Set(items.map((item) => item.role))) {
      if (links.has(role) || readOnly.has(role)) {
        continue
      }
      const known = await hasHardLinks(rootOf(role) as string)
      if (known !== undefined) {
        links.set(role, known)
      }
      if (known === false) {
        log(
          `wishem: the folder ${rootOf(role) as string} has no hard links, so a save at the moment of a write can be lost`,
        )
      }
    }
    for (const item of items) {
      try {
        item.prepared = await prepareChange({
          target: item.target,
          text: item.text,
          expected: item.expected,
          hardLinks: links.get(item.role) !== false,
          onStep: options.onCommitStep,
        })
        prepared.push(item)
      } catch (error) {
        discardAll()
        if (codeOf(error) === 'ENAMETOOLONG') {
          block(item.path, item.disk, item.text ?? undefined, `wishem: cannot write ${item.target}: ${message(error)}`)
          for (const other of items) {
            if (
              other.text === null &&
              other.role === item.role &&
              other.name !== item.name &&
              other.name.toLowerCase() === item.name.toLowerCase()
            ) {
              blocked.set(other.path, { disk: other.disk, part: undefined })
            }
          }
          restart()
        } else {
          log(`wishem: cannot write ${item.target}: ${message(error)}`)
        }
        return
      }
    }
    await options.holdWrite?.(items.map((item) => item.path))

    // The block: no `await`.
    const outcome = commitAll(items, replaced)
    for (const line of outcome.lines) {
      log(line)
    }
    report.written.push(...outcome.written)
    report.removed.push(...outcome.removed)
    if (outcome.committed) {
      restartTimer()
    }
    if (outcome.next === 'again') {
      restart()
    }
  }

  interface Outcome {
    lines: string[]
    written: string[]
    removed: string[]
    committed: boolean
    done: Item[]
    places: Map<Item, string>
    next: 'again' | 'end'
  }

  const commitAll = (items: Item[], replaced: string | undefined): Outcome => {
    const out: Outcome = {
      lines: [],
      written: [],
      removed: [],
      committed: false,
      done: [],
      places: new Map(),
      next: 'end',
    }
    const moves: { item: Item; moved: string; result: CommitResult['result'] }[] = []
    const discardFrom = (index: number) => {
      for (const item of items.slice(index)) {
        item.prepared?.discard()
      }
    }
    // Pass 1.
    const current = part()
    for (const item of items) {
      let different = (current[item.path] as string | undefined) !== (item.text ?? undefined)
      if (!different && !sameIdentity(item.role)) {
        different = true
      }
      if (!different && item.expected !== undefined) {
        const read = readCodeFileSync(item.target)
        different =
          read.kind === 'text' ? read.text !== item.disk
          : read.kind === 'absent' ? item.disk !== undefined
          : true
      }
      if (different) {
        discardFrom(0)
        out.next = 'again'
        if (replaced !== undefined) {
          removeEmpty(replaced)
        }
        return out
      }
    }
    // Pass 2.
    let removal: { item: Item; moved: string | undefined } | undefined
    let failedEnd = false
    for (const [index, item] of items.entries()) {
      if (!sameIdentity(item.role)) {
        discardFrom(index)
        out.next = 'again'
        break
      }
      let result: CommitResult
      try {
        result = (item.prepared as PreparedChange).commit()
      } catch (error) {
        result = { result: 'failed', error: toError(error) }
      }
      if (result.result !== 'failed') {
        out.committed = true
      }
      if (result.moved !== undefined) {
        moves.push({ item, moved: result.moved, result: result.result })
      }
      if (result.aside !== undefined) {
        aside.set(item.path, { moved: result.aside, role: item.role })
        out.lines.push(
          `wishem: cannot put back ${item.target}: no way to put it back worked. The file is ${result.aside}`,
        )
      }
      const pairStart = pairedRemoval(items, index)
      if (result.result === 'done') {
        out.committed = true
        if (pairStart) {
          removal = { item, moved: result.moved }
          continue
        }
        if (removal !== undefined) {
          setSynced(removal.item.path, undefined)
          written.delete(removal.item.path)
          out.removed.push(removal.item.path)
          out.done.push(removal.item)
          removal = undefined
        }
        setSynced(item.path, item.text ?? undefined)
        if (item.text !== null) {
          if (foreign.delete(item.path) && item.disk !== undefined) {
            overwritten.add(item.path)
          } else {
            overwritten.delete(item.path)
          }
          written.add(item.path)
        } else {
          written.delete(item.path)
          overwritten.delete(item.path)
        }
        out.done.push(item)
        ;(item.text === null ? out.removed : out.written).push(item.path)
        continue
      }
      if (removal !== undefined && result.result === 'failed') {
        const pair = removal
        removal = undefined
        const index2 = moves.findIndex((move) => move.item === pair.item)
        const back =
          pair.moved === undefined ?
            'gone'
          : putBack(pair.moved, pair.item.target, links.get(pair.item.role) !== false, options.onCommitStep)
        if (back === 'aside' && pair.moved !== undefined) {
          aside.set(pair.item.path, { moved: pair.moved, role: pair.item.role })
          out.lines.push(
            `wishem: cannot put back ${pair.item.target}: no way to put it back worked. The file is ${pair.moved}`,
          )
        }
        if (index2 >= 0 && back !== 'later') {
          moves.splice(index2, 1)
        }
      } else if (removal !== undefined) {
        setSynced(removal.item.path, undefined)
        out.removed.push(removal.item.path)
        out.done.push(removal.item)
        removal = undefined
      }
      if (result.result === 'failed') {
        const error = result.error
        if (codeOf(error) === 'ENAMETOOLONG') {
          block(item.path, item.disk, item.text ?? undefined, `wishem: cannot write ${item.target}: ${message(error)}`)
          out.next = 'again'
        } else {
          out.lines.push(`wishem: cannot write ${item.target}: ${message(error)}`)
          failedEnd = true
        }
      } else {
        const isNew = item.expected === undefined && item.text !== null
        if (isNew) {
          if (newEdits.has(item.path)) {
            block(
              item.path,
              item.disk,
              item.text,
              `wishem: cannot write ${item.target}: the name is taken by a file that is not state`,
            )
            for (const other of items) {
              if (
                other.text === null &&
                other.role === item.role &&
                other.name !== item.name &&
                other.name.toLowerCase() === item.name.toLowerCase()
              ) {
                blocked.set(other.path, { disk: other.disk, part: undefined })
              }
            }
          }
          newEdits.add(item.path)
        }
        out.next = 'again'
      }
      discardFrom(index + 1)
      break
    }
    if (removal !== undefined) {
      setSynced(removal.item.path, undefined)
      out.removed.push(removal.item.path)
      out.done.push(removal.item)
    }
    if (out.next === 'end' && out.committed && !failedEnd) {
      out.next = 'again'
    }
    // Keep the moved files in the replaced folder.
    for (const move of moves) {
      keepFile(move.item, move.moved, move.result, replaced, out)
    }
    if (replaced !== undefined && !kept.some((entry) => entry.folder === replaced)) {
      removeEmpty(replaced)
    }
    const bySeq = new Map<number, { paths: string[]; folder: string }>()
    for (const item of out.done) {
      const seq = rewound.get(item.path)
      const place = out.places.get(item)
      if (seq !== undefined) {
        rewound.delete(item.path)
        if (place !== undefined) {
          const group = bySeq.get(seq) ?? { paths: [], folder: path.dirname(path.dirname(place)) }
          group.paths.push(item.path)
          bySeq.set(seq, group)
        }
      }
    }
    for (const item of out.done) {
      const place = out.places.get(item)
      const before = place === undefined ? '' : ` (the file before it: ${place})`
      out.lines.push(
        item.text === null ? `wishem: removed ${item.target}${before}` : `wishem: wrote ${item.target}${before}`,
      )
    }
    for (const [seq, group] of bySeq) {
      out.lines.push(
        `wishem: the rewind replaced hand edits of ${group.paths.sort().join(', ')}. They are in ${group.folder}. A rewind to ${String(seq)} restores them.`,
      )
    }
    return out
  }

  const keepFile = (
    item: Item,
    moved: string,
    result: CommitResult['result'],
    replaced: string | undefined,
    out: Outcome,
  ) => {
    if (replaced === undefined) {
      return
    }
    const move = { moved, target: item.target, folder: replaced, role: item.role, modelFolder }
    const result2 = keepMoved(move)
    if (result2.crossDevice && item.expected !== undefined) {
      kept.push({
        path: item.path,
        place: moved,
        expected: item.expected,
        crossDevice: true,
        role: item.role,
        folder: replaced,
      })
      return
    }
    if (result2.place === undefined) {
      return
    }
    if (result2.place === moved || result2.error !== undefined) {
      out.lines.push(
        `wishem: the file before ${item.target} stays in ${result2.place}${result2.error === undefined ? '' : `: ${result2.error.message}`}`,
      )
      return
    }
    const text = readCodeFileSync(result2.place)
    if (result === 'done') {
      out.places.set(item, result2.place)
    } else if (text.kind === 'text' && text.text !== item.expected) {
      out.lines.push(
        `wishem: ${item.target} has a newer file, so the file of a write that did not end is in ${result2.place}`,
      )
      return
    }
    if (item.expected !== undefined) {
      kept.push({
        path: item.path,
        place: result2.place,
        expected: item.expected,
        crossDevice: false,
        role: item.role,
        folder: replaced,
      })
    }
  }

  const stop = async () => {
    stopping = true
    try {
      await job('quiet')
    } catch (error) {
      log(`wishem: the code storage failed: ${message(error)}`)
    }
    secondRead()
    for (const key of [...new Set([...synced.keys(), ...Object.keys(part())])].sort()) {
      const { role } = splitPath(key)
      if (folders[role] !== undefined && synced.get(key) !== (part()[key] as string | undefined)) {
        log(`wishem: the process stops, and ${absolute(key)} does not hold the last change of the code`)
      }
    }
  }

  return {
    watch: () => {
      if (watching || closed) {
        return
      }
      watching = true
      for (const role of ROLES) {
        startWatch(role)
      }
      request('quiet')
    },
    close: () => {
      closing ??= (async () => {
        closed = true
        clearTimeout(timer)
        timer = undefined
        for (const watcher of watchers.values()) {
          watcher.close()
        }
        watchers.clear()
        await running
        await stop()
        for (const { fd } of identities.values()) {
          if (fd !== undefined) {
            try {
              fs.closeSync(fd)
            } catch {
              // the handle is gone
            }
          }
        }
        identities.clear()
        input.close()
        writer.close()
      })()
      return closing
    },
  }
}
