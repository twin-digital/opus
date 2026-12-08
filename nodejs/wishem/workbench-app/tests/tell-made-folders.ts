/**
 * A preload of Node.js: prints each folder that `mkdtemp` of `node:fs/promises` makes in the process.
 */
import fs from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'
import { MADE_LINE } from './made-line.ts'

const mkdtemp = fs.mkdtemp
Object.assign(fs, {
  mkdtemp: async (prefix: string) => {
    const folder = await mkdtemp(prefix)
    console.log(`${MADE_LINE}${folder}`)
    return folder
  },
})
syncBuiltinESMExports()
