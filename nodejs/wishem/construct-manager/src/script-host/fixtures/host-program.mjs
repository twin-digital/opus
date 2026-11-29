// A program of the host tests. It starts a script host for the folder `argv[2]` and prints the script process ID.
// With the mode `hang` it then calls a handler that does not end, and prints `CALLING` before the call. The handler `hold` prints `HANDLING` when it starts.
import { startScriptHost } from '../../../dist/script-host/host.js'

const [folder, mode, component, modelJson] = process.argv.slice(2)
const host = await startScriptHost({ folder, onLine: () => undefined, callTimeoutMs: 120_000 })
console.log(`PID ${host.pid}`)
if (mode === 'hang') {
  const context = { read: () => ({ store: JSON.parse(modelJson) }) }
  const started = host.update.apply(
    host.update.initial,
    { seq: 1, source: 'p', type: 'update/start', payload: null },
    context,
  )
  console.log('CALLING')
  host.update.apply(
    started,
    { seq: 2, source: 'p', type: 'update/send', payload: { component, name: 'hold' } },
    context,
  )
}
setInterval(() => undefined, 1000)
