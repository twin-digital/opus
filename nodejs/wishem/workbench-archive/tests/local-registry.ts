// A package registry on 127.0.0.1 for the tests. It serves the folders of the fixtures as packed packages.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import { join, relative } from 'node:path'
import { gzipSync } from 'node:zlib'

const HOST = '127.0.0.1'
const OLD_TIME = '2020-01-01T00:00:00.000Z'

export interface Registry {
  /**
   * The address with a final slash, for example `http://127.0.0.1:4873/`.
   */
  readonly url: string
  /**
   * The port. A paused and resumed registry keeps it.
   */
  readonly port: number
  /**
   * The path of each request, in the order of arrival.
   */
  readonly requests: string[]
  /**
   * Serves one more fixture folder. A folder with an existing name gives one more version.
   */
  add(folder: string): void
  /**
   * Closes the port and each connection. The documents stay.
   */
  pause(): Promise<void>
  /**
   * Listens on the port again.
   */
  resume(): Promise<void>
  /**
   * Closes the port for good.
   */
  close(): Promise<void>
}

interface Fixture {
  name: string
  version: string
  manifest: Record<string, unknown>
  tarball: Buffer
  fresh: boolean
  /**
   * The sum of the file sizes, or undefined for a manifest with `"noSize": true`.
   */
  unpackedSize: number | undefined
}

const header = (name: string, size: number): Buffer => {
  const block = Buffer.alloc(512)
  block.write(name, 0, 100)
  block.write('0000644\0', 100)
  block.write('0000000\0', 108)
  block.write('0000000\0', 116)
  block.write(`${size.toString(8).padStart(11, '0')}\0`, 124)
  block.write('00000000000\0', 136)
  block.write('        ', 148)
  block.write('0', 156)
  block.write('ustar\0', 257)
  block.write('00', 263)
  const sum = block.reduce((total, byte) => total + byte, 0)
  block.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148)
  return block
}

const files = (folder: string, base = folder): string[] =>
  readdirSync(folder, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((entry) =>
      entry.isDirectory() ? files(join(folder, entry.name), base) : [relative(base, join(folder, entry.name))],
    )

/**
 * Packs a folder as an npm tarball: ustar entries under `package/`, gzip. It runs no process.
 */
const pack = (folder: string): Buffer => {
  const parts: Buffer[] = []
  for (const file of files(folder)) {
    const bytes = readFileSync(join(folder, file))
    parts.push(header(`package/${file}`, bytes.length), bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512))
  }
  parts.push(Buffer.alloc(1024))
  return gzipSync(Buffer.concat(parts))
}

const readFixture = (folder: string): Fixture => {
  const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as Record<string, unknown>
  return {
    name: String(manifest.name),
    version: String(manifest.version),
    manifest,
    tarball: pack(folder),
    fresh: manifest.fresh === true,
    unpackedSize:
      manifest.noSize === true ?
        undefined
      : files(folder).reduce((total, file) => total + readFileSync(join(folder, file)).length, 0),
  }
}

const compare = (a: string, b: string): number => {
  const left = a.split('.').map(Number)
  const right = b.split('.').map(Number)
  for (let index = 0; index < 3; index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0)
    if (difference !== 0) {
      return difference
    }
  }
  return 0
}

const unscoped = (name: string) => name.slice(name.lastIndexOf('/') + 1)

/**
 * Starts a registry that serves the fixture folders on 127.0.0.1. Each folder holds a `package.json` and the files
 * of the package. `"fresh": true` in the manifest gives the version the publish time of the request, so the
 * minimum release age refuses it. `dist.unpackedSize` is the sum of the file sizes of the folder, and `"noSize": true`
 * leaves it out. Each other version has the time 2020-01-01.
 */
export const startRegistry = async (folders: readonly string[], options: { port?: number } = {}): Promise<Registry> => {
  const fixtures: Fixture[] = folders.map(readFixture)
  const requests: string[] = []
  let port = options.port ?? 0
  let server: Server | undefined

  const base = () => `http://${HOST}:${String(port)}`

  const document = (name: string) => {
    const versions = fixtures.filter((fixture) => fixture.name === name).sort((a, b) => compare(a.version, b.version))
    if (versions.length === 0) {
      return undefined
    }
    const now = new Date().toISOString()
    return {
      name,
      'dist-tags': { latest: versions[versions.length - 1].version },
      versions: Object.fromEntries(
        versions.map((fixture) => [
          fixture.version,
          {
            ...fixture.manifest,
            dist: {
              tarball: `${base()}/${name}/-/${unscoped(name)}-${fixture.version}.tgz`,
              integrity: `sha512-${createHash('sha512').update(fixture.tarball).digest('base64')}`,
              shasum: createHash('sha1').update(fixture.tarball).digest('hex'),
              ...(fixture.unpackedSize === undefined ? {} : { unpackedSize: fixture.unpackedSize }),
            },
          },
        ]),
      ),
      time: Object.fromEntries(versions.map((fixture) => [fixture.version, fixture.fresh ? now : OLD_TIME])),
    }
  }

  const answer = (request: IncomingMessage, response: ServerResponse) => {
    const path = request.url ?? '/'
    requests.push(path)
    const decoded = decodeURIComponent(path.split('?')[0]).slice(1)
    const tarball = /^(.+)\/-\/(.+)\.tgz$/.exec(decoded)
    if (request.method === 'GET' && tarball !== null) {
      const found = fixtures.find(
        (fixture) => fixture.name === tarball[1] && `${unscoped(fixture.name)}-${fixture.version}` === tarball[2],
      )
      if (found !== undefined) {
        response.writeHead(200, { 'content-type': 'application/octet-stream' }).end(found.tarball)
        return
      }
    }
    const found = request.method === 'GET' && tarball === null ? document(decoded) : undefined
    if (found === undefined) {
      response.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"Not found"}')
      return
    }
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(found))
  }

  const listen = async () => {
    const next = createServer(answer)
    await new Promise<void>((resolve, reject) => {
      next.once('error', reject)
      next.listen(port, HOST, resolve)
    })
    const address = next.address()
    if (address === null || typeof address === 'string') {
      throw new Error('the registry has no port')
    }
    port = address.port
    server = next
  }

  const pause = async () => {
    const current = server
    server = undefined
    if (current === undefined) {
      return
    }
    current.closeAllConnections()
    await new Promise<void>((resolve) => {
      current.close(() => {
        resolve()
      })
    })
  }

  await listen()
  return {
    get url() {
      return `${base()}/`
    },
    get port() {
      return port
    },
    requests,
    add: (folder) => {
      fixtures.push(readFixture(folder))
    },
    pause,
    resume: listen,
    close: pause,
  }
}

if (import.meta.main) {
  const registry = await startRegistry(process.argv.slice(2))
  console.log(`registry at ${registry.url}`)
  process.on('SIGTERM', () => {
    void registry.close().then(() => process.exit(0))
  })
}
