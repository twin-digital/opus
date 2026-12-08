import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { COLOR_FIELD, COLOR_TYPE } from '@thrashplay/wishem-sample-product'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { childProcessLauncher } from './node.js'
import type { ChildProcessLauncherOptions, LaunchedConstruct, ReadBytes } from './node.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
const ENTRY = { mediaType: 'image/png', size: 3 }
const BYTES1 = new Uint8Array([1, 2, 3])
const BYTES2 = new Uint8Array([4, 5, 6])
const WAIT_MS = 10000
const TEST_MS = 60000

const hashOf = (index: number) => `sha256-${index.toString(16).padStart(64, '0')}`

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Waits until the process is gone. The test gets no exit event of a process that is not its child, so the wait polls.
 * Rejects after `ms`.
 */
const untilGone = async (pid: number, ms = 4000): Promise<void> => {
  const end = Date.now() + ms
  while (alive(pid)) {
    if (Date.now() > end) {
      throw new Error(`The process ${String(pid)} was not gone in ${String(ms)} ms.`)
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 20))
  }
}

/**
 * Rejects when the promise does not settle in `WAIT_MS`.
 */
const within = <T>(promise: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`The wait did not end in ${WAIT_MS} ms.`))
    }, WAIT_MS)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

interface Held {
  hash: string
  resolve: (bytes: Uint8Array | undefined) => void
  reject: (error: Error) => void
}

/**
 * A `readBytes` that holds each read until the test settles it.
 */
const makeHold = () => {
  const reads: Held[] = []
  const waiting: { count: number; wake: () => void }[] = []
  const readBytes: ReadBytes = (hash) =>
    new Promise((resolve, reject) => {
      reads.push({ hash, resolve, reject })
      for (const entry of waiting.filter((item) => reads.length >= item.count)) {
        entry.wake()
      }
    })
  /**
   * Resolves when `readBytes` got `count` calls.
   */
  const calls = (count: number) =>
    reads.length >= count ?
      Promise.resolve()
    : within(new Promise<void>((resolve) => waiting.push({ count, wake: resolve })))
  return { reads, readBytes, calls }
}

describe('the bytes of a product construct process', () => {
  let folder = ''
  const pids: number[] = []
  const launched: LaunchedConstruct[] = []
  const lines: string[] = []
  const lineWaiters: { test: (line: string) => boolean; wake: () => void }[] = []
  const unhandled: unknown[] = []
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason)
  }

  beforeAll(() => {
    process.on('unhandledRejection', onUnhandled)
    return () => {
      process.off('unhandledRejection', onUnhandled)
    }
  })

  const onLine = (line: string) => {
    lines.push(line)
    for (const waiter of lineWaiters.filter((item) => item.test(line))) {
      waiter.wake()
    }
  }

  /**
   * Resolves when a line that `test` accepts exists.
   */
  const lineWhere = (test: (line: string) => boolean) =>
    lines.some(test) ?
      Promise.resolve()
    : within(new Promise<void>((resolve) => lineWaiters.push({ test, wake: resolve })))

  const answerLine = (request: number) => (line: string) =>
    line.startsWith(`ANSWER {"t":"bytes-answer","request":${request}`)

  /**
   * The product scripts folder with a script whose `start` sends each request of `sends` and writes a line for each answer.
   */
  const writeScripts = async (sends: object[]) => {
    folder = await mkdtemp(join(tmpdir(), 'wishem-bytes-'))
    const scripts = join(folder, 'scripts')
    await mkdir(scripts)
    await writeFile(
      join(scripts, 'Probe.script.json'),
      JSON.stringify({ componentType: COLOR_TYPE, props: { color: COLOR_FIELD } }),
    )
    await writeFile(
      join(scripts, 'Probe.ts'),
      `const sends = ${JSON.stringify(sends)}
export default {
  start: () => {
    process.on('message', (m) => {
      if (m && m.t === 'bytes-answer') console.log('ANSWER ' + JSON.stringify(m))
    })
    for (const s of sends) process.send({ t: 'bytes', ...s })
  },
}
`,
    )
    return scripts
  }

  const run = async (options: ChildProcessLauncherOptions, bytes: Record<string, typeof ENTRY> = { [H1]: ENTRY }) => {
    const construct = await within(
      childProcessLauncher(options)(
        { id: 'play', model, running: false, bytes },
        {
          onLine,
          onProcess: (pid) => {
            pids.push(pid)
          },
        },
      ),
    )
    launched.push(construct)
    return construct
  }

  const urlOf = (construct: LaunchedConstruct, hash: string) =>
    `${construct.linkUrl.replace(/^ws:/, 'http:').replace(/\/link$/, '')}/bytes/${hash}`

  const get = (construct: LaunchedConstruct, hash: string) =>
    fetch(urlOf(construct, hash), { signal: AbortSignal.timeout(WAIT_MS) })

  afterEach(async () => {
    for (const construct of launched.splice(0)) {
      await construct.close()
    }
    for (const pid of pids.splice(0)) {
      if (alive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    if (folder !== '') {
      await rm(folder, { recursive: true, force: true })
      folder = ''
    }
    lines.length = 0
    lineWaiters.length = 0
    unhandled.length = 0
  })

  it('serves the bytes that the parent reads', { timeout: TEST_MS }, async () => {
    const hold = makeHold()
    const construct = await run({ readBytes: hold.readBytes })
    const response = get(construct, H1)
    await hold.calls(1)
    expect(hold.reads[0]?.hash).toBe(H1)
    hold.reads[0]?.resolve(BYTES1)
    const done = await within(response)
    expect(done.status).toBe(200)
    expect(done.headers.get('content-type')).toBe('image/png')
    expect(new Uint8Array(await done.arrayBuffer())).toEqual(BYTES1)
  })

  it('gives each of two requests at the same time its own bytes', { timeout: TEST_MS }, async () => {
    const hold = makeHold()
    const construct = await run({ readBytes: hold.readBytes }, { [H1]: ENTRY, [H2]: ENTRY })
    const one = get(construct, H1)
    const two = get(construct, H2)
    await hold.calls(2)
    hold.reads.find((read) => read.hash === H2)?.resolve(BYTES2)
    expect(new Uint8Array(await (await within(two)).arrayBuffer())).toEqual(BYTES2)
    hold.reads.find((read) => read.hash === H1)?.resolve(BYTES1)
    expect(new Uint8Array(await (await within(one)).arrayBuffer())).toEqual(BYTES1)
  })

  it('answers 404 for a hash with no entry, and does not call readBytes', { timeout: TEST_MS }, async () => {
    const hold = makeHold()
    const construct = await run({ readBytes: hold.readBytes })
    expect((await within(get(construct, H2))).status).toBe(404)
    expect(hold.reads).toHaveLength(0)
  })

  it('answers 503 for a read that rejects, and the next read works', { timeout: TEST_MS }, async () => {
    const hold = makeHold()
    const construct = await run({ readBytes: hold.readBytes })
    const failed = get(construct, H1)
    await hold.calls(1)
    hold.reads[0]?.reject(new Error('disk'))
    expect((await within(failed)).status).toBe(503)
    const next = get(construct, H1)
    await hold.calls(2)
    hold.reads[1]?.resolve(BYTES1)
    expect((await within(next)).status).toBe(200)
    expect(construct.reader.read().bytes).toEqual({ [H1]: ENTRY })
  })

  it('answers 503 for a readBytes that throws, and the next read works', { timeout: TEST_MS }, async () => {
    let calls = 0
    const readBytes: ReadBytes = () => {
      calls += 1
      if (calls === 1) {
        throw new Error('sync')
      }
      return Promise.resolve(BYTES1)
    }
    const construct = await run({ readBytes, answerMs: 60000 })
    expect((await within(get(construct, H1))).status).toBe(503)
    expect((await within(get(construct, H1))).status).toBe(200)
    expect(unhandled).toEqual([])
  })

  it('answers 503 for bytes that cannot be encoded, and the next read works', { timeout: TEST_MS }, async () => {
    let calls = 0
    const readBytes: ReadBytes = () => {
      calls += 1
      // `Buffer.from` refuses a value that is not a byte array
      return Promise.resolve(calls === 1 ? ({} as unknown as Uint8Array) : BYTES1)
    }
    const construct = await run({ readBytes, answerMs: 60000 })
    expect((await within(get(construct, H1))).status).toBe(503)
    expect((await within(get(construct, H1))).status).toBe(200)
    expect(unhandled).toEqual([])
  })

  it('answers 404 for a read that gives no bytes, and the next read works', { timeout: TEST_MS }, async () => {
    let calls = 0
    const readBytes: ReadBytes = () => {
      calls += 1
      return Promise.resolve(calls === 1 ? undefined : BYTES1)
    }
    const construct = await run({ readBytes })
    expect((await within(get(construct, H1))).status).toBe(404)
    expect((await within(get(construct, H1))).status).toBe(200)
  })

  it('answers 503 for a read that does not end, and frees its place', { timeout: TEST_MS }, async () => {
    const hold = makeHold()
    const construct = await run({ readBytes: hold.readBytes, answerMs: 1500 })
    const stuck = [get(construct, H1), get(construct, H1), get(construct, H1), get(construct, H1)]
    await hold.calls(4)
    for (const response of stuck) {
      expect((await within(response)).status).toBe(503)
    }
    const next = get(construct, H1)
    await hold.calls(5)
    hold.reads[4]?.resolve(BYTES1)
    expect((await within(next)).status).toBe(200)
    for (const read of hold.reads.slice(0, 4)) {
      read.resolve(BYTES1)
    }
  })

  it('starts the process with the flags of a start with no readBytes', { timeout: TEST_MS }, async () => {
    const hold = makeHold()
    const argsOf = (pid: number) =>
      execFileSync('ps', ['-ww', '-o', 'args=', '-p', String(pid)], { encoding: 'utf8' }).trim()
    const without = await run({})
    const withReader = await run({ readBytes: hold.readBytes })
    const [a, b] = [without, withReader].map((construct) => construct.pid)
    expect(argsOf(b)).toBe(argsOf(a))
    expect(argsOf(a).split(' ')).toContain('--permission')
  })

  it('ends the process and the request on a stop during a read', { timeout: TEST_MS }, async () => {
    const hold = makeHold()
    const construct = await run({ readBytes: hold.readBytes })
    const response = get(construct, H1)
    const rejected = expect(response).rejects.toThrow()
    await hold.calls(1)
    await within(construct.close())
    await untilGone(construct.pid)
    await rejected
    hold.reads[0]?.resolve(BYTES1)
    let ended: string | undefined
    void construct.ended.then((text) => {
      ended = text
    })
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(ended).toBeUndefined()
    expect(unhandled).toEqual([])
  })

  it('limits the requests: 4 active, 256 queued, the 261st gets an error', { timeout: TEST_MS }, async () => {
    const hold = makeHold()
    const sends = Array.from({ length: 261 }, (_unused, index) => ({ request: index + 1, hash: hashOf(index + 1) }))
    await run({ readBytes: hold.readBytes, productScripts: await writeScripts(sends) })
    await lineWhere(answerLine(261))
    expect(lines.find(answerLine(261))).toBe('ANSWER {"t":"bytes-answer","request":261,"error":true}')
    expect(lines.filter((line) => line.startsWith('ANSWER'))).toHaveLength(1)
    expect(hold.reads).toHaveLength(4)
    hold.reads[0]?.resolve(BYTES1)
    await hold.calls(5)
    expect(hold.reads[4]?.hash).toBe(hashOf(5))
  })

  it('answers a read that does not end with an error, and ignores its later end', { timeout: TEST_MS }, async () => {
    const hold = makeHold()
    const sends = Array.from({ length: 5 }, (_unused, index) => ({ request: index + 1, hash: hashOf(index + 1) }))
    await run({ readBytes: hold.readBytes, answerMs: 1500, productScripts: await writeScripts(sends) })
    await lineWhere(answerLine(1))
    expect(lines.find(answerLine(1))).toBe('ANSWER {"t":"bytes-answer","request":1,"error":true}')
    await hold.calls(5)
    hold.reads[0]?.resolve(BYTES1)
    hold.reads[4]?.resolve(BYTES1)
    await lineWhere(answerLine(5))
    const last = lines.filter((line) => line.startsWith('ANSWER'))
    expect(last.filter((line) => answerLine(1)(line))).toHaveLength(1)
    expect(last.filter((line) => answerLine(5)(line))).toHaveLength(1)
    expect(lines.find(answerLine(5))).toBe('ANSWER {"t":"bytes-answer","request":5,"base64":"AQID"}')
  })

  it('makes no call for a waiting request after the child closed', { timeout: TEST_MS }, async () => {
    const hold = makeHold()
    const sends = Array.from({ length: 5 }, (_unused, index) => ({ request: index + 1, hash: hashOf(index + 1) }))
    const construct = await run({ readBytes: hold.readBytes, productScripts: await writeScripts(sends) })
    await hold.calls(4)
    await within(construct.close())
    for (const read of hold.reads) {
      read.resolve(BYTES1)
    }
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(hold.reads).toHaveLength(4)
    expect(unhandled).toEqual([])
  })

  it('ignores a bytes message with a text that is not a hash', { timeout: TEST_MS }, async () => {
    const hold = makeHold()
    const sends = [
      { request: 1, hash: 'not a hash' },
      { request: 2, hash: H1 },
    ]
    const construct = await run({ readBytes: hold.readBytes, productScripts: await writeScripts(sends) })
    await hold.calls(1)
    expect(hold.reads.map((read) => read.hash)).toEqual([H1])
    hold.reads[0]?.resolve(BYTES1)
    await lineWhere(answerLine(2))
    expect(hold.reads).toHaveLength(1)
    expect(construct.reader.read().bytes).toEqual({ [H1]: ENTRY })
  })
})
