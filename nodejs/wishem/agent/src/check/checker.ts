import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { resolve } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { FolderError, isCodeName } from '../tools/folders.js'
import type { FromProcess, ToProcess } from './messages.js'
import { PROCESS_FILE, processArguments, processForkOptions } from './options.js'
import type { CodeCheck, CodeKind, CodeProblem } from './problems.js'
import { QueueError, createQueue } from './queue.js'
import { createFileReader, listLinks, listOthers, rootOf } from './read-files.js'
import type { FileReader } from './read-files.js'

export type { CodeCheck, CodeKind, CodeProblem }

export interface CodeFiles {
  /**
   * The absolute path of the scripts folder or the views folder.
   */
  readonly folder: string
  /**
   * A folder around `folder` whose files a view can import. Default: `folder`.
   */
  readonly importRoot?: string
  /**
   * Package name → real package folder that a view imports.
   */
  readonly packages?: Readonly<Record<string, string>>
  /**
   * Texts that replace files, by the path in `folder` with `/`. `null`: the file does not exist.
   */
  readonly texts?: Readonly<Record<string, string | null>>
}

export type CodeCheckReason = 'time' | 'memory' | 'size' | 'files' | 'busy' | 'closed' | 'failed'

/**
 * The error of a check that a limit or a fault ends. The message is for the designer.
 */
export class CodeCheckError extends Error {
  readonly reason: CodeCheckReason

  constructor(reason: CodeCheckReason, message: string) {
    super(message)
    this.name = 'CodeCheckError'
    this.reason = reason
  }
}

export interface CodeChecker {
  /**
   * `sidecar` is the text of the sidecar file. Rejects with a `CodeCheckError`.
   */
  checkCode(
    kind: CodeKind,
    name: string,
    code: string,
    sidecar: string,
    definitions: readonly ComponentTypeDefinition[],
    files: CodeFiles,
    /**
     * Called before a waiting check starts. `false`: the check rejects with `closed`.
     */
    options?: { readonly isWanted?: () => boolean },
  ): Promise<CodeCheck>
  /**
   * Checks a helper file `file` (for example `rules.ts`) of `files.folder`. Rejects with a `CodeCheckError`.
   */
  checkHelper(
    kind: CodeKind,
    file: string,
    code: string,
    files: CodeFiles,
    options?: { readonly isWanted?: () => boolean },
  ): Promise<CodeCheck>
  /**
   * Resolves each specifier from a file of the scripts folder `files.folder`, with the rules of `checkScript`. Gives
   * the absolute path of the types file of each specifier, or `null`. Rejects with a `CodeCheckError`.
   */
  resolvePackage(files: CodeFiles, specifiers: readonly string[]): Promise<(string | null)[]>
  /**
   * Ends the running and the waiting checks with `closed`, and ends each process. Gives the same promise on each call.
   */
  close(): Promise<void>
}

export interface CodeCheckerOptions {
  /**
   * Default 10000.
   */
  timeoutMs?: number
  /**
   * The limit of the JavaScript heap of a check. Default 512.
   */
  memoryMb?: number
  /**
   * Default 60000.
   */
  idleMs?: number
  /**
   * For tests: called with the process ID when the process starts a check.
   */
  onStarted?: (pid: number) => void
  /**
   * For tests: called after the exit of a process.
   */
  onExit?: (pid: number, code: number | null, signal: string | null) => void
}

const MAX_CODE_BYTES = 262144
export const MAX_SIDECAR_BYTES = 65536
const MAX_WAITING = 4

interface Proc {
  readonly child: ChildProcess
  readonly pid: number
  readonly exited: Promise<void>
  isDead: boolean
}

interface Active {
  readonly id: number
  readonly proc: Proc
  isEnding: boolean
  /**
   * Ends the check with an error. A limit kills the process first, and the rejection comes after the exit.
   */
  fail(reason: CodeCheckReason, message: string, kill: boolean): void
}

const seconds = (ms: number): string => String(ms / 1000)

const timeText = (timeoutMs: number): string =>
  `The check did not end in ${seconds(timeoutMs)} seconds, so it was stopped. Nothing changed. Make the types of the code simpler, and check again.`

const memoryText = (memoryMb: number): string =>
  `The check needed more than ${String(memoryMb)} MB of JavaScript heap, so it was stopped. Nothing changed. Make the code or its types smaller, and check again.`

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * Throws a `CodeCheckError` with the reason `size` when the code or the sidecar is larger than its limit.
 */
export const checkSizes = (code: string, sidecar?: string): void => {
  const codeBytes = Buffer.byteLength(code)
  if (codeBytes > MAX_CODE_BYTES) {
    throw new CodeCheckError(
      'size',
      `The code has ${String(codeBytes)} bytes. The limit is ${String(MAX_CODE_BYTES)} bytes.`,
    )
  }
  const sidecarBytes = sidecar === undefined ? 0 : Buffer.byteLength(sidecar)
  if (sidecarBytes > MAX_SIDECAR_BYTES) {
    throw new CodeCheckError(
      'size',
      `The sidecar has ${String(sidecarBytes)} bytes. The limit is ${String(MAX_SIDECAR_BYTES)} bytes.`,
    )
  }
}

/**
 * Makes a checker. It starts the code check process at the first check and keeps it for the next checks.
 */
export const createCodeChecker = (options: CodeCheckerOptions = {}): CodeChecker => {
  const timeoutMs = options.timeoutMs ?? 10_000
  const memoryMb = options.memoryMb ?? 512
  const idleMs = options.idleMs ?? 60_000
  const queue = createQueue(MAX_WAITING)
  const processes = new Set<Proc>()
  let current: Proc | undefined
  let active: Active | undefined
  let idleTimer: NodeJS.Timeout | undefined
  let pending = 0
  let nextId = 0
  let isClosed = false
  let closing: Promise<void> | undefined

  const clearIdle = (): void => {
    clearTimeout(idleTimer)
    idleTimer = undefined
  }

  const resolvers = new Map<Proc, () => void>()
  const resolveExit = (proc: Proc): void => {
    resolvers.get(proc)?.()
    resolvers.delete(proc)
  }

  const handleExit = (proc: Proc, code: number | null, signal: NodeJS.Signals | null): void => {
    proc.isDead = true
    if (current === proc) {
      current = undefined
      clearIdle()
    }
    processes.delete(proc)
    try {
      options.onExit?.(proc.pid, code, signal)
    } finally {
      resolveExit(proc)
      const running = active
      if (running?.proc === proc && !running.isEnding) {
        if (signal === 'SIGABRT' || code === 134) {
          running.fail('memory', memoryText(memoryMb), false)
        } else {
          const how = signal ?? String(code)
          running.fail('failed', `The check process ended (${how}). Check again.`, false)
        }
      }
    }
  }

  const spawn = (): Proc => {
    let child: ChildProcess
    try {
      child = fork(PROCESS_FILE, processArguments(memoryMb, timeoutMs), processForkOptions())
    } catch (error) {
      throw new CodeCheckError('failed', `The check process cannot start: ${messageOf(error)}`)
    }
    let done!: () => void
    const exited = new Promise<void>((resolve) => {
      done = resolve
    })
    const proc: Proc = { child, pid: child.pid ?? -1, exited, isDead: false }
    resolvers.set(proc, done)
    processes.add(proc)
    current = proc
    child.on('exit', (code, signal) => {
      handleExit(proc, code, signal)
    })
    child.on('error', (error) => {
      if (child.pid === undefined && !proc.isDead) {
        proc.isDead = true
        if (current === proc) {
          current = undefined
        }
        processes.delete(proc)
        resolveExit(proc)
        if (active?.proc === proc) {
          active.fail('failed', `The check process cannot start: ${error.message}`, false)
        }
      }
    })
    return proc
  }

  const kill = (proc: Proc): void => {
    if (!proc.isDead) {
      try {
        proc.child.kill('SIGKILL')
      } catch {
        // The process is gone.
      }
    }
  }

  const armIdle = (): void => {
    clearIdle()
    const proc = current
    if (proc === undefined || isClosed) {
      return
    }
    idleTimer = setTimeout(() => {
      if (current === proc) {
        current = undefined
      }
      kill(proc)
    }, idleMs)
  }

  interface Exchange<T> {
    /**
     * Answers the paths that the check needs. A resolve has none.
     */
    readonly reader?: FileReader
    readonly message: (id: number) => ToProcess
    /**
     * Gives the value of the message that ends the exchange, or `undefined` for a message of another kind.
     */
    readonly accept: (message: FromProcess) => T | undefined
  }

  /**
   * Sends one message to the process, and gives the value of its answer. The limits and the faults end it.
   */
  const exchange = <T>(config: Exchange<T>): Promise<T> => {
    const proc = current ?? spawn()
    const id = (nextId += 1)
    return new Promise<T>((resolve, reject) => {
      const state: { timer?: NodeJS.Timeout } = {}
      const settle = (settleWith: () => void): void => {
        clearTimeout(state.timer)
        proc.child.off('message', onMessage)
        if (active === self) {
          active = undefined
        }
        settleWith()
      }
      const self: Active = {
        id,
        proc,
        isEnding: false,
        fail: (reason, message, mustKill) => {
          if (self.isEnding) {
            return
          }
          self.isEnding = true
          clearTimeout(state.timer)
          if (!mustKill) {
            settle(() => {
              reject(new CodeCheckError(reason, message))
            })
            return
          }
          if (current === proc) {
            current = undefined
          }
          kill(proc)
          void proc.exited.then(() => {
            settle(() => {
              reject(new CodeCheckError(reason, message))
            })
          })
        },
      }
      const send = (message: ToProcess): void => {
        proc.child.send(message, () => undefined)
      }
      const onMessage = (message: FromProcess): void => {
        if (self.isEnding || message.id !== id) {
          return
        }
        switch (message.kind) {
          case 'started':
            options.onStarted?.(proc.pid)
            break
          case 'need':
            config.reader?.answer(message.paths).then(
              (answers) => {
                if (!self.isEnding) {
                  send({ kind: 'files', id, files: answers })
                }
              },
              (error: unknown) => {
                self.fail('files', messageOf(error), true)
              },
            )
            break
          case 'result':
          case 'resolved': {
            const value = config.accept(message)
            if (value !== undefined) {
              self.isEnding = true
              settle(() => {
                resolve(value)
              })
            }
            break
          }
          case 'failed':
            self.fail('failed', `The check failed: ${message.message}`, false)
            break
          case 'limit':
            self.fail(message.reason, message.reason === 'time' ? timeText(timeoutMs) : memoryText(memoryMb), true)
            break
        }
      }
      active = self
      proc.child.on('message', onMessage)
      state.timer = setTimeout(() => {
        self.fail('time', timeText(timeoutMs), true)
      }, timeoutMs)
      send(config.message(id))
    })
  }

  const run = async (
    kind: CodeKind,
    name: string,
    code: string,
    sidecar: string,
    definitions: readonly ComponentTypeDefinition[],
    files: CodeFiles,
    isHelper = false,
  ): Promise<CodeCheck> => {
    clearIdle()
    let others
    let links: string[]
    try {
      others = isHelper ? [] : await listOthers(kind, name, files)
      links = await listLinks(kind, name, files, isHelper)
    } catch (error) {
      throw new CodeCheckError('files', messageOf(error))
    }
    if (isClosed) {
      throw new CodeCheckError('closed', 'The tool server is closing.')
    }
    const reader = createFileReader({ kind, name, code, sidecar, files, ...(isHelper ? { helper: true } : {}) })
    return exchange<CodeCheck>({
      reader,
      message: (id) => ({
        kind: 'check',
        id,
        request: {
          kind,
          name,
          code,
          sidecar,
          definitions,
          folder: files.folder,
          root: rootOf(files),
          others,
          links,
          ...(files.packages === undefined ? {} : { viewPackages: files.packages }),
          ...(isHelper ? { helper: true } : {}),
        },
      }),
      accept: (message) => (message.kind === 'result' ? message.check : undefined),
    })
  }

  const runResolve = (folder: string, specifiers: readonly string[]): Promise<(string | null)[]> => {
    clearIdle()
    if (isClosed) {
      return Promise.reject(new CodeCheckError('closed', 'The tool server is closing.'))
    }
    return exchange<(string | null)[]>({
      message: (id) => ({ kind: 'resolve', id, request: { folder, specifiers } }),
      accept: (message) => (message.kind === 'resolved' ? message.paths : undefined),
    })
  }

  /**
   * Runs a job in the queue of the checker. A full queue and a close end it with a `CodeCheckError`.
   */
  const enqueue = async <T>(job: () => Promise<T>, isWanted?: () => boolean): Promise<T> => {
    pending += 1
    try {
      return await queue.enqueue(job, isWanted)
    } catch (error) {
      if (error instanceof QueueError) {
        if (error.reason === 'busy') {
          throw new CodeCheckError(
            'busy',
            `${String(MAX_WAITING + 1)} checks run or wait. Wait for their results, and check again.`,
          )
        }
        throw new CodeCheckError(
          'closed',
          error.reason === 'unwanted' ? 'The wish session is closed.' : 'The tool server is closing.',
        )
      }
      if (error instanceof FolderError) {
        throw new CodeCheckError('files', error.message)
      }
      throw error
    } finally {
      pending -= 1
      if (pending === 0) {
        armIdle()
      }
    }
  }

  const checkCode: CodeChecker['checkCode'] = async (kind, name, code, sidecar, definitions, files, checkOptions) => {
    if (isClosed) {
      throw new CodeCheckError('closed', 'The tool server is closing.')
    }
    if (!isCodeName(name)) {
      throw new CodeCheckError('failed', `The name "${name}" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.`)
    }
    checkSizes(code, sidecar)
    const normalized: CodeFiles = {
      ...files,
      folder: resolve(files.folder),
      ...(files.importRoot === undefined ? {} : { importRoot: resolve(files.importRoot) }),
    }
    return enqueue(() => run(kind, name, code, sidecar, definitions, normalized), checkOptions?.isWanted)
  }

  const checkHelper: CodeChecker['checkHelper'] = async (kind, file, code, files, checkOptions) => {
    if (isClosed) {
      throw new CodeCheckError('closed', 'The tool server is closing.')
    }
    if (file === '' || file === '.' || file === '..' || file.includes('/') || file.includes('\\')) {
      throw new CodeCheckError('failed', `The file name "${file}" is not correct. A helper file name has no "/".`)
    }
    checkSizes(code)
    const normalized: CodeFiles = {
      ...files,
      folder: resolve(files.folder),
      ...(files.importRoot === undefined ? {} : { importRoot: resolve(files.importRoot) }),
    }
    return enqueue(() => run(kind, file, code, '', [], normalized, true), checkOptions?.isWanted)
  }

  const resolvePackage: CodeChecker['resolvePackage'] = async (files, specifiers) => {
    if (isClosed) {
      throw new CodeCheckError('closed', 'The tool server is closing.')
    }
    const folder = resolve(files.folder)
    return enqueue(() => runResolve(folder, specifiers))
  }

  const close = (): Promise<void> => {
    closing ??= (async () => {
      isClosed = true
      queue.close()
      clearIdle()
      active?.fail('closed', 'The tool server is closing.', true)
      current = undefined
      for (const proc of processes) {
        kill(proc)
      }
      await Promise.all([...processes].map((proc) => proc.exited))
    })()
    return closing
  }

  return { checkCode, checkHelper, resolvePackage, close }
}
