import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SRC = path.dirname(fileURLToPath(import.meta.url))
const IMPORT = /(?:from|import)\s+['"]([^'"]+)['"]/g

/** Each module that `entry` imports through relative paths, with the specifiers of each. */
const walk = async (entry: string) => {
  const seen = new Map<string, string[]>()
  const visit = async (file: string): Promise<void> => {
    if (seen.has(file)) {
      return
    }
    const text = await readFile(file, 'utf8')
    const specifiers = [...text.matchAll(IMPORT)].map((match) => match[1] as string)
    seen.set(file, specifiers)
    for (const specifier of specifiers.filter((value) => value.startsWith('.'))) {
      await visit(path.join(path.dirname(file), specifier.replace(/\.js$/, '.ts')))
    }
  }
  await visit(path.join(SRC, entry))
  return seen
}

describe('the modules of the bytes handler', () => {
  it.each(['bytes-handler.ts', 'content-hash.ts'])('%s imports image-size through no module', async (entry) => {
    const modules = await walk(entry)
    const imports = [...modules.values()].flat()

    expect(imports.some((specifier) => specifier.startsWith('image-size'))).toBe(false)
    expect([...modules.keys()].some((file) => file.endsWith('describe-bytes.ts'))).toBe(false)
  })
})
