import fs from 'node:fs'
import { readdir } from 'node:fs/promises'
import path from 'node:path'

import { CODE_LIMITS, isCodeFileName } from '@thrashplay/wishem-core'
import type { CodePart, CodeRole } from '@thrashplay/wishem-core'

export interface CodeFolders {
  /**
   * Absolute paths.
   */
  readonly scripts?: string
  readonly views?: string
  readonly tests?: string
  /**
   * The folders that the storage reads and never changes. Default: none.
   */
  readonly readOnly?: readonly CodeRole[]
}

export interface CodeRead {
  readonly files: CodePart
  /**
   * The path and the reason of each file that is not state.
   */
  readonly held: ReadonlyMap<string, string>
  /**
   * The role and the reason. `code` is the code of the error, for example `EACCES`.
   */
  readonly unreadable: ReadonlyMap<CodeRole, { readonly reason: string; readonly code?: string }>
}

/**
 * The result of the read of one code file: the text, a reason that the file is not state, or no entry.
 */
export type FileRead =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'reason'; readonly reason: string; readonly code?: string }
  | { readonly kind: 'absent' }

const NOT_REGULAR = 'it is not a regular file'
const NOT_UTF8 = 'it is not UTF-8 text'
const TOO_LARGE = `it has more than ${String(CODE_LIMITS.fileBytes)} bytes`
const TOO_MANY_BYTES = `the code has more than ${String(CODE_LIMITS.totalBytes)} bytes`
const TOO_MANY_FILES = `the code has more than ${String(CODE_LIMITS.files)} files`
const GONE = 'the file does not exist'
const ROLES: readonly CodeRole[] = ['scripts', 'views', 'tests']

const reason = (text: string, code?: string): FileRead =>
  code === undefined ? { kind: 'reason', reason: text } : { kind: 'reason', reason: text, code }

const failure = (error: unknown): FileRead => {
  const code = (error as NodeJS.ErrnoException).code
  if (code === 'ENOENT') {
    return { kind: 'absent' }
  }
  if (code === 'ELOOP' || code === 'ENXIO') {
    return reason(NOT_REGULAR)
  }
  return reason(error instanceof Error ? error.message : String(error), code)
}

const decode = (bytes: Buffer): FileRead => {
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
    return text.includes('\u0000') ? reason(NOT_UTF8) : { kind: 'text', text }
  } catch {
    return reason(NOT_UTF8)
  }
}

/**
 * The flags of the open: no link, no wait for a FIFO. Both are 0 on Windows.
 */
const openFlags = () =>
  fs.constants.O_RDONLY |
  ((fs.constants.O_NOFOLLOW as number | undefined) ?? 0) |
  ((fs.constants.O_NONBLOCK as number | undefined) ?? 0)

interface Opened {
  readonly fd: number
  readonly size: number
}

/**
 * Looks at a file and opens it. A result that is not an open file is final.
 */
const inspect = (file: string): Opened | FileRead => {
  let fd: number | undefined
  try {
    if (!fs.lstatSync(file).isFile()) {
      return reason(NOT_REGULAR)
    }
    fd = fs.openSync(file, openFlags())
    const info = fs.fstatSync(fd)
    if (!info.isFile()) {
      fs.closeSync(fd)
      return reason(NOT_REGULAR)
    }
    if (info.size > CODE_LIMITS.fileBytes) {
      fs.closeSync(fd)
      return reason(TOO_LARGE)
    }
    return { fd, size: info.size }
  } catch (error) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd)
      } catch {
        // the handle is gone
      }
    }
    return failure(error)
  }
}

/**
 * Reads at most `cap` bytes and closes the handle. `more` is true when the file has more than `cap` bytes.
 * `counter.bytes` gets each byte that is read, also when the read fails.
 */
const readHandle = (
  fd: number,
  cap: number,
  counter: { bytes: number } = { bytes: 0 },
): { bytes: Buffer; more: boolean } | FileRead => {
  try {
    const buffer = Buffer.alloc(cap)
    let length = 0
    while (length < cap) {
      const count = fs.readSync(fd, buffer, length, cap - length, null)
      if (count === 0) {
        break
      }
      length += count
      counter.bytes += count
    }
    return { bytes: buffer.subarray(0, length), more: length === cap && fs.fstatSync(fd).size > cap }
  } catch (error) {
    return failure(error)
  } finally {
    try {
      fs.closeSync(fd)
    } catch {
      // the handle is gone
    }
  }
}

const isOpened = (value: Opened | FileRead): value is Opened => 'fd' in value

/**
 * Reads one code file as the storage reads it at a compare: the text, a reason that the file is not state, or `absent`.
 * It follows no link and does not block on a FIFO.
 */
export const readCodeFileSync = (file: string): FileRead => {
  const opened = inspect(file)
  if (!isOpened(opened)) {
    return opened
  }
  const read = readHandle(opened.fd, CODE_LIMITS.fileBytes)
  if ('kind' in read) {
    return read
  }
  return read.more ? reason(TOO_LARGE) : decode(read.bytes)
}

interface Candidate {
  readonly path: string
  readonly file: string
  readonly size?: number
}

const compareNames = (a: Candidate, b: Candidate) =>
  a.path < b.path ? -1
  : a.path > b.path ? 1
  : 0

/**
 * The order of the limits: the paths of the last sync with their size, the other paths of it, the other paths.
 */
const orderCandidates = (candidates: Candidate[], synced: CodePart): Candidate[] => {
  const group = (candidate: Candidate) => {
    const text = synced[candidate.path] as string | undefined
    if (text === undefined) {
      return 2
    }
    return candidate.size === Buffer.byteLength(text, 'utf8') ? 0 : 1
  }
  return [...candidates].sort((a, b) => group(a) - group(b) || compareNames(a, b))
}

/**
 * Reads the code files of the folders. A read takes at most 4 MiB and 1000 files, in the order of the last sync (`synced`).
 */
export const readCodeFolders = async (folders: CodeFolders, synced: CodePart = {}): Promise<CodeRead> => {
  const files: Record<string, string> = {}
  const held = new Map<string, string>()
  const unreadable = new Map<CodeRole, { reason: string; code?: string }>()
  const candidates: Candidate[] = []

  for (const role of ROLES) {
    const folder = folders[role]
    if (folder === undefined) {
      continue
    }
    try {
      const entries = await readdir(folder, { withFileTypes: true })
      for (const entry of entries) {
        if (!isCodeFileName(role, entry.name)) {
          continue
        }
        const file = path.join(folder, entry.name)
        const key = `${role}/${entry.name}`
        if (!entry.isFile()) {
          held.set(key, NOT_REGULAR)
          continue
        }
        let size: number | undefined
        if (key in synced) {
          try {
            size = fs.lstatSync(file, { throwIfNoEntry: false })?.size
          } catch (error) {
            held.set(key, error instanceof Error ? error.message : String(error))
            continue
          }
        }
        candidates.push({ path: key, file, size })
      }
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      const message = error instanceof Error ? error.message : String(error)
      unreadable.set(role, code === undefined ? { reason: message } : { reason: message, code })
    }
  }

  let total = 0
  let count = 0
  for (const candidate of orderCandidates(candidates, synced)) {
    const opened = inspect(candidate.file)
    if (!isOpened(opened)) {
      if (opened.kind === 'text') {
        continue
      }
      held.set(candidate.path, opened.kind === 'absent' ? GONE : opened.reason)
      continue
    }
    const remaining = CODE_LIMITS.totalBytes - total
    if (count >= CODE_LIMITS.files || opened.size > remaining) {
      fs.closeSync(opened.fd)
      held.set(candidate.path, count >= CODE_LIMITS.files ? TOO_MANY_FILES : TOO_MANY_BYTES)
      continue
    }
    const counter = { bytes: 0 }
    const read = readHandle(opened.fd, Math.min(CODE_LIMITS.fileBytes, remaining), counter)
    total += counter.bytes
    if ('kind' in read) {
      held.set(
        candidate.path,
        read.kind === 'absent' ? GONE
        : read.kind === 'reason' ? read.reason
        : NOT_UTF8,
      )
      continue
    }
    if (read.more) {
      held.set(candidate.path, read.bytes.length >= CODE_LIMITS.fileBytes ? TOO_LARGE : TOO_MANY_BYTES)
      continue
    }
    const decoded = decode(read.bytes)
    if (decoded.kind === 'text') {
      files[candidate.path] = decoded.text
      count += 1
    } else if (decoded.kind === 'reason') {
      held.set(candidate.path, decoded.reason)
    }
  }

  const ordered: Record<string, string> = {}
  for (const key of Object.keys(files).sort(order)) {
    ordered[key] = files[key]
  }
  return { files: ordered, held, unreadable }
}

function order(a: string, b: string): number {
  return (
    a < b ? -1
    : a > b ? 1
    : 0
  )
}
