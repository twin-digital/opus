// @vitest-environment node
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createStaticFiles } from './static-files.js'

let folder: string
let server: Server
let port: number

/** Sends the raw path, so that the client does not normalize it. */
const send = (method: string, path: string) =>
  new Promise<{ status: number; type: string | undefined; body: string }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method, path }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk: string) => (body += chunk))
      res.on('end', () => {
        resolve({ status: res.statusCode ?? 0, type: res.headers['content-type'], body })
      })
    })
    req.on('error', reject)
    req.end()
  })

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'wishem-static-'))
  const page = join(folder, 'page')
  await mkdir(join(page, 'assets'), { recursive: true })
  await mkdir(join(folder, 'model'))
  await writeFile(join(page, 'index.html'), '<p>home</p>')
  await writeFile(join(page, 'assets', 'app.js'), 'export {}')
  await writeFile(join(page, 'assets', 'app.css'), 'a{}')
  await writeFile(join(page, 'data.json'), '{}')
  await writeFile(join(page, 'icon.svg'), '<svg/>')
  await writeFile(join(page, 'blob.xyz'), 'x')
  await writeFile(join(folder, 'model', 'state.json'), 'SECRET')
  await writeFile(join(folder, 'run.mjs'), 'SECRET')
  await symlink(join(folder, 'model', 'state.json'), join(page, 'leak.json'))
  await symlink(join(folder, 'model'), join(page, 'leakdir'))
  await symlink(join(page, 'data.json'), join(page, 'alias.json'))
  server = createServer(createStaticFiles(page))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  port = (server.address() as AddressInfo).port
})

afterAll(async () => {
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  await rm(folder, { recursive: true, force: true })
})

describe('a symbolic link in the page folder', () => {
  it('gives status 404 for a link to a file outside the folder', async () => {
    const response = await send('GET', '/leak.json')

    expect(response.status).toBe(404)
    expect(response.body).not.toContain('SECRET')
  })

  it('gives status 404 for a file below a link to a folder outside the folder', async () => {
    const response = await send('GET', '/leakdir/state.json')

    expect(response.status).toBe(404)
    expect(response.body).not.toContain('SECRET')
  })

  it('gives the file for a link to a file inside the folder', async () => {
    expect(await send('GET', '/alias.json')).toMatchObject({ status: 200, body: '{}' })
  })
})

describe('the files of the page', () => {
  it('gives index.html for /', async () => {
    const response = await send('GET', '/')

    expect(response).toMatchObject({ status: 200, body: '<p>home</p>' })
    expect(response.type).toMatch(/^text\/html/)
  })

  it.each([
    ['/assets/app.js', 'text/javascript'],
    ['/assets/app.css', 'text/css'],
    ['/data.json', 'application/json'],
    ['/icon.svg', 'image/svg+xml'],
    ['/index.html', 'text/html'],
    ['/blob.xyz', 'application/octet-stream'],
  ])('gives the content type of %s', async (path, type) => {
    const response = await send('GET', path)

    expect(response.status).toBe(200)
    expect(response.type).toMatch(new RegExp(`^${type.replace('+', '\\+')}`))
  })

  it('gives the headers and no body for HEAD', async () => {
    const response = await send('HEAD', '/')

    expect(response).toMatchObject({ status: 200, body: '' })
    expect(response.type).toMatch(/^text\/html/)
  })

  it.each([
    '/../model/state.json',
    '/%2e%2e/run.mjs',
    '/%2E%2E/model/state.json',
    '/assets/../../run.mjs',
    '/..%2fmodel/state.json',
    '/%2fetc%2fpasswd',
    '//etc/passwd',
    '/assets/%5c..%5c..%5crun.mjs',
    '/%00',
    '/%zz',
    '/assets',
    '/missing.js',
  ])('gives 404 for %s', async (path) => {
    const response = await send('GET', path)

    expect(response.status).toBe(404)
    expect(response.body).not.toContain('SECRET')
  })

  it.each(['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'])('gives 404 for the method %s', async (method) => {
    expect((await send(method, '/')).status).toBe(404)
  })
})
