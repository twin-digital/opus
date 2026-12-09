/**
 * A preload of Node.js: prints each folder that `mkdtemp` or `mkdtempSync` of `node:fs`, or `mkdtemp` of
 * `node:fs/promises`, makes in the process.
 */
import callbackFs from 'node:fs'
import fs from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'
import { MADE_LINE } from './made-line.ts'

const tell = (folder: string) => {
  console.log(`${MADE_LINE}${folder}`)
  return folder
}

const mkdtemp = fs.mkdtemp
Object.assign(fs, {
  mkdtemp: async (prefix: string) => tell(await mkdtemp(prefix)),
})

const mkdtempSync = callbackFs.mkdtempSync
const mkdtempWithCallback = callbackFs.mkdtemp
Object.assign(callbackFs, {
  mkdtempSync: (prefix: string) => tell(mkdtempSync(prefix)),
  mkdtemp: (prefix: string, done: (error: NodeJS.ErrnoException | null, folder: string) => void) => {
    mkdtempWithCallback(prefix, (error, folder) => {
      if (!error) {
        tell(folder)
      }
      done(error, folder)
    })
  },
})
syncBuiltinESMExports()
