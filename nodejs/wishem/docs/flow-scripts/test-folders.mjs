// The folders of a test. The process removes them when it exits, also when a test fails.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

const made = []
process.on('exit', () => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

/** Makes a new folder in `parent` with a name that starts with `prefix`. A relative `parent` gives a relative path. */
export const testFolder = (prefix, parent = '.superpowers') => {
  mkdirSync(parent, { recursive: true })
  const dir = mkdtempSync(join(parent, prefix))
  made.push(resolve(dir))
  return dir
}
