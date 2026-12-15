import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import type { AddressInfo } from 'node:net'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FAKE_PNG, FAKE_PNG_HASH, FAKE_PNGS } from './fake-png.js'
import { createHash } from 'node:crypto'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const bin = path.join(packageRoot, 'bin', 'wishem-fake-image-service.js')

const KEY = 'fake-key-5f2c'
const OTHER_KEY = 'other-key-91ab'
const TEST_TIMEOUT = 40_000
// Each limit is at least 3 times the expected time; the sum of the limits is less than the test timeout.
const START_MS = 6000
const REQUEST_MS = 3000
const EXIT_MS = 3000
const HELD_MS = 6000

interface Run {
  readonly child: ChildProcess
  readonly stdout: () => string
  readonly stderr: () => string
  readonly exit: Promise<{ code: number | null; signal: NodeJS.Signals | null }>
}

const within = <T>(promise: Promise<T>, ms: number, label: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${label}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

describe('the bin wishem-fake-image-service (test guide)', { timeout: TEST_TIMEOUT }, () => {
  let root: string
  let running: Run[]

  const run = (args: string[], env: Record<string, string | undefined>): Run => {
    const child = spawn(process.execPath, [bin, ...args], {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, WISHEM_FAKE_IMAGE_KEY: undefined, ...env },
    })
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString()))
    const exit = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
      child.on('exit', (code, signal) => {
        resolve({ code, signal })
      })
    })
    const result = { child, stdout: () => out, stderr: () => err, exit }
    running.push(result)
    return result
  }

  const listening = (process_: Run) =>
    within(
      new Promise<string>((resolve) => {
        const check = () => {
          const match = /^fake-image-service: listening at (http:\/\/127\.0\.0\.1:\d+)$/m.exec(process_.stdout())
          if (match?.[1]) {
            resolve(match[1])
          }
        }
        process_.child.stdout?.on('data', check)
        check()
      }),
      START_MS,
      'the line with the URL',
    )

  const request = (url: string, body: unknown, authorization?: string) =>
    within(
      fetch(`${url}/v2/create-image-pixen`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(authorization ? { authorization } : {}) },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_MS),
      }),
      REQUEST_MS,
      'the request',
    )

  beforeEach(async () => {
    running = []
    root = await mkdtemp(path.join(tmpdir(), 'fake-image-service-'))
  })

  afterEach(async () => {
    running.forEach(({ child }) => {
      try {
        if (child.pid !== undefined) {
          process.kill(-child.pid, 'SIGKILL')
        }
      } catch {
        // The process group is gone.
      }
    })
    await Promise.all(running.map(({ exit }) => exit))
    await rm(root, { recursive: true, force: true })
  })

  it('starts, gives the PNG, refuses a bad key and a bad body, and stops with 0 on SIGTERM', async () => {
    const logFile = path.join(root, 'fake.log')
    const valid = { description: 'a green slime', image_size: { width: 64, height: 64 }, no_background: true }
    const process_ = run(['--log', logFile], { WISHEM_FAKE_IMAGE_KEY: KEY })

    const url = await listening(process_)
    expect(Number(new URL(url).port)).toBeGreaterThan(0)
    expect(process_.stdout().split('\n').filter(Boolean)).toEqual([`fake-image-service: listening at ${url}`])

    const ok = await request(url, valid, `Bearer ${KEY}`)
    expect(ok.status).toBe(200)
    const json = (await ok.json()) as { image: { base64: string } }
    const bytes = Buffer.from(json.image.base64.split('base64,')[1] ?? '', 'base64')
    expect(new Uint8Array(bytes)).toEqual(FAKE_PNG)
    expect(`sha256-${createHash('sha256').update(bytes).digest('hex')}`).toBe(FAKE_PNG_HASH)

    for (const authorization of [undefined, `Bearer ${OTHER_KEY}`]) {
      const refused = await request(url, valid, authorization)
      expect(refused.status).toBe(401)
      expect(await refused.json()).toEqual({ detail: 'Invalid API token' })
    }

    const bad = await request(url, { ...valid, image_size: { width: 1000, height: 64 } }, `Bearer ${KEY}`)
    expect(bad.status).toBe(422)
    expect(await bad.json()).toEqual({
      detail: [{ loc: ['body', 'image_size', 'width'], msg: 'Not a valid value.', type: 'value_error' }],
    })

    process_.child.kill('SIGTERM')
    expect(await within(process_.exit, EXIT_MS, 'the exit')).toEqual({ code: 0, signal: null })

    const text = await readFile(logFile, 'utf8')
    const lines = text.split('\n').filter(Boolean)
    expect(lines).toHaveLength(4)
    const entries = lines.map((line) => JSON.parse(line) as { auth: string; status: number })
    expect(entries.map((entry) => entry.status)).toEqual([200, 401, 401, 422])
    expect(entries.map((entry) => entry.auth)).toEqual(['ok', 'missing', 'wrong', 'ok'])
    for (const secret of [KEY, OTHER_KEY]) {
      expect(text).not.toContain(secret)
      expect(process_.stdout()).not.toContain(secret)
      expect(process_.stderr()).not.toContain(secret)
    }
  })

  it('logs a body that is nested 5000 levels deep with body null, answers 422, and keeps running', async () => {
    const logFile = path.join(root, 'deep.log')
    const process_ = run(['--log', logFile], { WISHEM_FAKE_IMAGE_KEY: KEY })
    const url = await listening(process_)
    const deep = await within(
      fetch(`${url}/v2/create-image-pixen`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
        body: '['.repeat(5000) + ']'.repeat(5000),
        signal: AbortSignal.timeout(REQUEST_MS),
      }),
      REQUEST_MS,
      'the deep request',
    )
    expect(deep.status).toBe(422)
    const valid = { description: 'a green slime', image_size: { width: 64, height: 64 }, no_background: true }
    expect((await request(url, valid, `Bearer ${KEY}`)).status).toBe(200)
    process_.child.kill('SIGTERM')
    expect(await within(process_.exit, EXIT_MS, 'the exit')).toEqual({ code: 0, signal: null })
    const lines = (await readFile(logFile, 'utf8')).split('\n').filter(Boolean)
    expect(lines).toHaveLength(2)
    const entry = JSON.parse(lines[0] ?? '') as { status: number; body: unknown }
    expect(entry.status).toBe(422)
    // Node.js 24 cannot serialize the depth and logs null; Node.js 26 logs the nested arrays.
    expect(entry.body === null || Array.isArray(entry.body)).toBe(true)
  })

  it('gives the files of FAKE_PNGS in order with --sequence', async () => {
    const process_ = run(['--sequence'], { WISHEM_FAKE_IMAGE_KEY: KEY })
    const url = await listening(process_)
    const valid = { description: 'a green slime', image_size: { width: 64, height: 64 } }
    for (const expected of FAKE_PNGS.slice(0, 2)) {
      const response = await request(url, valid, `Bearer ${KEY}`)
      const json = (await response.json()) as { image: { base64: string } }
      expect(new Uint8Array(Buffer.from(json.image.base64.split('base64,')[1] ?? '', 'base64'))).toEqual(expected)
    }
    process_.child.kill('SIGTERM')
    expect(await within(process_.exit, EXIT_MS, 'the exit')).toEqual({ code: 0, signal: null })
  })

  it('stops with 0 on SIGINT', async () => {
    const process_ = run([], { WISHEM_FAKE_IMAGE_KEY: KEY })
    await listening(process_)
    process_.child.kill('SIGINT')
    expect(await within(process_.exit, EXIT_MS, 'the exit')).toEqual({ code: 0, signal: null })
  })

  it('prints the error and exits with 2 when there is no key, and opens no port', async () => {
    const process_ = run([], {})
    expect(await within(process_.exit, EXIT_MS, 'the exit')).toEqual({ code: 2, signal: null })
    expect(process_.stderr()).toBe('fake-image-service: set WISHEM_FAKE_IMAGE_KEY to the key.\n')
    expect(process_.stdout()).toBe('')
  })

  it('exits with 2 when the key is empty', async () => {
    const process_ = run([], { WISHEM_FAKE_IMAGE_KEY: '' })
    expect(await within(process_.exit, EXIT_MS, 'the exit')).toEqual({ code: 2, signal: null })
    expect(process_.stderr()).toBe('fake-image-service: set WISHEM_FAKE_IMAGE_KEY to the key.\n')
  })

  it.each(['abc', '-1', '65536', '1.5', ''])('exits with 2 for the port %j', async (port) => {
    const process_ = run([`--port=${port}`], { WISHEM_FAKE_IMAGE_KEY: KEY })
    expect(await within(process_.exit, EXIT_MS, 'the exit')).toEqual({ code: 2, signal: null })
    expect(process_.stderr()).toBe(`fake-image-service: the port is not correct: ${port}.\n`)
    expect(process_.stdout()).toBe('')
  })

  it('prints the error and exits with 1 when the log file cannot be written', async () => {
    const logFile = path.join(root, 'missing-folder', 'fake.log')
    const process_ = run(['--log', logFile], { WISHEM_FAKE_IMAGE_KEY: KEY })
    const url = await listening(process_)
    await request(url, { description: 'a green slime' }, `Bearer ${KEY}`).catch(() => undefined)
    expect(await within(process_.exit, EXIT_MS, 'the exit')).toEqual({ code: 1, signal: null })
    expect(process_.stderr()).toMatch(/^fake-image-service: .*ENOENT.*\n$/)
    expect(process_.stderr().split('\n').filter(Boolean)).toHaveLength(1)
  })

  it('exits with 1 when the port is in use', async () => {
    const blocker = createServer()
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    try {
      const port = (blocker.address() as AddressInfo).port
      const process_ = run(['--port', String(port)], { WISHEM_FAKE_IMAGE_KEY: KEY })
      expect(await within(process_.exit, EXIT_MS, 'the exit')).toEqual({ code: 1, signal: null })
      expect(process_.stderr()).toMatch(/^fake-image-service: .*EADDRINUSE/)
      expect(process_.stdout()).toBe('')
    } finally {
      await new Promise<void>((resolve) => {
        blocker.close(() => {
          resolve()
        })
      })
    }
  })

  const valid = { description: 'a green slime', image_size: { width: 64, height: 64 } }
  const plainImage = { type: 'base64', base64: Buffer.from(FAKE_PNG).toString('base64'), format: 'png' }

  const stop = async (process_: Run) => {
    process_.child.kill('SIGTERM')
    expect(await within(process_.exit, EXIT_MS, 'the exit')).toEqual({ code: 0, signal: null })
  }

  const readJob = (url: string, id: string) =>
    within(
      fetch(`${url}/v2/background-jobs/${id}`, {
        headers: { authorization: `Bearer ${KEY}` },
        signal: AbortSignal.timeout(REQUEST_MS),
      }),
      REQUEST_MS,
      'the job read',
    )

  it('gives a job with a plain picture with --job and --plain', async () => {
    const process_ = run(['--job', '1', '--plain'], { WISHEM_FAKE_IMAGE_KEY: KEY })
    const url = await listening(process_)
    const response = await request(url, valid, `Bearer ${KEY}`)
    expect(response.status).toBe(202)
    const { background_job_id: id } = (await response.json()) as { background_job_id: string }
    expect(await (await readJob(url, id)).json()).toEqual({ status: 'processing' })
    expect(await (await readJob(url, id)).json()).toMatchObject({
      status: 'completed',
      last_response: { images: [{ type: 'base64', width: 32, height: 32, base64: plainImage.base64 }] },
    })
    await stop(process_)
  })

  it('gives 500 to the request of --fail-at', async () => {
    const process_ = run(['--fail-at', '2'], { WISHEM_FAKE_IMAGE_KEY: KEY })
    const url = await listening(process_)
    const statuses: number[] = []
    for (let index = 0; index < 3; index++) {
      statuses.push((await request(url, valid, `Bearer ${KEY}`)).status)
    }
    expect(statuses).toEqual([200, 500, 200])
    await stop(process_)
  })

  it('gives no answer with --hold, and stops with 0 while a request waits', async () => {
    const logFile = path.join(root, 'hold.log')
    const process_ = run(['--hold', '--log', logFile], { WISHEM_FAKE_IMAGE_KEY: KEY })
    const url = await listening(process_)
    const outcome = fetch(`${url}/v2/create-image-pixen`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
      body: JSON.stringify(valid),
      signal: AbortSignal.timeout(HELD_MS),
    }).then(
      () => 'answered',
      (error: unknown) => (error as Error).message,
    )
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: an answer takes some milliseconds, and none shows that the request waits
    expect(await Promise.race([outcome, delay(1000, 'waits')])).toBe('waits')
    await stop(process_)
    // The service ends the request, not the time limit of the client.
    expect(await within(outcome, REQUEST_MS, 'the end of the request')).toBe('fetch failed')
    const lines = (await readFile(logFile, 'utf8')).split('\n').filter(Boolean)
    expect(lines.map((line) => (JSON.parse(line) as { status: unknown }).status)).toEqual(['aborted'])
  })

  it.each([
    ['--job', 'abc'],
    ['--job', '-1'],
    ['--job', '1.5'],
    ['--job', ''],
    ['--fail-at', '0'],
    ['--fail-at', 'abc'],
  ])('exits with 2 for %s %j', async (option, value) => {
    const process_ = run([`${option}=${value}`], { WISHEM_FAKE_IMAGE_KEY: KEY })
    expect(await within(process_.exit, EXIT_MS, 'the exit')).toEqual({ code: 2, signal: null })
    expect(process_.stderr()).toBe(`fake-image-service: the value of ${option} is not correct: ${value}.\n`)
    expect(process_.stdout()).toBe('')
  })
})
