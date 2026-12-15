import { link, lstat, mkdir, mkdtemp, readFile, rm, rmdir, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, InputRefusedError, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import {
  createScriptLibrary,
  createTasks,
  createUpdate,
  propsHash,
  TASKS_ID,
  TASKS_RESTORE,
  TASKS_RESULT,
  TASK_STORAGE_ID,
  UPDATE_SEND,
  UPDATE_START,
  type TasksPart,
} from '@thrashplay/wishem-update'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachTaskStorage, type TaskStorage } from './task-storage.js'

vi.mock('node:fs/promises', async (importActual) => {
  const actual = await importActual<typeof import('node:fs/promises')>()
  return { ...actual, readFile: vi.fn(actual.readFile), stat: vi.fn(actual.stat) }
})

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const TYPE = 'ct_11111111-1111-4111-8111-111111111111'
const PROMPT = 'fld_22222222-2222-4222-8222-222222222222'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C2 = 'c_22222222-2222-4222-8222-222222222222'

const INVALID = 'wishem: .wishem/tasks.json is not valid, so it is ignored'
const CANNOT_READ = 'wishem: .wishem/tasks.json cannot be read, so it is not kept: '
const CANNOT_WRITE = /^wishem: \.wishem\/tasks\.json cannot be written: .*EISDIR/
// The longest test has 5 waits: the sum is 25 s, and the timeout is 30 s.
const WAIT_MS = 5000

const model: Model = {
  assets: [],
  definitions: [{ id: TYPE, label: 'Generator', fields: [{ id: PROMPT, label: 'prompt', type: 'string' }] }],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [
        { id: C1, type: TYPE, enabled: true, fields: { [PROMPT]: 'a red ring' } },
        { id: C2, type: TYPE, enabled: true, fields: { [PROMPT]: 'a tin ring' } },
      ],
    },
  ],
}

const madeOf = (prompt: string) => ({ fields: [PROMPT], hash: propsHash([PROMPT], [prompt]) })
const textOf = (facts: Record<string, unknown>) => `${JSON.stringify({ version: 1, facts })}\n`

const openHub = () => {
  const scripts: LoadedScript[] = [
    {
      name: 'Generator',
      code: '',
      componentType: TYPE,
      props: { prompt: PROMPT },
      handlers: { generate: asTask(() => Promise.resolve(undefined)) },
    },
  ]
  const [update, wrapped] = createUpdate({
    store: createStore({ model }),
    library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
  })
  const subsystems: ModelSubsystem[] = [update, wrapped, createTasks({ inputs: update.inputs })]
  const hub = createHub({ subsystems, checkpointInterval: 1000 })
  const input = hub.attach({ id: 'input', kind: 'input' })
  return { hub, input }
}

const within = <T>(promise: Promise<T>, what: string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, WAIT_MS)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/**
 * A list that a test can wait for.
 */
const collector = () => {
  const items: string[] = []
  const waiting: (() => void)[] = []
  return {
    items,
    add: (item: string) => {
      items.push(item)
      waiting.splice(0).forEach((notify) => {
        notify()
      })
    },
    count: (count: number) =>
      within(
        new Promise<void>((resolve) => {
          const check = () => {
            if (items.length >= count) {
              resolve()
            } else {
              waiting.push(check)
            }
          }
          check()
        }),
        `${String(count)} items`,
      ),
  }
}

describe('attachTaskStorage', { timeout: 30_000 }, () => {
  let folder = ''
  let file = ''
  let temporary = ''
  let storage: TaskStorage | undefined
  let lines = collector()
  let writes = collector()
  let release: () => void = () => undefined
  let held: Promise<void> | undefined

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'task-storage-'))
    file = join(folder, '.wishem', 'tasks.json')
    temporary = join(folder, '.wishem', 'tasks.json.tmp')
    lines = collector()
    writes = collector()
    release = () => undefined
    held = undefined
  })

  afterEach(async () => {
    release()
    try {
      await within(storage?.close() ?? Promise.resolve(), 'the close of the storage')
    } finally {
      storage = undefined
      await rm(folder, { recursive: true, force: true })
    }
  })

  /**
   * Makes each later `onWrite` wait until `release()`.
   */
  const hold = () => {
    held = new Promise<void>((resolve) => {
      release = resolve
    })
  }

  const attach = async (hub: ReturnType<typeof openHub>['hub']) => {
    storage = await within(
      attachTaskStorage(hub, {
        folder,
        onLine: lines.add,
        onWrite: (text) => {
          writes.add(text)
          return held
        },
      }),
      'the attach of the storage',
    )
    return storage
  }

  const start = async () => {
    const { hub, input } = openHub()
    hub.start()
    const attached = await attach(hub)
    const tasks = () => hub.read()[TASKS_ID] as TasksPart
    const send = async (component = C1) => {
      const sent = await input.submit({ type: UPDATE_SEND, payload: { component, name: 'generate' } })
      return sent.ok ? sent.seq : -1
    }
    const result = (seq: number, payload: Record<string, unknown> = {}, component = C1) =>
      input.submit({ type: TASKS_RESULT, payload: { component, seq, ...payload } })
    const run = async (component = C1) => result(await send(component), {}, component)
    const prompt = (value: string, component = C1) =>
      input.submit(storeInputs().setField({ component, field: PROMPT, value }))
    await input.submit({ type: UPDATE_START })
    return { hub, input, tasks, send, result, run, prompt, storage: attached }
  }

  const put = async (text: string) => {
    await mkdir(join(folder, '.wishem'), { recursive: true })
    await writeFile(file, text)
  }

  const exists = (path: string) =>
    stat(path).then(
      () => true,
      () => false,
    )

  it('sends no input and prints no line when the file does not exist, and writes no file with no fact', async () => {
    const o = await start()
    await o.prompt('a blue ring')
    await o.storage.close()
    expect(o.hub.record().map((input) => input.type)).toEqual([UPDATE_START, 'store/set-field'])
    expect(lines.items).toEqual([])
    expect(writes.items).toEqual([])
    expect(await exists(file)).toBe(false)
  })

  it('sends tasks/restore from task-storage before the next input, and does not write the same text again', async () => {
    const text = textOf({ [C1]: madeOf('a red ring') })
    await put(text)
    const o = await start()
    expect(o.hub.record()[0]).toEqual({
      seq: 1,
      source: TASK_STORAGE_ID,
      type: TASKS_RESTORE,
      payload: { facts: { [C1]: madeOf('a red ring') } },
    })
    expect(o.tasks()[C1]).toMatchObject({ status: 'idle', made: madeOf('a red ring') })
    await o.storage.close()
    expect(writes.items).toEqual([])
    expect(lines.items).toEqual([])
  })

  it('writes the facts in the order of the component IDs', async () => {
    const o = await start()
    await o.run(C2)
    await writes.count(1)
    await o.run(C1)
    await writes.count(2)
    expect(await readFile(file, 'utf8')).toBe(textOf({ [C1]: madeOf('a red ring'), [C2]: madeOf('a tin ring') }))
  })

  it.each([
    ['one character', '{'],
    ['the version 2', JSON.stringify({ version: 2, facts: {} })],
    ['a fact with no hash', JSON.stringify({ version: 1, facts: { [C1]: { fields: [PROMPT] } } })],
    ['a field that is no string', JSON.stringify({ version: 1, facts: { [C1]: { fields: [1], hash: 'h' } } })],
    ['a list of facts', JSON.stringify({ version: 1, facts: [] })],
    ['a size above 4 MiB', textOf({ [C1]: madeOf('a red ring') }).padEnd(4_194_305, ' ')],
  ])('ignores a file with %s, and replaces it at the next change', async (_name, text) => {
    await put(text)
    const o = await start()
    expect(lines.items).toEqual([INVALID])
    expect(o.hub.record().map((input) => input.type)).toEqual([UPDATE_START])
    expect(await readFile(file, 'utf8')).toBe(text)
    await o.run()
    await writes.count(1)
    expect(writes.items).toEqual([textOf({ [C1]: madeOf('a red ring') })])
    expect(await readFile(file, 'utf8')).toBe(writes.items[0])
  })

  it('does not read a file above 4 MiB', async () => {
    await put(textOf({ [C1]: madeOf('a red ring') }).padEnd(4_194_305, ' '))
    vi.mocked(readFile).mockClear()
    await start()
    expect(vi.mocked(readFile).mock.calls).toEqual([])
  })

  it('reads a file of exactly 4 MiB', async () => {
    await put(textOf({ [C1]: madeOf('a red ring') }).padEnd(4_194_304, ' '))
    const o = await start()
    expect(lines.items).toEqual([])
    expect(o.hub.record()[0].type).toBe(TASKS_RESTORE)
  })

  /**
   * Starts, makes a successful result, and checks that the storage restored and wrote nothing.
   */
  const startUnreadable = async (message: string | RegExp) => {
    const o = await start()
    await o.run()
    await o.storage.close()
    expect(lines.items).toHaveLength(1)
    expect(lines.items[0].startsWith(CANNOT_READ)).toBe(true)
    expect(lines.items[0].slice(CANNOT_READ.length)).toMatch(message)
    expect(o.hub.record().map((input) => input.type)).not.toContain(TASKS_RESTORE)
    expect(o.tasks()[C1].made).toEqual(madeOf('a red ring'))
    expect(writes.items).toEqual([])
    expect(await exists(temporary)).toBe(false)
    expect(() => o.hub.attach({ id: TASK_STORAGE_ID, kind: 'input' })).toThrow(
      `The subsystem ID "${TASK_STORAGE_ID}" is in use.`,
    )
  }

  it('keeps a folder at the path of the file', async () => {
    await mkdir(file, { recursive: true })
    await startUnreadable(/EISDIR/)
    expect((await lstat(file)).isDirectory()).toBe(true)
  })

  it('keeps a link loop at the path of the file', async () => {
    await mkdir(join(folder, '.wishem'), { recursive: true })
    await symlink(file, file)
    await startUnreadable(/ELOOP/)
    expect((await lstat(file)).isSymbolicLink()).toBe(true)
  })

  it.each([
    ['stat', stat],
    ['readFile', readFile],
  ])('keeps a valid file when %s fails', async (_name, operation) => {
    const text = textOf({ [C2]: madeOf('a tin ring') })
    await put(text)
    vi.mocked(operation).mockRejectedValueOnce(Object.assign(new Error('EIO: i/o error'), { code: 'EIO' }))
    await startUnreadable('EIO: i/o error')
    expect(await readFile(file, 'utf8')).toBe(text)
  })

  it('prints one line with the problems of a refused restore', async () => {
    await put(textOf({ [C1]: madeOf('a red ring') }))
    const refusing: ModelSubsystem = {
      id: TASKS_ID,
      inputs: [TASKS_RESTORE],
      initial: {},
      apply: () => {
        throw new InputRefusedError([{ message: 'The first problem.' }, { message: 'The second problem.' }])
      },
    }
    const hub = createHub({ subsystems: [refusing] })
    hub.start()
    await attach(hub)
    expect(lines.items).toEqual([
      'wishem: the restore of .wishem/tasks.json is refused: The first problem. The second problem.',
    ])
  })

  it('prints one line with the reason of a refused restore with no problem', async () => {
    await put(textOf({ [C1]: madeOf('a red ring') }))
    const { hub } = openHub()
    await attach(hub)
    expect(lines.items).toEqual(['wishem: the restore of .wishem/tasks.json is refused: not-running'])
  })

  it('writes the facts of a successful result through tasks.json.tmp', async () => {
    const o = await start()
    await mkdir(join(folder, '.wishem'), { recursive: true })
    await writeFile(temporary, 'the rest of a write that stopped')
    await o.run()
    await writes.count(1)
    expect(await readFile(file, 'utf8')).toBe(textOf({ [C1]: madeOf('a red ring') }))
    expect(await exists(temporary)).toBe(false)
    // A rename gives a new file, so a second name of the old file keeps its text.
    const old = join(folder, 'old.json')
    await link(file, old)
    await o.prompt('a blue ring')
    await o.run()
    await writes.count(2)
    expect(await readFile(old, 'utf8')).toBe(textOf({ [C1]: madeOf('a red ring') }))
    expect(await readFile(file, 'utf8')).toBe(textOf({ [C1]: madeOf('a blue ring') }))
  })

  it('writes no file through a symbolic link at tasks.json.tmp', async () => {
    const outside = await mkdtemp(join(tmpdir(), 'task-storage-outside-'))
    try {
      const target = join(outside, 'target.txt')
      await writeFile(target, 'the content of the target')
      const o = await start()
      await mkdir(join(folder, '.wishem'), { recursive: true })
      await symlink(target, temporary)
      await o.run()
      await writes.count(1)
      expect(await readFile(target, 'utf8')).toBe('the content of the target')
      expect((await lstat(file)).isFile()).toBe(true)
      expect(await readFile(file, 'utf8')).toBe(writes.items[0])
    } finally {
      await rm(outside, { recursive: true, force: true })
    }
  })

  it('writes nothing for a failed run', async () => {
    const o = await start()
    await o.run()
    await writes.count(1)
    await o.prompt('a blue ring')
    await o.result(await o.send(), { error: 'The service answered 404.' })
    expect(o.tasks()[C1].status).toBe('failed')
    await o.storage.close()
    expect(writes.items).toHaveLength(1)
  })

  it('writes no fact after a rewind to between the mark and the result', async () => {
    const o = await start()
    const mark = await o.send()
    await o.result(mark)
    await writes.count(1)
    await o.input.submit(hubInputs.rewind(mark))
    await writes.count(2)
    expect(await readFile(file, 'utf8')).toBe(textOf({}))
  })

  it('writes no fact after a rewind to before the restore', async () => {
    await put(textOf({ [C1]: madeOf('a red ring') }))
    const o = await start()
    await o.input.submit(hubInputs.rewind(0))
    await writes.count(1)
    expect(await readFile(file, 'utf8')).toBe(textOf({}))
  })

  it('gives one more write with the newest facts for two changes during a write', async () => {
    const o = await start()
    hold()
    await o.run()
    await writes.count(1)
    await o.prompt('a blue ring')
    await o.run()
    await o.prompt('a green ring')
    await o.run()
    expect(writes.items).toHaveLength(1)
    release()
    await writes.count(2)
    await o.storage.close()
    expect(writes.items).toEqual([textOf({ [C1]: madeOf('a red ring') }), textOf({ [C1]: madeOf('a green ring') })])
    expect(await readFile(file, 'utf8')).toBe(writes.items[1])
  })

  it('resolves close() after the write in flight and the write that waits, and keeps the ID task-storage', async () => {
    const o = await start()
    hold()
    await o.run()
    await writes.count(1)
    await o.prompt('a blue ring')
    await o.run()
    let closed = false
    const closing = o.storage.close().then(() => {
      closed = true
    })
    await new Promise((resolve) => setImmediate(resolve))
    expect(closed).toBe(false)
    release()
    await within(closing, 'the close')
    expect(await readFile(file, 'utf8')).toBe(textOf({ [C1]: madeOf('a blue ring') }))
    expect(() => o.hub.attach({ id: TASK_STORAGE_ID, kind: 'input' })).toThrow(
      `The subsystem ID "${TASK_STORAGE_ID}" is in use.`,
    )
    await o.prompt('a green ring')
    await o.run()
    // A second close waits for each write that a kept listener starts.
    await within(o.storage.close(), 'the second close')
    expect(writes.items).toHaveLength(2)
  })

  it('does not write again for an input that changes no fact after a failed write', async () => {
    const o = await start()
    await mkdir(temporary, { recursive: true })
    await o.run()
    await lines.count(1)
    await o.prompt('a blue ring')
    await o.storage.close()
    expect(lines.items).toHaveLength(1)
  })

  it('prints the line of a failed write, keeps the part, and writes again at the next change', async () => {
    const o = await start()
    await mkdir(temporary, { recursive: true })
    await o.run()
    await lines.count(1)
    expect(lines.items[0]).toMatch(CANNOT_WRITE)
    expect(o.tasks()[C1].made).toEqual(madeOf('a red ring'))
    await o.prompt('a blue ring')
    await rmdir(temporary)
    await o.run()
    await writes.count(1)
    expect(await readFile(file, 'utf8')).toBe(textOf({ [C1]: madeOf('a blue ring') }))
    expect(lines.items).toHaveLength(1)
  })
})
