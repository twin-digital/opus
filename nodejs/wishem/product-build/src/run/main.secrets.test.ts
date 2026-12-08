// @vitest-environment node
/**
 * Real `run.mjs` of builds with a secret. Each `it` makes its own build and starts it.
 * Limits: build 30 s (expected 8 s), start 15 s (expected 3 s), each task wait 10 s (expected 2 s), stop of each run.mjs
 * 20 s (expected 3 s). The largest sum of an `it` is 95 s. The test timeout is 130 s.
 */
import { once } from 'node:events'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative } from 'node:path'
import { within } from '@thrashplay/wishem-construct-manager/task-process-support'
import type { RecordedInput } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import type { RunBuild } from './run-build.js'
import { cleanupRuns, connectWithInput, groupAlive, linkOf, runProduct, testNodes } from './run-process.js'
import type { RunningProduct } from './run-process.js'
import { makeTaskBuild, TASK_COMPONENT, TASK_NOTE } from './task-build.js'
import type { TaskBuildOptions } from './task-build.js'

const BUILD_MS = 30_000
const START_MS = 15_000
const TASK_MS = 10_000
const STOP_MS = 20_000
const TEST_MS = 130_000
const KEY = 'fake-key-5f2c'
// The value of 'fake-image' at the start of `run.mjs`, before a change of the store.
const EARLY = 'fake-key-7a91'
// The value of a name that no script declares.
const OTHER = 'fake-key-9b03'

const builds: Promise<RunBuild>[] = []
const folders: string[] = []
const started: RunningProduct[] = []

const stop = (product: RunningProduct): Promise<number | null> => {
  product.signalGroup('SIGINT')
  return within(product.exit, STOP_MS)
}

afterEach(async () => {
  const products = started.splice(0)
  try {
    await Promise.all(products.filter(groupAlive).map(stop))
  } finally {
    await cleanupRuns()
    for (const build of builds.splice(0)) {
      await build.then(
        (made) => made.dispose(),
        () => undefined,
      )
    }
    await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
  }
  expect(products.filter(groupAlive)).toEqual([])
}, TEST_MS)

const makeBuild = (options: TaskBuildOptions): Promise<RunBuild> => {
  const build = makeTaskBuild(options)
  builds.push(build)
  return within(build, BUILD_MS)
}

const writeStore = (file: string, secrets: Record<string, string>): Promise<void> =>
  writeFile(file, JSON.stringify({ version: 1, secrets }))

const makeStore = async (secrets: Record<string, string>): Promise<string> => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-run-secrets-'))
  folders.push(folder)
  const file = join(folder, 'secrets.json')
  await writeStore(file, secrets)
  return file
}

/**
 * Resolves at the first output of `run.mjs` that passes `check`.
 */
const printed = async (product: RunningProduct, check: (output: string) => boolean, ms: number): Promise<void> => {
  const streams = [product.child.stdout, product.child.stderr]
  let listener = (): void => undefined
  const found = new Promise<void>((resolve) => {
    listener = () => {
      if (check(product.output())) {
        resolve()
      }
    }
    for (const stream of streams) {
      stream?.on('data', listener)
    }
    listener()
  })
  try {
    await within(found, ms)
  } catch {
    throw new Error(`no matching output in ${String(ms)} ms:\n${product.output()}`)
  } finally {
    for (const stream of streams) {
      stream?.off('data', listener)
    }
  }
}

const open = async (node: string, build: RunBuild, secretsFile: string) => {
  const product = runProduct(build.folder, ['--port', '0'], {
    node,
    env: { WISHEM_SECRETS_FILE: secretsFile },
    exitMs: TEST_MS,
  })
  started.push(product)
  const connect = async () => {
    await Promise.race([
      printed(product, (output) => linkOf(output) !== undefined, START_MS),
      once(product.child, 'close').then(() => {
        throw new Error(`run.mjs ended:\n${product.output()}`)
      }),
    ])
    return connectWithInput(linkOf(product.output()) ?? '')
  }
  const link = await within(connect(), START_MS)
  const applied: RecordedInput[] = []
  let onResult: (input: RecordedInput) => void = () => undefined
  link.ports.viewer.subscribe((event) => {
    if (event.type !== 'applied') {
      return
    }
    applied.push(event.input)
    if (event.input.type === 'tasks/result') {
      onResult(event.input)
    }
  })
  /**
   * Sends the event and gives the payload of its `tasks/result`. One limit covers the result and the line of a failure.
   */
  const run = (name: string): Promise<unknown> => {
    const result = new Promise<RecordedInput>((resolve) => {
      onResult = resolve
    })
    const send = async () => {
      const input = { type: 'update/send', payload: { component: TASK_COMPONENT, name } }
      expect(await link.ports.input.submit(input)).toMatchObject({ ok: true })
      const payload = (await result).payload as object
      if ('error' in payload) {
        const line = new RegExp(`wishem: the task ${name} of ${TASK_COMPONENT} failed: .*\n`)
        await printed(product, (output) => line.test(output), TASK_MS)
      }
      return payload
    }
    return within(send(), TASK_MS)
  }
  const note = (): unknown => {
    const store = link.ports.viewer.read().store as {
      entities: { components: { fields: Record<string, unknown> }[] }[]
    }
    return store.entities[0]?.components[0]?.fields[TASK_NOTE]
  }
  return { product, link, applied, run, note }
}

const failedLine = (name: string, text: string): string =>
  `wishem: the task ${name} of ${TASK_COMPONENT} failed: ${text}\n`

/**
 * The relative paths of the files of the folder that hold `text`.
 */
const filesWith = async (folder: string, text: string): Promise<string[]> => {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true })
  const found: string[] = []
  for (const entry of entries.filter((item) => item.isFile())) {
    const file = join(entry.parentPath, entry.name)
    if ((await readFile(file)).includes(text)) {
      found.push(relative(folder, file))
    }
  }
  return found
}

it('runs each test file with its own store file under the temporary folder', () => {
  const file = process.env.WISHEM_SECRETS_FILE ?? ''

  expect(isAbsolute(file)).toBe(true)
  expect(relative(tmpdir(), file)).toMatch(/^wishem-test-secrets-[^/\\]+[/\\]secrets\.json$/)
})

describe('run.mjs of a build with a secret', () => {
  it.each(testNodes())(
    'gives a task only the declared value of the store of the user, and refuses a leak, with %s',
    async (node) => {
      const build = await makeBuild({ fixture: 'task-secrets' })
      const store = await makeStore({ 'fake-image': EARLY, other: OTHER })
      const { product, link, applied, run, note } = await open(node, build, store)
      // A change after the start: the first task must get the new value.
      await writeStore(store, { 'fake-image': KEY, other: OTHER })

      expect(await run('shout')).not.toHaveProperty('error')
      expect(note()).toBe(KEY.toUpperCase())

      const refusal = 'The task result holds the value of the secret "fake-image". The result is refused.'
      expect(await run('leak')).toMatchObject({ error: refusal })
      expect(product.output()).toContain(failedLine('leak', refusal))
      expect(note()).toBe(KEY.toUpperCase())

      // A change after a task: the next task must get the new value.
      await writeStore(store, { 'fake-image': OTHER, other: OTHER })
      expect(await run('shout')).not.toHaveProperty('error')
      expect(note()).toBe(OTHER.toUpperCase())

      const seen = JSON.stringify([applied, link.ports.viewer.read()])
      expect(await stop(product)).toBe(0)
      for (const value of [KEY, EARLY, OTHER]) {
        expect(seen.includes(value)).toBe(false)
        expect(product.output().includes(value)).toBe(false)
        expect(await filesWith(build.folder, value)).toEqual([])
      }
    },
    TEST_MS,
  )

  it.each(testNodes())(
    'fails a task when the store of the user does not hold its secret, with %s',
    async (node) => {
      const build = await makeBuild({ fixture: 'task-secrets' })
      const { product, run, note } = await open(node, build, await makeStore({}))

      const missing = 'The secret "fake-image" is not in the secret store.'
      expect(await run('shout')).toMatchObject({ error: missing })
      expect(product.output()).toContain(failedLine('shout', missing))
      expect(note()).toBe('none')
      expect(await stop(product)).toBe(0)
    },
    TEST_MS,
  )

  it.each(testNodes())(
    'starts with a relative WISHEM_SECRETS_FILE, and fails the task with the text, with %s',
    async (node) => {
      const build = await makeBuild({ fixture: 'task-secrets' })
      const store = await makeStore({ 'fake-image': KEY, other: OTHER })
      // The path leads from the build folder to a correct store, so only the rule of an absolute path fails the task.
      const { product, run, note } = await open(node, build, relative(build.folder, store))
      expect(product.output()).not.toContain('WISHEM_SECRETS_FILE')

      const text = 'WISHEM_SECRETS_FILE must be an absolute path.'
      expect(await run('shout')).toMatchObject({ error: text })
      expect(product.output()).toContain(failedLine('shout', text))
      expect(note()).toBe('none')
      expect(await stop(product)).toBe(0)
      expect(product.output().includes(KEY)).toBe(false)
    },
    TEST_MS,
  )
})

describe('run.mjs of a build with no secret', () => {
  it.each(testNodes())(
    'runs a task with a relative WISHEM_SECRETS_FILE, and prints no line of the store, with %s',
    async (node) => {
      const build = await makeBuild({ asset: false })
      const { product, run } = await open(node, build, 'secrets.json')

      expect(await run('put')).not.toHaveProperty('error')
      expect(await stop(product)).toBe(0)
      expect(product.output()).not.toMatch(/secret|WISHEM_SECRETS_FILE/i)
    },
    TEST_MS,
  )
})
