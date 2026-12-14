// The start of the product process of the game window.
import { pathToFileURL } from 'node:url'

const [runFile] = process.argv.splice(2, 1)
// With no listener yet, `run.mjs` has started nothing, so the process ends as at a SIGTERM.
const stop = () => process.emit('SIGTERM') || process.exit(0)
process.on('message', stop)
process.on('disconnect', stop)
await import(pathToFileURL(runFile).href)
