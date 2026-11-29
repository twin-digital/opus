// A child program of the bridge tests. It answers each call by its `op`.
import { readFileSync } from 'node:fs'

const send = (message) => process.send?.(message)
let ignoreClose = false

process.on('message', (message) => {
  switch (message.op) {
    case 'double':
      send({ id: message.id, value: message.value * 2 })
      break
    case 'read':
      try {
        readFileSync(message.path)
        send({ id: message.id, code: 'READ' })
      } catch (error) {
        send({ id: message.id, code: error.code })
      }
      break
    case 'permission':
      send({ id: message.id, value: process.permission?.has('fs.write') === false })
      break
    case 'silent':
      break
    case 'exit':
      process.exit(message.code)
      break
    case 'twice':
      send({ id: message.id, value: 'first' })
      setTimeout(() => send({ id: message.id, value: 'second' }), 100)
      break
    case 'unknown':
      setTimeout(() => send({ id: 987654, value: 'unknown' }), 100)
      send({ id: message.id, value: 'known' })
      break
    case 'late':
      setTimeout(() => send({ id: message.id, value: 'late' }), 600)
      break
    case 'delayed':
      setTimeout(() => send({ id: message.id, value: 'delayed' }), 1000)
      break
    case 'print-line':
      console.log('printed')
      console.error('printed to stderr')
      send({ type: 'line', text: 'sent' })
      setTimeout(() => send({ type: 'done' }), 300)
      break
    case 'ignore-close':
      ignoreClose = true
      break
    case 'line':
      send({ type: 'line', text: 'a line' })
      send({ id: message.id, value: 'after-line' })
      break
    case 'block':
      for (;;) {
        // Blocks the main thread.
      }
    default:
      if (message.type === 'ping') {
        send({ type: 'pong', value: message.value })
      }
      if (message.type === 'close' && !ignoreClose) {
        send({ type: 'closing' })
        process.exit(0)
      }
  }
})
send({ type: 'ready', pid: process.pid })
