// Test preload: another server takes the port of the page at its first bind.
import { Server as HttpServer } from 'node:http'
import net from 'node:net'

type Listen = (this: net.Server, ...args: unknown[]) => net.Server

const listen = Reflect.get(net.Server.prototype, 'listen') as Listen
let taken = false

Object.assign(net.Server.prototype, {
  listen(this: net.Server, ...args: unknown[]) {
    const [port, host] = args
    if (!taken && this instanceof HttpServer && typeof port === 'number' && port > 0 && host === '127.0.0.1') {
      taken = true
      listen.call(net.createServer(), port, host)
      process.stderr.write(`wishem: test: the port ${String(port)} is taken\n`)
    }
    return listen.apply(this, args)
  },
})
