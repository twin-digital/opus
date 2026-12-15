// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, request, type IncomingHttpHeaders, type RequestListener, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ExportPart, ExportState } from '@thrashplay/wishem-windows-export/part'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { EXPORT_DOWNLOAD_PATH, exportPlugin } from './export-routes.ts'

const WAIT_MS = 5_000
const TEST_MS = 20_000

const BYTES = Buffer.from('PK the bytes of the zip \u0000\u0001\u0002')

type Middleware = (
  request: Parameters<RequestListener>[0],
  response: Parameters<RequestListener>[1],
  next: () => void,
) => void

interface Answer {
  status: number
  headers: IncomingHttpHeaders
  body: Buffer
}

describe('the download route', { timeout: TEST_MS }, () => {
  let folder = ''
  let root = ''
  let server: Server | undefined
  let part: ExportPart | undefined
  let host = ''

  const done = (file: string): ExportState => ({ status: 'done', file })

  beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-export-routes-'))
    root = join(folder, 'my-game')
    mkdirSync(join(root, 'build'), { recursive: true })
    writeFileSync(join(root, 'build', 'my-game-windows.zip'), BYTES)
    part = { state: done('build/my-game-windows.zip') }

    let middleware: Middleware | undefined
    const plugin = exportPlugin({ root, pageHost: () => host, readPart: () => part })
    const configure = plugin.configureServer as unknown as (server: {
      middlewares: { use: (handler: Middleware) => void }
    }) => void
    configure({
      middlewares: {
        use: (handler) => {
          middleware = handler
        },
      },
    })
    const listening = createServer((incoming, response) => {
      middleware?.(incoming, response, () => {
        response.writeHead(299)
        response.end('next')
      })
    })
    server = listening
    await new Promise<void>((resolve) => {
      listening.listen(0, '127.0.0.1', resolve)
    })
    host = `127.0.0.1:${String((listening.address() as AddressInfo).port)}`
  }, WAIT_MS)

  afterEach(async () => {
    const listening = server
    server = undefined
    if (listening !== undefined) {
      listening.closeAllConnections()
      await new Promise((resolve) => listening.close(resolve))
    }
    rmSync(folder, { recursive: true, force: true })
  }, WAIT_MS)

  const send = (method = 'GET', headers: Record<string, string> = {}, path = EXPORT_DOWNLOAD_PATH) =>
    new Promise<Answer>((resolve, reject) => {
      const sent = request(
        `http://${host}${path}`,
        { method, headers, signal: AbortSignal.timeout(WAIT_MS), agent: false },
        (response) => {
          const chunks: Buffer[] = []
          response.on('data', (chunk: Buffer) => chunks.push(chunk))
          response.on('error', reject)
          response.on('end', () => {
            resolve({ status: response.statusCode ?? 0, headers: response.headers, body: Buffer.concat(chunks) })
          })
        },
      )
      sent.on('error', reject)
      sent.end()
    })

  const expectError = (answer: Answer, status: number, error: string) => {
    expect(answer.status).toBe(status)
    expect(answer.headers['content-type']).toBe('application/json')
    expect(answer.headers['cache-control']).toBe('no-store')
    expect(JSON.parse(answer.body.toString('utf8'))).toEqual({ error })
  }

  const NONE = 'No export to download.'

  it('has the path of the design', () => {
    expect(EXPORT_DOWNLOAD_PATH).toBe('/@wishem/export/download')
  })

  it('sends the file of the done state with the headers of a download', async () => {
    const answer = await send()
    expect(answer.status).toBe(200)
    expect(answer.body).toEqual(BYTES)
    expect(answer.headers['content-type']).toBe('application/zip')
    expect(answer.headers['content-length']).toBe(String(BYTES.length))
    expect(answer.headers['content-disposition']).toBe(
      `attachment; filename="my-game-windows.zip"; filename*=UTF-8''my-game-windows.zip`,
    )
    expect(answer.headers['cache-control']).toBe('no-store')
  })

  it('answers a request with a query', async () => {
    expect((await send('GET', {}, `${EXPORT_DOWNLOAD_PATH}?t=1`)).body).toEqual(BYTES)
  })

  it('gives a name that is not ASCII in both forms', async () => {
    writeFileSync(join(root, 'build', `jeu d'été "1"-windows.zip`), BYTES)
    part = { state: done(`build/jeu d'été "1"-windows.zip`) }
    const answer = await send()
    expect(answer.status).toBe(200)
    expect(answer.headers['content-disposition']).toBe(
      `attachment; filename="jeu d'_t_ _1_-windows.zip"; ` +
        `filename*=UTF-8''jeu%20d%27%C3%A9t%C3%A9%20%221%22-windows.zip`,
    )
  })

  it('sends the headers and no body to HEAD', async () => {
    const answer = await send('HEAD')
    expect(answer.status).toBe(200)
    expect(answer.headers['content-type']).toBe('application/zip')
    expect(answer.headers['content-length']).toBe(String(BYTES.length))
    expect(answer.headers['content-disposition']).toContain('attachment; filename="my-game-windows.zip"')
    expect(answer.headers['cache-control']).toBe('no-store')
    expect(answer.body).toHaveLength(0)
  })

  it.each<[string, ExportState]>([
    ['idle', { status: 'idle' }],
    ['running', { status: 'running', startSeq: 1, step: 'zip' }],
    ['failed', { status: 'failed', lines: ['x'] }],
  ])('answers 404 for the state %s', async (_name, state) => {
    part = { state }
    expectError(await send(), 404, NONE)
  })

  it('answers 404 with no part', async () => {
    part = undefined
    expectError(await send(), 404, NONE)
  })

  it('answers 404 for a file that is gone', async () => {
    rmSync(join(root, 'build', 'my-game-windows.zip'))
    expectError(await send(), 404, NONE)
  })

  it('answers 404 for a folder', async () => {
    part = { state: done('build') }
    expectError(await send(), 404, NONE)
  })

  it('answers 404 for a link that leads outside the root, with no byte of the file', async () => {
    writeFileSync(join(folder, 'outside.zip'), BYTES)
    rmSync(join(root, 'build', 'my-game-windows.zip'))
    symlinkSync(join(folder, 'outside.zip'), join(root, 'build', 'my-game-windows.zip'))
    expectError(await send(), 404, NONE)
  })

  it('answers 404 for a file in a sibling folder whose name starts with the name of the root', async () => {
    mkdirSync(`${root}-copy`)
    writeFileSync(join(`${root}-copy`, 'a.zip'), BYTES)
    part = { state: done('../my-game-copy/a.zip') }
    expectError(await send(), 404, NONE)
  })

  it('sends the file of a root that is behind a link', async () => {
    const link = join(folder, 'linked')
    symlinkSync(root, link)
    root = link
    let middleware: Middleware | undefined
    const configure = exportPlugin({ root: link, pageHost: () => host, readPart: () => part })
      .configureServer as unknown as (server: { middlewares: { use: (handler: Middleware) => void } }) => void
    configure({
      middlewares: {
        use: (handler) => {
          middleware = handler
        },
      },
    })
    server?.removeAllListeners('request')
    server?.on('request', (incoming, response) => {
      middleware?.(incoming, response, () => response.end())
    })
    expect((await send()).body).toEqual(BYTES)
  })

  it.each(['POST', 'PUT', 'DELETE'])('answers 405 to %s', async (method) => {
    const answer = await send(method)
    expectError(answer, 405, 'The method is not allowed.')
    expect(answer.headers.allow).toBe('GET, HEAD')
  })

  it.each(['evil.example:5173', '127.0.0.1:1', 'localhost'])(
    'answers 403 to the Host %s, with no byte of the file',
    async (other) => {
      const answer = await send('GET', { Host: other })
      expectError(answer, 403, 'The request is not from the page of the workbench.')
      expect(answer.body.includes(BYTES.subarray(0, 4))).toBe(false)
      expect(answer.headers['content-disposition']).toBeUndefined()
    },
  )

  it('leaves a different path to the next handler', async () => {
    expect((await send('GET', {}, `${EXPORT_DOWNLOAD_PATH}/x`)).status).toBe(299)
    expect((await send('GET', {}, '/index.html')).status).toBe(299)
  })
})
