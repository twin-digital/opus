// A program of the bridge tests. It starts a bridge to a child that blocks its main thread, and prints the child PID.
import { fileURLToPath } from 'node:url'
import { startBridge } from '../../../dist/script-host/call-sync.js'
import { scriptProcessOptions } from '../../../dist/script-process.js'

const fixtures = fileURLToPath(new URL('./', import.meta.url))
const { execArgv, env } = scriptProcessOptions(fixtures, { link: false })
const bridge = startBridge({ modulePath: `${fixtures}echo-child.mjs`, execArgv, env })
bridge.onMessage((message) => {
  if (message.type === 'ready') {
    bridge.post({ op: 'block' })
    console.log(`CHILD ${message.pid}`)
  }
})
