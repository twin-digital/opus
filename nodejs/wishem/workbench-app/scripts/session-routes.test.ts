// @vitest-environment node
import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { createSessionLog, type SessionLog } from '@thrashplay/wishem-host-nodejs/session-log'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createSessionRoutes, SESSION_ERRORS_PATH } from './session-routes.ts'

interface Answer {
  status: number
  headers: http.IncomingHttpHeaders
  text: string
}

let folder: string
let log: SessionLog
let server: http.Server
let port: number
let nexts: number

const origin = () => `http://127.0.0.1:${String(port)}`

beforeEach(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wishem-session-routes-'))
  log = createSessionLog({ folder })
  nexts = 0
  const handle = createSessionRoutes(log, { pageOrigin: origin })
  server = http.createServer((request, response) => {
    handle(request, response, () => {
      nexts += 1
      response.writeHead(404).end('other')
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  port = (server.address() as AddressInfo).port
})

afterEach(async () => {
  server.closeAllConnections()
  await new Promise<void>((resolve) => {
    server.close(() => {
      resolve()
    })
  })
  fs.rmSync(folder, { recursive: true, force: true })
})

const send = (
  method: string,
  url: string,
  options: { headers?: Record<string, string>; body?: string; origin?: string | null; host?: string } = {},
): Promise<Answer> =>
  new Promise((resolve, reject) => {
    const headers: Record<string, string> = { Host: options.host ?? `127.0.0.1:${String(port)}` }
    if (options.origin !== null) {
      headers.Origin = options.origin ?? origin()
    }
    if (options.body !== undefined && options.headers?.['Transfer-Encoding'] === undefined) {
      headers['Content-Length'] = String(Buffer.byteLength(options.body))
    }
    const request = http.request(
      { host: '127.0.0.1', port, method, path: url, headers: { ...headers, ...options.headers } },
      (response) => {
        const chunks: Buffer[] = []
        response.on('data', (chunk: Buffer) => chunks.push(chunk))
        response.on('end', () => {
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            text: Buffer.concat(chunks).toString('utf8'),
          })
        })
      },
    )
    request.on('error', reject)
    request.end(options.body)
  })

const report = (body: string, options: Parameters<typeof send>[2] = {}) =>
  send('POST', SESSION_ERRORS_PATH, { ...options, body })

/**
 * The lines of the file of the log, the first line excluded.
 */
const lines = (): Record<string, unknown>[] =>
  fs
    .readFileSync(log.file, 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .slice(1)
    .map((line) => JSON.parse(line) as Record<string, unknown>)

describe('POST /@wishem/session/errors', () => {
  it('answers 204 with no body and writes one error line with the time', async () => {
    const answer = await report('{"text":"The asset is not added."}')
    expect(answer.status).toBe(204)
    expect(answer.text).toBe('')
    expect(log.actions()).toEqual([{ kind: 'error', text: 'The asset is not added.' }])
    const written = lines()
    expect(written).toHaveLength(1)
    expect(written[0]).toMatchObject({ kind: 'error', text: 'The asset is not added.' })
    expect(typeof written[0]?.at).toBe('string')
  })

  it('writes the text with the white space of its ends removed', async () => {
    expect((await report('{"text":"  The wish failed.\\n"}')).status).toBe(204)
    expect(log.actions()).toEqual([{ kind: 'error', text: 'The wish failed.' }])
  })

  it('accepts a text of 500 characters', async () => {
    expect((await report(JSON.stringify({ text: 'x'.repeat(500) }))).status).toBe(204)
    expect(lines()).toHaveLength(1)
  })

  it('gives the other paths to the next handler', async () => {
    const answer = await send('POST', '/@wishem/session/other', { body: '{}' })
    expect(answer.status).toBe(404)
    expect(nexts).toBe(1)
    expect(lines()).toEqual([])
  })

  describe('a refusal writes no line', () => {
    it.each([
      ['a body that is not JSON', '{"text":'],
      ['a body that is not an object', '"text"'],
      ['an array', '["text"]'],
      ['null', 'null'],
      ['no text', '{}'],
      ['a text that is not a string', '{"text":5}'],
      ['an empty text', '{"text":""}'],
      ['a text of white space', '{"text":"  \\n "}'],
      ['a text of 501 characters', JSON.stringify({ text: 'x'.repeat(501) })],
    ])('answers 400 for %s', async (_name, body) => {
      const answer = await report(body)
      expect(answer.status).toBe(400)
      expect(lines()).toEqual([])
    })

    it('answers 403 for another origin', async () => {
      const answer = await report('{"text":"A"}', { origin: 'http://evil.example' })
      expect(answer.status).toBe(403)
      expect(lines()).toEqual([])
    })

    it('answers 403 for no origin', async () => {
      const answer = await report('{"text":"A"}', { origin: null })
      expect(answer.status).toBe(403)
      expect(lines()).toEqual([])
    })

    it('answers 403 for another host', async () => {
      const answer = await report('{"text":"A"}', { host: 'evil.example' })
      expect(answer.status).toBe(403)
      expect(lines()).toEqual([])
    })

    it.each(['GET', 'PUT', 'DELETE'])('answers 405 for %s', async (method) => {
      const answer = await send(method, SESSION_ERRORS_PATH, method === 'GET' ? {} : { body: '{"text":"A"}' })
      expect(answer.status).toBe(405)
      expect(answer.headers.allow).toBe('POST')
      expect(lines()).toEqual([])
    })

    it('answers 413 for 5000 bytes', async () => {
      const answer = await report(JSON.stringify({ text: 'x'.repeat(4990) }))
      expect(answer.status).toBe(413)
      expect(lines()).toEqual([])
    })

    it('answers 413 for a body over the limit with no length header', async () => {
      const answer = await send('POST', SESSION_ERRORS_PATH, {
        headers: { 'Transfer-Encoding': 'chunked' },
        body: JSON.stringify({ text: 'x'.repeat(4990) }),
      })
      expect(answer.status).toBe(413)
      expect(lines()).toEqual([])
    })
  })

  it('accepts a body of less than 4097 bytes and ignores a key that is not text', async () => {
    const body = JSON.stringify({ text: 'ok', pad: 'x'.repeat(4000) })
    expect(Buffer.byteLength(body)).toBeLessThanOrEqual(4096)
    expect((await report(body)).status).toBe(204)
    expect(log.actions()).toEqual([{ kind: 'error', text: 'ok' }])
  })
})
