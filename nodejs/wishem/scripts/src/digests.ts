/// <reference types="node" />
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { errorText } from './error-text.js'
import { GENERATED_SUFFIX, SIDECAR_SUFFIX, TEST_SUFFIX } from './suffixes.js'
import { ScriptError } from './types.js'

const sha256 = (...parts: (string | Buffer)[]): string => {
  const hash = createHash('sha256')
  for (const part of parts) {
    hash.update(part)
  }
  return hash.digest('hex')
}

export interface ScriptDigests {
  readonly digests: Readonly<Record<string, string>>
  readonly digest: string
}

/** Reads and hashes the files of the folder. Imports nothing. */
export const readScriptDigests = async (folder: string): Promise<ScriptDigests> => {
  let names: string[]
  try {
    names = (await readdir(folder, { withFileTypes: true })).filter((entry) => entry.isFile()).map(({ name }) => name)
  } catch (error) {
    throw new ScriptError(`${folder}: the folder of the scripts cannot be read: ${errorText(error)}`)
  }
  names.sort()
  const scripts = names
    .filter((file) => file.endsWith(SIDECAR_SUFFIX))
    .map((file) => file.slice(0, -SIDECAR_SUFFIX.length))
  const own = new Set(scripts.flatMap((name) => [`${name}${SIDECAR_SUFFIX}`, `${name}.ts`]))
  const helpers = names.filter(
    (file) => !own.has(file) && !file.endsWith(GENERATED_SUFFIX) && !file.endsWith(TEST_SUFFIX),
  )

  const contents = new Map<string, Buffer>()
  /** Gives undefined for a helper file that is gone: an editor removes its temporary files. */
  const read = async (file: string): Promise<Buffer | undefined> => {
    let content = contents.get(file)
    if (content === undefined) {
      try {
        content = await readFile(join(folder, file))
      } catch (error) {
        if (helpers.includes(file) && (error as NodeJS.ErrnoException).code === 'ENOENT') {
          return undefined
        }
        throw new ScriptError(`${file}: the file cannot be read: ${errorText(error)}`)
      }
      contents.set(file, content)
    }
    return content
  }

  const digests: Record<string, string> = {}
  for (const name of scripts) {
    const files = [
      ...[`${name}.ts`, `${name}${SIDECAR_SUFFIX}`].filter((file) => names.includes(file)),
      ...helpers,
    ].sort()
    const parts: (string | Buffer)[] = []
    for (const file of files) {
      const content = await read(file)
      if (content === undefined) {
        continue
      }
      parts.push(sha256(file, '\0', content), '\n')
    }
    digests[name] = sha256(...parts)
  }
  const digest = sha256(...Object.entries(digests).map(([name, value]) => `${name}:${value}\n`))
  return { digests, digest }
}
