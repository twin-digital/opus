// Test preload: a listen call waits for the first SIGINT or SIGTERM (or 10 s), so a signal comes before the link line.
import net from 'node:net'

const { prototype } = net.Server
const listen = Reflect.get(prototype, 'listen') as (this: net.Server, ...args: unknown[]) => net.Server

net.Server.prototype.listen = function (this: net.Server, ...args: unknown[]) {
  let released = false
  const release = () => {
    if (!released) {
      released = true
      listen.apply(this, args)
    }
  }
  process.once('SIGTERM', () => setTimeout(release, 100))
  process.once('SIGINT', () => setTimeout(release, 100))
  setTimeout(release, 10_000)
  return this
} as typeof net.Server.prototype.listen
