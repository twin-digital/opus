// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openLink, webSocketChannel, type Hub } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startWorkbench } from '../scripts/start.js'

const hostModule = vi.hoisted(() => ({ hubs: [] as unknown[] }))

vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  return {
    ...actual,
    startConstruct: async (...args: Parameters<typeof actual.startConstruct>) => {
      const construct = await actual.startConstruct(...args)
      hostModule.hubs.push(construct.hub)
      return construct
    },
  }
})

const KEY_A = 'fake-key-5f2c'
const KEY_B = 'fake-key-7a91'
const START_LIMIT_MS = 30_000
const REQUEST_LIMIT_MS = 5_000
const CLOSE_LIMIT_MS = 20_000
const script = join(import.meta.dirname, '..', 'scripts', 'start.ts')
const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'secrets')

interface Run {
  child: ChildProcess
  output: () => string
  line: (text: string) => Promise<void>
  exit: Promise<number | null>
}

interface Answer {
  status: number
  text: string
}

const filesUnder = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(folder, entry.name)) : [join(folder, entry.name)],
  )

describe('the secret store of the workbench start', () => {
  let folder = ''
  let project = ''
  let storeFile = ''
  const children: ChildProcess[] = []
  const closers: (() => Promise<void>)[] = []

  const start = (env: Record<string, string | undefined>): Run => {
    const child = spawn(
      'node',
      [
        script,
        '--model',
        join(project, 'workbench', 'model'),
        '--scripts',
        join(project, 'workbench', 'scripts'),
        '--port',
        '0',
        '--hub-port',
        '0',
        '--no-view-types',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WISHEM_SECRETS_FILE: undefined, ...env } },
    )
    children.push(child)
    let text = ''
    const waiting: { text: string; resolve: () => void }[] = []
    const onData = (chunk: Buffer) => {
      text += chunk.toString('utf8')
      for (const wait of [...waiting]) {
        if (text.includes(wait.text)) {
          waiting.splice(waiting.indexOf(wait), 1)
          wait.resolve()
        }
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    return {
      child,
      output: () => text,
      line: (wanted) =>
        text.includes(wanted) ?
          Promise.resolve()
        : new Promise<void>((resolve, reject) => {
            waiting.push({ text: wanted, resolve })
            child.once('close', () => {
              reject(new Error(`The process ended before the line "${wanted}":\n${text}`))
            })
          }),
      exit: new Promise<number | null>((resolve) => child.once('close', resolve)),
    }
  }

  const call = (page: string, method: string, path: string, body?: string, headers: Record<string, string> = {}) =>
    new Promise<Answer>((resolve, reject) => {
      const url = new URL(path, page)
      const request = httpRequest(
        url,
        {
          method,
          timeout: REQUEST_LIMIT_MS,
          headers: {
            Origin: page.replace(/\/$/, ''),
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
            ...headers,
          },
        },
        (response) => {
          let text = ''
          response.on('data', (chunk: Buffer) => (text += chunk.toString('utf8')))
          response.on('end', () => {
            resolve({ status: response.statusCode ?? 0, text })
          })
        },
      )
      request.on('timeout', () => request.destroy(new Error('The request timed out.')))
      request.on('error', reject)
      request.end(body)
    })

  const noValue = (text: string) => {
    expect(text).not.toContain(KEY_A)
    expect(text).not.toContain(KEY_B)
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-start-secrets-'))
    project = join(folder, 'project')
    cpSync(fixture, project, { recursive: true })
    storeFile = join(folder, 'store', 'secrets.json')
  })

  afterEach(async () => {
    for (const child of children.splice(0)) {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL')
      }
    }
    for (const close of closers.splice(0)) {
      await close()
    }
    hostModule.hubs.length = 0
    vi.unstubAllEnvs()
    rmSync(folder, { recursive: true, force: true })
  })

  it(
    'prints the line of the store, makes no file at the start, and keeps each value out of each answer, line, and file',
    { timeout: 180_000 },
    async () => {
      const run = start({ WISHEM_SECRETS_FILE: storeFile })
      await run.line('wishem: workbench at ')
      const lines = run.output().split('\n')
      const toolIndex = lines.findIndex((line) => line.startsWith('wishem: tool server at '))
      expect(lines[toolIndex + 1]).toBe(`wishem: secret store at ${storeFile}`)
      expect(lines[toolIndex + 2]).toMatch(/^wishem: workbench at http:\/\/127\.0\.0\.1:\d+\/$/)
      expect(existsSync(join(folder, 'store'))).toBe(false)
      const page = /wishem: workbench at (http:\/\/127\.0\.0\.1:\d+\/)/.exec(run.output())?.[1] ?? ''
      const link = /wishem: link at (ws:\/\/\S+)/.exec(run.output())?.[1] ?? ''

      const empty = await call(page, 'GET', '/@wishem/secrets')
      expect(empty.status).toBe(200)
      expect(JSON.parse(empty.text)).toEqual({ file: storeFile, names: [] })

      const short = await call(page, 'PUT', '/@wishem/secrets/fake-image', JSON.stringify({ value: 'abc' }))
      expect(short.status).toBe(400)
      expect(existsSync(storeFile)).toBe(false)

      const first = await call(page, 'PUT', '/@wishem/secrets/fake-image', JSON.stringify({ value: KEY_A }))
      expect(first.status).toBe(200)
      expect(JSON.parse(first.text)).toEqual({ names: ['fake-image'] })
      noValue(first.text)
      expect(readFileSync(storeFile, 'utf8')).toContain(KEY_A)
      if (process.platform !== 'win32') {
        expect((statSync(join(folder, 'store')).mode & 0o777).toString(8)).toBe('700')
        expect((statSync(storeFile).mode & 0o777).toString(8)).toBe('600')
      }

      const replaced = await call(page, 'PUT', '/@wishem/secrets/fake-image', JSON.stringify({ value: KEY_B }))
      expect(replaced.status).toBe(200)
      noValue(replaced.text)
      expect(readFileSync(storeFile, 'utf8')).toContain(KEY_B)
      expect(readFileSync(storeFile, 'utf8')).not.toContain(KEY_A)

      const bad = await call(page, 'PUT', '/@wishem/secrets/fake-image', `{"value": ${KEY_A}}`)
      expect(bad.status).toBe(400)
      noValue(bad.text)
      const shape = await call(page, 'PUT', '/@wishem/secrets/fake-image', `{"value": 7, "other": "${KEY_A}"}`)
      expect(shape.status).toBe(400)
      noValue(shape.text)
      const foreign = await call(page, 'GET', '/@wishem/secrets', undefined, { Origin: 'http://127.0.0.1:4770' })
      expect(foreign.status).toBe(403)
      noValue(foreign.text)

      const socket = new WebSocket(link)
      const opened = await openLink(await webSocketChannel(socket), [{ id: 'reader', kind: 'output' }])
      try {
        noValue(JSON.stringify(opened.ports.reader.read()))
      } finally {
        opened.close()
      }

      for (const file of filesUnder(project)) {
        noValue(readFileSync(file, 'utf8'))
      }
      noValue(run.output())

      const removed = await call(page, 'DELETE', '/@wishem/secrets/fake-image')
      expect(removed.status).toBe(200)
      expect(JSON.parse(removed.text)).toEqual({ names: [] })

      const stopTimer = setTimeout(() => run.child.kill('SIGKILL'), CLOSE_LIMIT_MS)
      run.child.kill('SIGINT')
      await run.exit
      clearTimeout(stopTimer)
      for (const file of filesUnder(project)) {
        noValue(readFileSync(file, 'utf8'))
      }
      noValue(run.output())
    },
  )

  it('stops the start for a relative WISHEM_SECRETS_FILE', { timeout: 60_000 }, async () => {
    const run = start({ WISHEM_SECRETS_FILE: 'secrets.json' })
    const code = await run.exit
    expect(code).toBe(1)
    expect(run.output()).toContain('WISHEM_SECRETS_FILE must be an absolute path.')
    expect(run.output()).not.toContain('wishem: workbench at')
    expect(existsSync(join(project, 'secrets.json'))).toBe(false)
  })

  it('throws under VITEST when no store file is set', { timeout: 60_000 }, async () => {
    vi.stubEnv('WISHEM_SECRETS_FILE', '')
    await expect(
      startWorkbench({
        model: join(project, 'workbench', 'model'),
        scripts: join(project, 'workbench', 'scripts'),
        port: 0,
        hubPort: 0,
        viewTypes: false,
        log: () => undefined,
      }),
    ).rejects.toThrow(new Error('A test start must set WISHEM_SECRETS_FILE.'))
  })

  it('keeps each value out of the record and the joined state', { timeout: 180_000 }, async () => {
    const lines: string[] = []
    const workbench = await startWorkbench({
      model: join(project, 'workbench', 'model'),
      scripts: join(project, 'workbench', 'scripts'),
      port: 0,
      hubPort: 0,
      viewTypes: false,
      secretsFile: storeFile,
      log: (line) => lines.push(line),
    })
    closers.push(() => workbench.close())
    expect(lines).toContain(`wishem: secret store at ${storeFile}`)
    for (const value of [KEY_A, KEY_B]) {
      const answer = await call(workbench.pageUrl, 'PUT', '/@wishem/secrets/fake-image', JSON.stringify({ value }))
      expect(answer.status).toBe(200)
    }
    const hub = hostModule.hubs[0] as Hub
    noValue(JSON.stringify(hub.record()))
    noValue(JSON.stringify(hub.read()))
    noValue(lines.join('\n'))
    for (const file of filesUnder(project)) {
      noValue(readFileSync(file, 'utf8'))
    }
    expect(readFileSync(storeFile, 'utf8')).toContain(KEY_B)
  })
})
