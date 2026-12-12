import { createServer } from 'node:net'

// The fixed ports of nodejs/wishem/docs/flow/ports.md.
const TABLE_PORTS = [4173, 4747, 4748, 4749, 4750, 4751, 4760, 4770, 5173, 5174, 5175]
const TRIES = 20

export const isForbiddenPort = (port: number): boolean =>
  (port >= 4771 && port <= 4773) || (port >= 20000 && port <= 29999) || TABLE_PORTS.includes(port)

const listenOnFreePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address !== null ? address.port : 0
      server.close(() => {
        resolve(port)
      })
    })
  })

export interface FreePortOptions {
  listen?: () => Promise<number>
}

export const freePort = async ({ listen = listenOnFreePort }: FreePortOptions = {}): Promise<number> => {
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const port = await listen()
    if (!isForbiddenPort(port)) {
      return port
    }
  }
  throw new Error(`no free port after ${String(TRIES)} tries`)
}
