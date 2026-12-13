// Spike #2299: runs run.mjs, and stops it when the Electron main process asks for it or ends.
import { pathToFileURL } from 'node:url'

const [runFile] = process.argv.splice(2, 1)
const stop = () => process.emit('SIGTERM')
process.on('message', stop)
process.on('disconnect', stop)
await import(pathToFileURL(runFile).href)
