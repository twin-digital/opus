import { createServer, type Server } from 'node:net'

/**
 * The variable that gives the ports of a run to each process of the run.
 */
const VARIABLE = 'WISHEM_E2E_PORTS'
// The blocks are below the range from which the system selects a port.
const FIRST_PORT = 20_000
const BLOCK_SIZE = 100
const BLOCKS = 100

/**
 * Listens on a port of loopback. Gives `undefined` when the port is in use.
 */
const listen = (port: number) =>
  new Promise<Server | undefined>((resolve, reject) => {
    const server = createServer((socket) => socket.destroy())
    server.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') {
        resolve(undefined)
      } else {
        reject(error)
      }
    })
    server.listen(port, '127.0.0.1', () => {
      resolve(server.unref())
    })
  })

const close = (server: Server) => new Promise((resolve) => server.close(resolve))

const isFree = async (port: number) => {
  const server = await listen(port)
  if (server) {
    await close(server)
  }
  return server !== undefined
}

/**
 * Takes a block of ports until this process ends. Gives the free ports of the block.
 */
const takeBlock = async (count: number): Promise<number[]> => {
  for (let block = 0; block < BLOCKS; block++) {
    const base = FIRST_PORT + block * BLOCK_SIZE
    // A listener on the first port holds the block. No other run can take it.
    const holder = await listen(base)
    if (!holder) {
      continue
    }
    const ports = Array.from({ length: count }, (_, index) => base + 1 + index)
    if ((await Promise.all(ports.map(isFree))).every(Boolean)) {
      return ports
    }
    await close(holder)
  }
  throw new Error('no block of ports is free')
}

/**
 * Gives one port for each name. Runs at the same time get different ports.
 *
 * The first process of a run takes the ports and writes them to `WISHEM_E2E_PORTS`. Each child process of that process
 * reads the same ports.
 *
 * ```ts
 * const { page, hub } = await runPorts(['page', 'hub'])
 * ```
 */
export const runPorts = async <Name extends string>(names: readonly Name[]): Promise<Record<Name, number>> => {
  if (names.length >= BLOCK_SIZE) {
    throw new Error(`a run has at most ${String(BLOCK_SIZE - 1)} ports`)
  }
  const given = process.env[VARIABLE]
  if (given !== undefined) {
    const found = JSON.parse(given) as Partial<Record<Name, number>>
    const missing = names.filter((name) => found[name] === undefined)
    if (missing.length > 0) {
      throw new Error(`${VARIABLE} has no port for: ${missing.join(', ')}`)
    }
    return found as Record<Name, number>
  }
  const ports = await takeBlock(names.length)
  const named = Object.fromEntries(names.map((name, index) => [name, ports[index]])) as Record<Name, number>
  process.env[VARIABLE] = JSON.stringify(named)
  return named
}
