import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { stagesFolder } from '@thrashplay/wishem-image-pipeline/node'

const SIDECAR_END = '.script.json'
const BUILT_IN_JUDGES = ['Judge', 'Set judge']
const SCRIPT_FOLDERS = [
  ['product', 'scripts'],
  ['workbench', 'scripts'],
] as const
const CRITERIA_TEXTS = ['criteria.txt', 'WISHEM_JUDGE_CRITERIA']
const SQLITE = /\bnode:sqlite\b/

const hashOf = (text: string): string => createHash('sha256').update(text).digest('hex')

const read = (file: string): Promise<string | undefined> => readFile(file, 'utf8').catch(() => undefined)

/**
 * The content hashes of the sidecar and of the code file of each built-in judge: `<sidecar hash>:<code hash>`.
 */
const builtInPairs = async (): Promise<ReadonlySet<string>> => {
  const pairs = await Promise.all(
    BUILT_IN_JUDGES.map(async (name) => {
      const [sidecar, code] = await Promise.all([
        read(join(stagesFolder, `${name}${SIDECAR_END}`)),
        read(join(stagesFolder, `${name}.ts`)),
      ])
      return sidecar === undefined || code === undefined ? [] : [`${hashOf(sidecar)}:${hashOf(code)}`]
    }),
  )
  return new Set(pairs.flat())
}

const declaresModel = (text: string): boolean => {
  try {
    return (JSON.parse(text) as { model?: unknown }).model === true
  } catch {
    return false
  }
}

const readsCriteria = (text: string): boolean => SQLITE.test(text) || CRITERIA_TEXTS.some((word) => text.includes(word))

/**
 * The scripts of the copy that can reach the criteria: a sidecar with `model: true` that is not an unchanged built-in
 * judge, and a code file that imports `node:sqlite` or names `criteria.txt` or `WISHEM_JUDGE_CRITERIA`. Gives the
 * paths of the code files, relative to the copy, in order and once.
 */
export const scanScripts = async (copy: string): Promise<readonly string[]> => {
  const unchanged = await builtInPairs()
  const found = new Set<string>()
  for (const parts of SCRIPT_FOLDERS) {
    const folder = join(copy, ...parts)
    const names = await readdir(folder).catch(() => [] as string[])
    for (const name of names.sort()) {
      const mark = `${parts.join('/')}/`
      if (name.endsWith(SIDECAR_END)) {
        const base = name.slice(0, -SIDECAR_END.length)
        const sidecar = await read(join(folder, name))
        if (sidecar === undefined || !declaresModel(sidecar)) {
          continue
        }
        const code = await read(join(folder, `${base}.ts`))
        if (code === undefined || !unchanged.has(`${hashOf(sidecar)}:${hashOf(code)}`)) {
          found.add(`${mark}${base}.ts`)
        }
      } else if (/\.(ts|js|mjs)$/.test(name)) {
        const code = await read(join(folder, name))
        if (code !== undefined && readsCriteria(code)) {
          found.add(`${mark}${name}`)
        }
      }
    }
  }
  return [...found].sort()
}
