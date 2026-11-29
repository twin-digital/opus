import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { watchScripts, type ScriptsWatch } from './watch.js'

const WAIT_MS = 5000

/** A queue whose `next` resolves with the next pushed value, in order. */
const createQueue = <T>() => {
  const values: T[] = []
  const waiters: ((value: T) => void)[] = []
  return {
    push: (value: T): void => {
      const waiter = waiters.shift()
      if (waiter) {
        waiter(value)
      } else {
        values.push(value)
      }
    },
    next: (what: string): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        if (values.length > 0) {
          resolve(values.shift() as T)
          return
        }
        const timer = setTimeout(() => {
          reject(new Error(`no ${what} in ${String(WAIT_MS)} ms`))
        }, WAIT_MS)
        waiters.push((value) => {
          clearTimeout(timer)
          resolve(value)
        })
      }),
  }
}

describe('watchScripts', () => {
  let root: string
  let folder: string
  let watch: ScriptsWatch | undefined
  let changes: ReturnType<typeof createQueue<readonly string[]>>
  let errors: ReturnType<typeof createQueue<unknown>>
  let counter: number

  // One step: a temporary file outside the folder, then a rename into it.
  const write = async (name: string): Promise<void> => {
    counter += 1
    const temp = join(root, `tmp-${String(counter)}`)
    await writeFile(temp, 'x')
    await rename(temp, join(folder, name))
  }

  const start = (quietMs = 50): void => {
    watch = watchScripts(folder, {
      quietMs,
      onChange: (files) => {
        changes.push(files)
      },
      onError: (error) => {
        errors.push(error)
      },
    })
  }

  const change = (): Promise<readonly string[]> => changes.next('onChange')

  beforeEach(async () => {
    counter = 0
    changes = createQueue()
    errors = createQueue()
    root = await mkdtemp(join(tmpdir(), 'wishem-watch-'))
    folder = join(root, 'scripts')
    await mkdir(folder)
  })

  afterEach(async () => {
    watch?.close()
    watch = undefined
    await rm(root, { recursive: true, force: true })
  })

  it('reports a changed code file', async () => {
    start()
    await write('Count.ts')
    expect(await change()).toEqual(['Count.ts'])
  })

  it('reports a changed sidecar', async () => {
    start()
    await write('Count.script.json')
    expect(await change()).toEqual(['Count.script.json'])
  })

  it('reports an added and a removed script', { timeout: 15_000 }, async () => {
    start()
    await write('Count.ts')
    await write('Count.script.json')
    expect([...(await change())].sort()).toEqual(['Count.script.json', 'Count.ts'])

    await rm(join(folder, 'Count.ts'))
    await rm(join(folder, 'Count.script.json'))
    expect([...(await change())].sort()).toEqual(['Count.script.json', 'Count.ts'])
  })

  it('reports a changed helper file', async () => {
    start()
    await write('colors.ts')
    expect(await change()).toEqual(['colors.ts'])
  })

  it('reports one change for a burst of writes', { timeout: 15_000 }, async () => {
    start(200)
    await writeFile(join(folder, 'Count.ts'), '1')
    await writeFile(join(folder, 'Count.ts'), '2')
    await writeFile(join(folder, 'Count.ts'), '3')
    expect(await change()).toEqual(['Count.ts'])

    await write('Sentinel.ts')
    expect(await change()).toEqual(['Sentinel.ts'])
  })

  it('ignores a generated file and a test file', async () => {
    start()
    await write('Count.script.gen.ts')
    await write('Count.test.ts')
    await write('Count.ts')
    expect(await change()).toEqual(['Count.ts'])
  })

  it('reports an error that names the folder when the folder is removed', { timeout: 15_000 }, async () => {
    start()
    await rm(folder, { recursive: true })
    const error = await errors.next('onError')
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toContain(folder)
  })
})
