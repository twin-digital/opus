import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { RequestListener, Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ELECTRON_RELEASE, electronCacheFolder, getRelease, releaseFromEnv } from './release.js'
import type { ElectronRelease } from './release.js'

const BYTES = Buffer.from('the bytes of a release')
const hashOf = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

let folder: string
let cache: string
const servers: Server[] = []

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'wishem-release-test-'))
  cache = join(folder, 'cache')
})

afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections()
    server.close()
  }
  await rm(folder, { recursive: true, force: true })
})

const release = (url: string): ElectronRelease => ({
  version: '45.7.0',
  fileName: 'electron-fake.zip',
  url,
  sha256: hashOf(BYTES),
})

const serve = async (listener: RequestListener) => {
  const server = createServer(listener)
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') {
    throw new Error('no port')
  }
  return `http://127.0.0.1:${String(address.port)}/electron.zip`
}

const cached = () => join(cache, 'electron-fake.zip')

describe('getRelease', () => {
  it('uses a cache file with the pinned SHA-256 and makes no fetch', async () => {
    await mkdir(cache)
    await writeFile(cached(), BYTES)
    const fetch = vi.fn<typeof globalThis.fetch>()
    await expect(getRelease({ release: release('http://127.0.0.1:1/x'), cacheFolder: cache, fetch })).resolves.toBe(
      cached(),
    )
    expect(fetch).not.toHaveBeenCalled()
  })

  it('downloads to the cache when the cache has no file', async () => {
    const url = await serve((_request, response) => response.end(BYTES))
    await expect(getRelease({ release: release(url), cacheFolder: cache })).resolves.toBe(cached())
    expect(await readFile(cached())).toEqual(BYTES)
    expect(await readdir(cache)).toEqual(['electron-fake.zip'])
  })

  it('removes wrong bytes and names both SHA-256 values', async () => {
    const wrong = Buffer.from('other bytes')
    const url = await serve((_request, response) => response.end(wrong))
    await expect(getRelease({ release: release(url), cacheFolder: cache })).rejects.toMatchObject({
      reason: 'download',
      lines: [`wishem: the Electron release has the SHA-256 ${hashOf(wrong)}, not ${hashOf(BYTES)}`],
    })
    expect(await readdir(cache)).toEqual([])
  })

  it('replaces a damaged cache file', async () => {
    await mkdir(cache)
    await writeFile(cached(), 'damaged')
    const url = await serve((_request, response) => response.end(BYTES))
    await getRelease({ release: release(url), cacheFolder: cache })
    expect(await readFile(cached())).toEqual(BYTES)
  })

  it('stops when no data comes for the gap limit', async () => {
    const url = await serve((_request, response) => {
      response.writeHead(200)
      response.write('the first part')
    })
    await expect(getRelease({ release: release(url), cacheFolder: cache, gapLimitMs: 200 })).rejects.toMatchObject({
      reason: 'download',
      lines: ['wishem: the download of Electron 45.7.0 failed: no data for 0.2 seconds'],
    })
    expect(await readdir(cache)).toEqual([])
  })

  it('stops when the server gives no answer for the gap limit', async () => {
    const url = await serve(() => undefined)
    await expect(getRelease({ release: release(url), cacheFolder: cache, gapLimitMs: 200 })).rejects.toMatchObject({
      reason: 'download',
      lines: ['wishem: the download of Electron 45.7.0 failed: no data for 0.2 seconds'],
    })
  })

  it('counts the gap from the last chunk, not from the start', async () => {
    const url = await serve((_request, response) => {
      response.writeHead(200)
      let sent = 0
      const timer = setInterval(() => {
        response.write(BYTES.subarray(sent, sent + 2))
        sent += 2
        if (sent >= BYTES.length) {
          clearInterval(timer)
          response.end()
        }
      }, 100)
    })
    // 11 chunks, 100 ms apart: longer than the limit in total, shorter between two chunks.
    await expect(getRelease({ release: release(url), cacheFolder: cache, gapLimitMs: 600 })).resolves.toBe(cached())
  })

  it('fails with the status of an answer that is not 2xx', async () => {
    const url = await serve((_request, response) => {
      response.writeHead(404)
      response.end('not here')
    })
    await expect(getRelease({ release: release(url), cacheFolder: cache })).rejects.toMatchObject({
      reason: 'download',
      lines: ['wishem: the download of Electron 45.7.0 failed: the server gave the status 404'],
    })
    expect(await readdir(cache)).toEqual([])
  })

  it('gives the cause of a fetch that fails', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() =>
      Promise.reject(new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND github.com') })),
    )
    await expect(
      getRelease({ release: release('https://github.com/x'), cacheFolder: cache, fetch }),
    ).rejects.toMatchObject({
      reason: 'download',
      lines: ['wishem: the download of Electron 45.7.0 failed: getaddrinfo ENOTFOUND github.com'],
    })
  })

  it('reads a file: URL with the same check', async () => {
    const source = join(folder, 'source.zip')
    await writeFile(source, BYTES)
    await getRelease({ release: release(pathToFileURL(source).href), cacheFolder: cache })
    expect(await readFile(cached())).toEqual(BYTES)

    await rm(cached())
    await writeFile(source, 'other')
    await expect(
      getRelease({ release: release(pathToFileURL(source).href), cacheFolder: cache }),
    ).rejects.toMatchObject({ reason: 'download' })
    expect(await readdir(cache)).toEqual([])
  })
})

describe('ELECTRON_RELEASE', () => {
  it('pins the release', () => {
    expect(ELECTRON_RELEASE).toEqual({
      version: '45.7.0',
      fileName: 'electron-v45.7.0-win32-x64.zip',
      url: 'https://github.com/electron/electron/releases/download/v45.7.0/electron-v45.7.0-win32-x64.zip',
      sha256: '911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82',
    })
  })
})

describe('electronCacheFolder', () => {
  it('takes WISHEM_ELECTRON_CACHE', () => {
    expect(electronCacheFolder({ WISHEM_ELECTRON_CACHE: '/tmp/cache-a' }, 'linux', '/home/a')).toBe('/tmp/cache-a')
  })

  it('refuses a relative WISHEM_ELECTRON_CACHE', () => {
    expect(() => electronCacheFolder({ WISHEM_ELECTRON_CACHE: 'cache' }, 'linux', '/home/a')).toThrow(
      expect.objectContaining({
        reason: 'download',
        lines: ['wishem: WISHEM_ELECTRON_CACHE must be an absolute path'],
      }),
    )
  })

  it('takes LOCALAPPDATA on Windows', () => {
    const env = { LOCALAPPDATA: 'C:\\Users\\a\\AppData\\Local', XDG_CACHE_HOME: '/x' }
    expect(electronCacheFolder(env, 'win32', 'C:\\Users\\a')).toBe('C:\\Users\\a\\AppData\\Local\\wishem\\electron')
  })

  it('takes the local folder of the home on Windows with no LOCALAPPDATA', () => {
    expect(electronCacheFolder({}, 'win32', 'C:\\Users\\a')).toBe('C:\\Users\\a\\AppData\\Local\\wishem\\electron')
  })

  it('takes XDG_CACHE_HOME', () => {
    expect(electronCacheFolder({ XDG_CACHE_HOME: '/x' }, 'linux', '/home/a')).toBe('/x/wishem/electron')
  })

  it('takes the home with no value, an empty value, or a relative XDG_CACHE_HOME', () => {
    for (const env of [{}, { XDG_CACHE_HOME: '', WISHEM_ELECTRON_CACHE: '' }, { XDG_CACHE_HOME: 'x' }]) {
      expect(electronCacheFolder(env, 'linux', '/home/a')).toBe('/home/a/.cache/wishem/electron')
    }
  })
})

describe('releaseFromEnv', () => {
  it('gives nothing with no variable', () => {
    expect(releaseFromEnv({})).toBeUndefined()
    expect(releaseFromEnv({ WISHEM_TEST_ELECTRON_RELEASE: '' })).toBeUndefined()
  })

  it('reads the file that the variable names', async () => {
    const file = join(folder, 'release.json')
    await writeFile(file, JSON.stringify(release('file:///x.zip')))
    expect(releaseFromEnv({ WISHEM_TEST_ELECTRON_RELEASE: file })).toEqual(release('file:///x.zip'))
  })
})
