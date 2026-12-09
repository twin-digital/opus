import { Server } from 'node:net'
import { onTestFinished, vi } from 'vitest'

/**
 * Watches each server of this process that starts to listen after this call, until the test ends.
 *
 * `listened` gives the number of listen calls. `open` gives the servers that listen now.
 */
export const watchServers = () => {
  const listen = vi.spyOn(Server.prototype, 'listen')
  onTestFinished(() => {
    listen.mockRestore()
  })
  return {
    listened: () => listen.mock.contexts.length,
    open: () => (listen.mock.contexts as Server[]).filter((server) => server.listening),
  }
}
