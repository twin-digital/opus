/// <reference types="node" />
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isCodeFileName, type ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { parseScriptSidecar, type ScriptSidecar } from '@thrashplay/wishem-scripts'

export interface BuiltInStage {
  readonly definition: ComponentTypeDefinition
  readonly script: {
    readonly code: string
    readonly sidecar: ScriptSidecar
    /**
     * The files of the stages folder that the script code imports by a relative path, also through another helper,
     * by their names. A script of a stage type is not one.
     */
    readonly helpers: Readonly<Record<string, string>>
  }
  readonly view?: {
    readonly code: string
    readonly sidecar: unknown
    /**
     * The files of the view folder that the view code imports by a relative path, also through another helper, by their
     * names. A view is not one.
     */
    readonly helpers: Readonly<Record<string, string>>
  }
}

const SIDECAR_SUFFIX = '.view.json'

const RELATIVE_IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*['"]\.\/([^'"]+)['"]/g

/**
 * The file names that each relative import of the code can name in its folder.
 */
const importedFiles = (code: string): ReadonlySet<string> =>
  new Set(
    Array.from(code.matchAll(RELATIVE_IMPORT)).flatMap(([, path]) => {
      const base = path.replace(/\.js$/, '')
      return [path, `${base}.ts`, `${base}.tsx`]
    }),
  )

/**
 * The files of `candidates` that `code` imports by a relative path, also through another of these files, by their names.
 */
const helpersOf = async (
  folder: string,
  code: string,
  candidates: readonly string[],
): Promise<Record<string, string>> => {
  const found = new Map<string, string>()
  const pending = [code]
  for (let text = pending.shift(); text !== undefined; text = pending.shift()) {
    const imported = importedFiles(text)
    for (const file of candidates.filter((entry) => imported.has(entry) && !found.has(entry))) {
      const content = await readFile(join(folder, file), 'utf8')
      found.set(file, content)
      pending.push(content)
    }
  }
  return Object.fromEntries(found)
}

const viewOf = async (folder: string, name: string): Promise<BuiltInStage['view']> => {
  const files = (await readdir(folder)).filter((file) => isCodeFileName('views', file)).sort()
  if (!files.includes(`${name}${SIDECAR_SUFFIX}`)) {
    return undefined
  }
  const views = files
    .filter((file) => file.endsWith(SIDECAR_SUFFIX))
    .map((file) => file.slice(0, -SIDECAR_SUFFIX.length))
  const code = await readFile(join(folder, `${name}.tsx`), 'utf8')
  return {
    code,
    sidecar: JSON.parse(await readFile(join(folder, `${name}${SIDECAR_SUFFIX}`), 'utf8')) as unknown,
    helpers: await helpersOf(
      folder,
      code,
      files.filter((file) => !views.some((view) => file === `${view}.tsx`)),
    ),
  }
}

/**
 * The stage type of the label in a stages folder. No value when no definition has the label, or when its script
 * sidecar has no key `stage`.
 */
export const readStageFrom = async (
  folder: string,
  definitions: readonly ComponentTypeDefinition[],
  label: string,
): Promise<BuiltInStage | undefined> => {
  const definition = definitions.find((entry) => entry.label === label)
  if (definition === undefined) {
    return undefined
  }
  const read = (file: string) => readFile(join(folder, file), 'utf8')
  const sidecarFile = `${label}.script.json`
  const sidecar = parseScriptSidecar(sidecarFile, JSON.parse(await read(sidecarFile)))
  if (sidecar.stage === undefined) {
    return undefined
  }
  const view = await viewOf(join(folder, 'views'), label)
  const files = (await readdir(folder)).filter((file) => isCodeFileName('scripts', file)).sort()
  const stages = files
    .filter((file) => file.endsWith('.script.json'))
    .map((file) => file.slice(0, -'.script.json'.length))
  const code = await read(`${label}.ts`)
  return {
    definition,
    script: {
      code,
      sidecar,
      helpers: await helpersOf(
        folder,
        code,
        files.filter((file) => !stages.some((stage) => file === `${stage}.ts`)),
      ),
    },
    ...(view === undefined ? {} : { view }),
  }
}
