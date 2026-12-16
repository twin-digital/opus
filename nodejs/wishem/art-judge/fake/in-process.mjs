// Preload for the CLI tests (`--import`). A spawn of the program `wishem-fake-claude-in-process` starts no
// process: the fake answers the call in this process.
import childProcess from 'node:child_process'
import { EventEmitter } from 'node:events'
import { syncBuiltinESMExports } from 'node:module'
import { respond } from './respond.mjs'

const PROGRAM = 'wishem-fake-claude-in-process'
const spawn = childProcess.spawn

childProcess.spawn = (program, args, options) => {
  if (program !== PROGRAM) {
    return spawn(program, args, options)
  }
  const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter() })
  setImmediate(() => {
    let result
    try {
      result = respond(args, { cwd: options.cwd, env: process.env })
    } catch (error) {
      result = { code: 1, stdout: '', stderr: String(error.stack ?? error) }
    }
    child.stdout.emit('data', Buffer.from(result.stdout))
    child.stderr.emit('data', Buffer.from(result.stderr))
    child.emit('close', result.code, null)
  })
  return child
}
syncBuiltinESMExports()
