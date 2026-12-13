// The waits: none. Each test holds the work at promises of the test, and ends in less than 50 ms.
import { describe, expect, it } from 'vitest'
import { createImportQueue, type ImportQueueOptions, type ImportState } from './import-queue.js'

type UploadResult = Awaited<ReturnType<ImportQueueOptions['upload']>>
type AddResult = Awaited<ReturnType<ImportQueueOptions['addAsset']>>

const png = (name: string) => new File([new Uint8Array([1])], name, { type: 'image/png' })
const HASH = (n: number) => `sha256-${String(n).repeat(64)}`

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}
const deferred = <T>(): Deferred<T> => {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((a, b) => {
    resolve = a
    reject = b
  })
  return { promise, resolve, reject }
}
const tick = () => new Promise<void>((resolve) => setImmediate(resolve))

/**
 * A queue whose uploads and `add-asset` calls the test holds and settles.
 */
const setup = (
  precheck: () => string | undefined = () => undefined,
  classify: ImportQueueOptions['classify'] = () => Promise.resolve({ ok: true, mediaType: 'image/png' }),
) => {
  const states: ImportState[] = []
  const uploads: { name: string; mediaType: string; signal: AbortSignal; held: Deferred<UploadResult> }[] = []
  const adds: { hash: string; mediaType: string; held: Deferred<AddResult> }[] = []
  const queue = createImportQueue({
    precheck,
    classify,
    upload: (file, mediaType, signal) => {
      const held = deferred<UploadResult>()
      uploads.push({ name: file.name, mediaType, signal, held })
      return held.promise
    },
    addAsset: (hash, mediaType) => {
      const held = deferred<AddResult>()
      adds.push({ hash, mediaType, held })
      return held.promise
    },
    onState: (state) => states.push(state),
  })
  const last = () => states[states.length - 1]
  const names = () => last().results.map((r) => `${r.name}:${r.state}`)
  /**
   * Finishes the upload and the `add-asset` of the file that runs.
   */
  const finish = async (n: number, add: AddResult = { ok: true }) => {
    await tick()
    const upload = uploads[n]
    upload.held.resolve({ ok: true, hash: HASH(n) })
    await tick()
    adds[adds.length - 1]?.held.resolve(add)
    await tick()
  }
  return { queue, states, uploads, adds, last, names, finish }
}

describe('createImportQueue', () => {
  it('runs one file at a time, in order', async () => {
    const t = setup()
    t.queue.add([png('a.png'), png('b.png')])
    await tick()
    expect(t.uploads.map((u) => u.name)).toEqual(['a.png'])
    expect(t.names()).toEqual(['a.png:importing', 'b.png:waiting'])
    await t.finish(0)
    expect(t.names()).toEqual(['a.png:imported', 'b.png:importing'])
    expect(t.uploads.map((u) => u.name)).toEqual(['a.png', 'b.png'])
    expect(t.adds.map((a) => a.hash)).toEqual([HASH(0)])
    await t.finish(1)
    expect(t.names()).toEqual(['a.png:imported', 'b.png:imported'])
    expect(t.last().running).toBe(false)
  })

  it('imports 20 files, and counts the 21st with no read of the file', () => {
    const t = setup()
    const files = Array.from({ length: 20 }, (_v, i) => png(`${String(i)}.png`))
    const unread = new Proxy(png('21.png'), {
      get: () => {
        throw new Error('The queue read the 21st file.')
      },
    })
    t.queue.add([...files, unread])
    expect(t.last().results).toHaveLength(20)
    expect(t.last().skipped).toBe(1)
  })

  it('adds the skipped files of two overflows in one import', () => {
    const t = setup()
    t.queue.add(Array.from({ length: 21 }, (_v, i) => png(`${String(i)}.png`)))
    t.queue.add([png('x.png'), png('y.png')])
    expect(t.last().results).toHaveLength(20)
    expect(t.last().skipped).toBe(3)
  })

  it('adds files while a run goes: they wait and count in the 20', async () => {
    const t = setup()
    t.queue.add([png('a.png')])
    t.queue.add([png('b.png')])
    await tick()
    expect(t.names()).toEqual(['a.png:importing', 'b.png:waiting'])
    t.queue.add(Array.from({ length: 19 }, (_v, i) => png(`${String(i)}.png`)))
    expect(t.last().results).toHaveLength(20)
    expect(t.last().skipped).toBe(1)
    await t.finish(0)
    expect(t.names()[1]).toBe('b.png:importing')
  })

  it('goes on with a correct file after a failed file', async () => {
    const t = setup()
    t.queue.add([png('a.png'), png('b.png')])
    await tick()
    t.uploads[0]?.held.resolve({ ok: false, text: 'The file name cannot be used.' })
    await tick()
    expect(t.names()).toEqual(['a.png:failed', 'b.png:importing'])
    expect(t.last().results[0]?.text).toBe('The file name cannot be used.')
    await t.finish(1)
    expect(t.names()).toEqual(['a.png:failed', 'b.png:imported'])
  })

  it('fails a file that classify refuses, with no upload', async () => {
    const t = setup(
      () => undefined,
      (file) =>
        Promise.resolve(
          file.name === 'notes.txt' ?
            { ok: false, text: 'The product imports only image/png files.' }
          : { ok: true, mediaType: 'image/png' },
        ),
    )
    t.queue.add([new File(['x'], 'notes.txt', { type: 'text/plain' }), png('a.png')])
    await tick()
    expect(t.last().results[0]).toMatchObject({ state: 'failed', text: 'The product imports only image/png files.' })
    expect(t.uploads.map((u) => u.name)).toEqual(['a.png'])
    await t.finish(0)
    expect(t.names()).toEqual(['notes.txt:failed', 'a.png:imported'])
  })

  it('fails each file with the text of the precheck, with no upload', async () => {
    const t = setup(() => 'The workbench does not run. Start it, and try again.')
    t.queue.add([png('a.png'), png('b.png')])
    await tick()
    expect(t.uploads).toHaveLength(0)
    expect(t.last().results.map((r) => r.text)).toEqual([
      'The workbench does not run. Start it, and try again.',
      'The workbench does not run. Start it, and try again.',
    ])
    expect(t.last().running).toBe(false)
  })

  it('calls classify after precheck, and passes the media type to upload and addAsset', async () => {
    const order: string[] = []
    const t = setup(
      () => {
        order.push('precheck')
        return undefined
      },
      () => {
        order.push('classify')
        return Promise.resolve({ ok: true, mediaType: 'image/webp' })
      },
    )
    t.queue.add([png('a.png')])
    await t.finish(0)
    expect(order).toEqual(['precheck', 'classify'])
    expect(t.uploads[0]?.mediaType).toBe('image/webp')
    expect(t.adds[0]?.mediaType).toBe('image/webp')
  })

  it('does not call classify for a file that precheck or fileProblem refuses', async () => {
    let calls = 0
    const classify: ImportQueueOptions['classify'] = () => {
      calls++
      return Promise.resolve({ ok: true, mediaType: 'image/png' })
    }
    const refused = setup(() => 'No.', classify)
    refused.queue.add([png('a.png')])
    await tick()
    const empty = setup(() => undefined, classify)
    empty.queue.add([new File([], 'e.png')])
    await tick()
    expect(calls).toBe(0)
    expect(empty.last().results[0]?.text).toBe('The file is empty.')
  })

  it('gives the general text when classify rejects, and runs the next file', async () => {
    let n = 0
    const t = setup(
      () => undefined,
      () => (n++ === 0 ? Promise.reject(new Error('boom')) : Promise.resolve({ ok: true, mediaType: 'image/png' })),
    )
    t.queue.add([png('a.png'), png('b.png')])
    await tick()
    expect(t.names()).toEqual(['a.png:failed', 'b.png:importing'])
    expect(t.last().results[0]?.text).toBe('The workbench did not import the file.')
  })

  it('reads the precheck at the time of each file', async () => {
    const given: { text?: string } = {}
    const t = setup(() => given.text)
    t.queue.add([png('a.png'), png('b.png')])
    given.text =
      'The product has no component type for PNG images. Make the wish "Add an image type for PNG files", and then import the file again.'
    await t.finish(0)
    expect(t.names()).toEqual(['a.png:imported', 'b.png:failed'])
  })

  it('gives the general text when upload throws, and runs the next file', async () => {
    const states: ImportState[] = []
    const queue = createImportQueue({
      precheck: () => undefined,
      classify: () => Promise.resolve({ ok: true, mediaType: 'image/png' }),
      upload: (file) => {
        if (file.name === 'a.png') {
          throw new Error('boom')
        }
        return Promise.resolve({ ok: true, hash: HASH(1) })
      },
      addAsset: () => Promise.resolve({ ok: true }),
      onState: (state) => states.push(state),
    })
    queue.add([png('a.png'), png('b.png')])
    await tick()
    const last = states[states.length - 1]
    expect(last.results.map((r) => [r.state, r.text])).toEqual([
      ['failed', 'The workbench did not import the file.'],
      ['imported', undefined],
    ])
  })

  it('gives the general text when addAsset rejects, and runs the next file', async () => {
    const t = setup()
    t.queue.add([png('a.png'), png('b.png')])
    await tick()
    t.uploads[0]?.held.resolve({ ok: true, hash: HASH(0) })
    await tick()
    t.adds[0]?.held.reject(new Error('boom'))
    await tick()
    expect(t.names()).toEqual(['a.png:failed', 'b.png:importing'])
    expect(t.last().results[0]?.text).toBe('The workbench did not import the file.')
  })

  it('gives the text of a refused addAsset', async () => {
    const t = setup()
    t.queue.add([png('a.png')])
    await t.finish(0, { ok: false, text: 'The asset is not added. A problem.' })
    expect(t.last().results[0]).toMatchObject({ state: 'failed', text: 'The asset is not added. A problem.' })
  })

  it('clears the results of the last import when a new import starts', async () => {
    const t = setup()
    t.queue.add([png('a.png')])
    await t.finish(0)
    t.queue.add([png('b.png')])
    expect(t.names()).toEqual(['b.png:importing'])
    expect(t.last().skipped).toBe(0)
  })

  it('keeps the results when files are added during a run', async () => {
    const t = setup()
    t.queue.add([png('a.png'), png('b.png')])
    await t.finish(0)
    t.queue.add([png('c.png')])
    expect(t.names()).toEqual(['a.png:imported', 'b.png:importing', 'c.png:waiting'])
  })

  it('clear removes the finished results and keeps the files that wait or run', async () => {
    const t = setup()
    t.queue.add([png('a.png'), png('b.png'), png('c.png')])
    await t.finish(0)
    t.queue.clear()
    expect(t.names()).toEqual(['b.png:importing', 'c.png:waiting'])
    await t.finish(1)
    await t.finish(2)
    t.queue.clear()
    expect(t.last().results).toEqual([])
  })

  it('close aborts the upload, drops the waiting files, and sets no state', async () => {
    const t = setup()
    t.queue.add([png('a.png'), png('b.png')])
    await tick()
    const count = t.states.length
    t.queue.close()
    expect(t.uploads[0]?.signal.aborted).toBe(true)
    t.uploads[0]?.held.resolve({ ok: true, hash: HASH(0) })
    await tick()
    t.queue.add([png('c.png')])
    t.queue.clear()
    expect(t.uploads).toHaveLength(1)
    expect(t.adds).toHaveLength(0)
    expect(t.states).toHaveLength(count)
  })
})
