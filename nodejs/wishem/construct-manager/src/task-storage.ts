import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Hub } from '@thrashplay/wishem-hub'
import { TASKS_ID, TASKS_RESTORE, TASK_STORAGE_ID, type TaskMade, type TasksPart } from '@thrashplay/wishem-update'

const READER_ID = 'task-storage-reader'
const FOLDER = '.wishem'
const FILE = 'tasks.json'
const MAX_BYTES = 4 * 1024 * 1024

export interface TaskStorageOptions {
  /**
   * The model folder of the workbench.
   */
  folder: string
  /**
   * Gets each line. Default: `console.log`.
   */
  onLine?: (line: string) => void
  /**
   * For tests: called after each write with its text. The next write waits for the result.
   */
  onWrite?: (text: string) => void | Promise<void>
}

export interface TaskStorage {
  /**
   * Stops the writes of later changes, and resolves after the write in flight and the one write that waits.
   */
  close(): Promise<void>
}

type Facts = Record<string, TaskMade>

const textOf = (facts: Facts): string => `${JSON.stringify({ version: 1, facts })}\n`

const EMPTY = textOf({})

/**
 * The facts of the part `tasks`, in the order of the component IDs.
 */
const factsOfPart = (part: TasksPart): Facts =>
  Object.fromEntries(
    Object.keys(part)
      .sort()
      .flatMap((id) => {
        const { made } = part[id]
        return made === null ? [] : [[id, { fields: made.fields, hash: made.hash }]]
      }),
  )

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isMade = (value: unknown): value is TaskMade =>
  isRecord(value) &&
  Array.isArray(value.fields) &&
  value.fields.every((field) => typeof field === 'string') &&
  typeof value.hash === 'string'

/**
 * The facts of the text of the file, or `undefined` for a text that is not valid.
 */
const parse = (text: string): Facts | undefined => {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return undefined
  }
  if (!isRecord(data) || data.version !== 1 || !isRecord(data.facts)) {
    return undefined
  }
  const entries = Object.entries(data.facts)
  return entries.every((entry): entry is [string, TaskMade] => isMade(entry[1])) ?
      Object.fromEntries(entries.map(([id, { fields, hash }]) => [id, { fields, hash }]))
    : undefined
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * The text and the facts of the file, `'none'` for no file, `'invalid'`, or the message of a read that failed. A file
 * above the limit is not read.
 */
const readFacts = async (
  file: string,
): Promise<{ text: string; facts: Facts } | { unreadable: string } | 'none' | 'invalid'> => {
  try {
    if ((await stat(file)).size > MAX_BYTES) {
      return 'invalid'
    }
    const text = await readFile(file, 'utf8')
    const facts = parse(text)
    return facts === undefined ? 'invalid' : { text, facts }
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'none' : { unreadable: messageOf(error) }
  }
}

/**
 * Keeps the facts of the task results in `.wishem/tasks.json` of the model folder. Sends `tasks/restore` with the facts
 * of the file, and resolves after the hub applies it. After each applied input, writes the file when the facts changed.
 * When the read of an existing file fails, sends no input and writes no file.
 *
 * Attaches the input subsystem `task-storage`, which stays attached until the hub stops, and the output subsystem
 * `task-storage-reader`.
 *
 * ```ts
 * const storage = await attachTaskStorage(hub, { folder: 'workbench/model' })
 * // ...
 * await storage.close()
 * ```
 */
export const attachTaskStorage = async (
  hub: Pick<Hub, 'attach'>,
  options: TaskStorageOptions,
): Promise<TaskStorage> => {
  const file = path.join(options.folder, FOLDER, FILE)
  const print = (text: string): void => {
    const line = `wishem: ${text}`
    if (options.onLine === undefined) {
      console.log(line)
    } else {
      options.onLine(line)
    }
  }
  const input = hub.attach({ id: TASK_STORAGE_ID, kind: 'input' })
  const reader = hub.attach({ id: READER_ID, kind: 'output' })
  const read = await readFacts(file)
  if (typeof read === 'object' && 'unreadable' in read) {
    print(`${FOLDER}/${FILE} cannot be read, so it is not kept: ${read.unreadable}`)
    return {
      close: () => {
        reader.close()
        return Promise.resolve()
      },
    }
  }
  if (read === 'invalid') {
    print(`${FOLDER}/${FILE} is not valid, so it is ignored`)
  }

  /**
   * The text that the file holds, as far as the storage knows.
   */
  let kept = typeof read === 'string' ? EMPTY : read.text
  /**
   * The facts of the last applied input.
   */
  let seen = typeof read === 'string' ? EMPTY : undefined
  let waiting: string | undefined
  let writing: Promise<void> | undefined

  const write = async (text: string): Promise<void> => {
    try {
      await mkdir(path.dirname(file), { recursive: true })
      // The removal and the flag `wx` keep the write from following a link.
      await rm(`${file}.tmp`, { force: true })
      await writeFile(`${file}.tmp`, text, { flag: 'wx' })
      await rename(`${file}.tmp`, file)
      kept = text
      await options.onWrite?.(text)
    } catch (error) {
      print(`${FOLDER}/${FILE} cannot be written: ${messageOf(error)}`)
    }
  }

  const writeWaiting = async (): Promise<void> => {
    // The reset of `writing` below must run after its assignment.
    await Promise.resolve()
    while (waiting !== undefined) {
      const text = waiting
      waiting = undefined
      if (text !== kept) {
        await write(text)
      }
    }
    writing = undefined
  }

  const unsubscribe = reader.subscribe((event) => {
    if (event.type !== 'applied') {
      return
    }
    const part = (reader.read()[TASKS_ID] ?? {}) as TasksPart
    const text = textOf(factsOfPart(part))
    if (text === seen) {
      return
    }
    seen = text
    waiting = text
    writing ??= writeWaiting()
  })

  if (typeof read !== 'string') {
    const result = await input.submit({ type: TASKS_RESTORE, payload: { facts: read.facts } })
    if (!result.ok) {
      const problems = result.problems.map((problem) => problem.message).join(' ')
      print(`the restore of ${FOLDER}/${FILE} is refused: ${problems === '' ? result.reason : problems}`)
    }
  }

  return {
    close: async () => {
      unsubscribe()
      reader.close()
      await writing
    },
  }
}
