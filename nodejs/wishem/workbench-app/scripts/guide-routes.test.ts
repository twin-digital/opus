// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request, type IncomingHttpHeaders, type RequestListener, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { GUIDE_MISSING, GUIDE_PATH, guidePlugin } from './guide-routes.ts'

const WAIT_MS = 5_000
const TEST_MS = 20_000

type Middleware = (
  request: Parameters<RequestListener>[0],
  response: Parameters<RequestListener>[1],
  next: () => void,
) => void

interface Answer {
  status: number
  headers: IncomingHttpHeaders
  body: string
}

describe('the guide route', { timeout: TEST_MS }, () => {
  let folder = ''
  let file: string | undefined
  let server: Server | undefined
  let host = ''

  beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-guide-routes-'))
    file = join(folder, 'PROJECT-GUIDE.md')
    writeFileSync(file, '# Make a game\nthe first text\n')

    let middleware: Middleware | undefined
    const plugin = guidePlugin({ file: () => file })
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

  const send = (method = 'GET', path = GUIDE_PATH) =>
    new Promise<Answer>((resolve, reject) => {
      const sent = request(
        `http://${host}${path}`,
        { method, signal: AbortSignal.timeout(WAIT_MS), agent: false },
        (response) => {
          const chunks: Buffer[] = []
          response.on('data', (chunk: Buffer) => chunks.push(chunk))
          response.on('error', reject)
          response.on('end', () => {
            resolve({
              status: response.statusCode ?? 0,
              headers: response.headers,
              body: Buffer.concat(chunks).toString('utf8'),
            })
          })
        },
      )
      sent.on('error', reject)
      sent.end()
    })

  const expectText = (answer: Answer, status: number, body: string) => {
    expect(answer.status).toBe(status)
    expect(answer.headers['content-type']).toBe('text/plain; charset=utf-8')
    expect(answer.headers['cache-control']).toBe('no-store')
    expect(answer.body).toBe(body)
    expect(answer.body).not.toContain(folder)
  }

  it('has the path and the text of the design', () => {
    expect(GUIDE_PATH).toBe('/@wishem/guide')
    expect(GUIDE_MISSING).toBe('This project has no PROJECT-GUIDE.md. A project that wishem new makes has one.')
  })

  it('sends the bytes of the file to GET', async () => {
    expectText(await send(), 200, '# Make a game\nthe first text\n')
  })

  it('answers a request with a query', async () => {
    expectText(await send('GET', `${GUIDE_PATH}?t=1`), 200, '# Make a game\nthe first text\n')
  })

  it('sends the headers and no body to HEAD', async () => {
    const answer = await send('HEAD')
    expect(answer.status).toBe(200)
    expect(answer.headers['content-type']).toBe('text/plain; charset=utf-8')
    expect(answer.headers['cache-control']).toBe('no-store')
    expect(answer.body).toBe('')
  })

  it('gives the new text after a second write', async () => {
    expect((await send()).body).toContain('the first text')
    writeFileSync(file ?? '', '# Make a game\nthe second text\n')
    expectText(await send(), 200, '# Make a game\nthe second text\n')
  })

  it('answers 404 with no file name', async () => {
    file = undefined
    expectText(await send(), 404, GUIDE_MISSING)
  })

  it('answers 404 when the file is not there', async () => {
    file = join(folder, 'other', 'PROJECT-GUIDE.md')
    expectText(await send(), 404, GUIDE_MISSING)
  })

  it('answers 500 with no path when the file cannot be read', async () => {
    file = join(folder, 'folder')
    mkdirSync(file)
    expectText(await send(), 500, 'The guide cannot be read.')
  })

  it('answers 405 to a different method', async () => {
    const answer = await send('POST')
    expect(answer.status).toBe(405)
    expect(answer.headers.allow).toBe('GET, HEAD')
    expect(answer.body).not.toContain(folder)
  })

  it('calls next for a different path', async () => {
    const answer = await send('GET', '/@wishem/guide-other')
    expect(answer.status).toBe(299)
    expect(answer.body).toBe('next')
  })
})
