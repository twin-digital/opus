import { createHash } from 'node:crypto'
import { createReadStream, readFileSync } from 'node:fs'
import { mkdir, open, rename, rm } from 'node:fs/promises'
import path from 'node:path'

export interface ElectronRelease {
  version: string
  fileName: string
  url: string
  sha256: string
}

/**
 * The pinned Electron release. The SHA-256 is the line of `SHASUMS256.txt` of the release.
 */
export const ELECTRON_RELEASE: ElectronRelease = {
  version: '45.7.0',
  fileName: 'electron-v45.7.0-win32-x64.zip',
  url: 'https://github.com/electron/electron/releases/download/v45.7.0/electron-v45.7.0-win32-x64.zip',
  sha256: '911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82',
}

export type ExportErrorReason = 'out' | 'build' | 'name' | 'download' | 'zip'

/**
 * A failure of an export. `lines` are the lines for the person.
 */
export class ExportError extends Error {
  readonly reason: ExportErrorReason
  readonly lines: readonly string[]

  constructor(reason: ExportErrorReason, lines: readonly string[]) {
    super(lines.join('\n'))
    this.name = 'ExportError'
    this.reason = reason
    this.lines = lines
  }
}

const GAP_LIMIT_MS = 60_000

/**
 * Gives the folder of the cache of Electron releases. `WISHEM_ELECTRON_CACHE` wins when it is not empty, and it must be
 * an absolute path. Else the folder is `%LOCALAPPDATA%\wishem\electron` on Windows, and
 * `$XDG_CACHE_HOME/wishem/electron` or `~/.cache/wishem/electron` in each other case.
 */
export const electronCacheFolder = (env: NodeJS.ProcessEnv, platform: NodeJS.Platform, home: string): string => {
  const flavor = platform === 'win32' ? path.win32 : path.posix
  const given = env.WISHEM_ELECTRON_CACHE
  if (given !== undefined && given !== '') {
    if (!flavor.isAbsolute(given)) {
      throw new ExportError('download', ['wishem: WISHEM_ELECTRON_CACHE must be an absolute path'])
    }
    return given
  }
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA
    const base = local !== undefined && local !== '' ? local : flavor.join(home, 'AppData', 'Local')
    return flavor.join(base, 'wishem', 'electron')
  }
  const xdg = env.XDG_CACHE_HOME
  const base = xdg !== undefined && flavor.isAbsolute(xdg) ? xdg : flavor.join(home, '.cache')
  return flavor.join(base, 'wishem', 'electron')
}

/**
 * Gives the release of the JSON file that `WISHEM_TEST_ELECTRON_RELEASE` names, or `undefined`. Only tests set it.
 */
export const releaseFromEnv = (env: NodeJS.ProcessEnv = process.env): ElectronRelease | undefined => {
  const file = env.WISHEM_TEST_ELECTRON_RELEASE
  if (file === undefined || file === '') {
    return undefined
  }
  return JSON.parse(readFileSync(file, 'utf8')) as ElectronRelease
}

const hashOfFile = async (file: string): Promise<string | undefined> => {
  const hash = createHash('sha256')
  try {
    for await (const chunk of createReadStream(file)) {
      hash.update(chunk as Buffer)
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined
    }
    throw error
  }
  return hash.digest('hex')
}

interface Transport {
  fetch: typeof fetch
  gapLimitMs: number
}

/**
 * Writes the bytes of `url` to `file` and gives their SHA-256.
 */
const download = async (url: string, file: string, { fetch, gapLimitMs }: Transport): Promise<string> => {
  const controller = new AbortController()
  const { signal } = controller
  const gap = setTimeout(() => {
    controller.abort(new Error(`no data for ${String(gapLimitMs / 1000)} seconds`))
  }, gapLimitMs)
  try {
    let body: AsyncIterable<Uint8Array>
    if (url.startsWith('file:')) {
      body = createReadStream(new URL(url), { signal })
    } else {
      const response = await fetch(url, { signal })
      if (!response.ok || response.body === null) {
        await response.body?.cancel()
        throw new Error(`the server gave the status ${String(response.status)}`)
      }
      body = response.body
    }
    const hash = createHash('sha256')
    const handle = await open(file, 'w')
    try {
      for await (const chunk of body) {
        gap.refresh()
        hash.update(chunk)
        await handle.writeFile(chunk)
      }
    } finally {
      await handle.close()
    }
    return hash.digest('hex')
  } catch (error) {
    throw signal.aborted ? signal.reason : error
  } finally {
    clearTimeout(gap)
  }
}

const messageOf = (error: unknown): string => {
  if (!(error instanceof Error)) {
    return String(error)
  }
  // `fetch` gives the reason in the cause of its error.
  const cause = error.cause as NodeJS.ErrnoException | undefined
  return [cause?.message, cause?.code].find((text) => text !== undefined && text !== '') ?? error.message
}

export interface GetReleaseOptions {
  release: ElectronRelease
  cacheFolder: string
  /**
   * Default: global `fetch`.
   */
  fetch?: typeof fetch | undefined
  /**
   * The longest time with no data. Only tests set it.
   */
  gapLimitMs?: number
}

/**
 * Gives the file of the release in the cache, and downloads it when the cache does not have it. A file with a different
 * SHA-256 does not stay in the cache.
 */
export const getRelease = async (options: GetReleaseOptions): Promise<string> => {
  const { release, cacheFolder, fetch = globalThis.fetch, gapLimitMs = GAP_LIMIT_MS } = options
  const file = path.join(cacheFolder, release.fileName)
  const partial = `${file}.${String(process.pid)}.partial`
  try {
    const cached = await hashOfFile(file)
    if (cached === release.sha256) {
      return file
    }
    if (cached !== undefined) {
      await rm(file, { force: true })
    }
    await mkdir(cacheFolder, { recursive: true })
    try {
      const actual = await download(release.url, partial, { fetch, gapLimitMs })
      if (actual !== release.sha256) {
        throw new ExportError('download', [
          `wishem: the Electron release has the SHA-256 ${actual}, not ${release.sha256}`,
        ])
      }
      await rename(partial, file)
    } finally {
      await rm(partial, { force: true })
    }
    return file
  } catch (error) {
    if (error instanceof ExportError) {
      throw error
    }
    throw new ExportError('download', [
      `wishem: the download of Electron ${release.version} failed: ${messageOf(error)}`,
    ])
  }
}
