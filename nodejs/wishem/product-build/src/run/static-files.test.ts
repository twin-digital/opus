// @vitest-environment node
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { chmod, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createStaticFiles } from './static-files.js'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
}

let folder: string
let server: Server
let port: number

/**
 * Sends the raw path, so that the client does not normalize it.
 */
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

const sendRaw = (method: string, path: string) =>
  new Promise<{ headers: Record<string, string | string[] | undefined> }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method, path }, (res) => {
      res.resume()
      res.on('end', () => {
        resolve({ headers: res.headers })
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
  await writeFile(join(page, 'my file.txt'), 'spaced')
  await writeFile(join(page, 'LOGO.PNG'), 'png')
  await writeFile(join(page, 'locked.txt'), 'locked')
  await chmod(join(page, 'locked.txt'), 0o000)
  await writeFile(join(page, 'x\\y.txt'), 'backslash')
  for (const name of Object.keys(TYPES)) {
    await writeFile(join(page, `file${name}`), 'x')
  }
  await writeFile(join(folder, 'model', 'state.json'), 'SECRET')
  await writeFile(join(folder, 'run.mjs'), 'SECRET')
  await symlink(join(folder, 'model', 'state.json'), join(page, 'leak.json'))
  await symlink(join(folder, 'model'), join(page, 'leakdir'))
  await mkdir(join(folder, 'page-other'))
  await writeFile(join(folder, 'page-other', 'secret.txt'), 'SECRET')
  await symlink(join(folder, 'page-other', 'secret.txt'), join(page, 'sibling.txt'))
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

  it('gives status 404 for a link to a folder that only starts like the page folder', async () => {
    const response = await send('GET', '/sibling.txt')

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

  it.each(Object.entries(TYPES))('gives the exact content type of the extension %s', async (extension, type) => {
    const response = await send('GET', `/file${extension}`)

    expect(response.status).toBe(200)
    expect(response.type).toBe(type)
  })

  it('gives the content type of an extension in capital letters', async () => {
    expect((await send('GET', '/LOGO.PNG')).type).toBe('image/png')
  })

  it('gives the length of the file', async () => {
    const response = await sendRaw('GET', '/my%20file.txt')

    expect(response.headers['content-length']).toBe('6')
  })

  it('decodes the path of the request', async () => {
    expect(await send('GET', '/my%20file.txt')).toMatchObject({ status: 200, body: 'spaced' })
  })

  it.each(['/index.html?x=1', '/index.html?x=1#top', '/index.html#top', '/?x=1'])(
    'ignores the query and the fragment of %s',
    async (path) => {
      expect(await send('GET', path)).toMatchObject({ status: 200, body: '<p>home</p>' })
    },
  )

  it('gives a JSON body and the JSON type for status 404', async () => {
    const response = await send('GET', '/missing.js')

    expect(response.status).toBe(404)
    expect(response.type).toBe('application/json')
    expect(JSON.parse(response.body)).toEqual({ error: 'Not found' })
  })

  it.skipIf(process.getuid?.() === 0)(
    'closes the connection for a file that cannot be read, and keeps serving',
    async () => {
      await expect(send('GET', '/locked.txt')).rejects.toThrow()

      expect(await send('GET', '/')).toMatchObject({ status: 200 })
    },
  )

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
    '/./index.html',
    '/assets/./app.js',
    '/assets/../data.json',
    '/x%5cy.txt',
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
