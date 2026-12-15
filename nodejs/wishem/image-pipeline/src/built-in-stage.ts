/// <reference types="node" />
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isCodeFileName, type ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { parseScriptSidecar, type ScriptSidecar } from '@thrashplay/wishem-scripts'

export interface BuiltInStage {
  readonly definition: ComponentTypeDefinition
  readonly script: { readonly code: string; readonly sidecar: ScriptSidecar }
  readonly view?: {
    readonly code: string
    readonly sidecar: unknown
    /**
     * The files of the view folder that the view code imports by a relative path, by their names. No view is one.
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

const viewOf = async (folder: string, name: string): Promise<BuiltInStage['view']> => {
  const files = (await readdir(folder)).filter((file) => isCodeFileName('views', file)).sort()
  if (!files.includes(`${name}${SIDECAR_SUFFIX}`)) {
    return undefined
  }
  const read = (file: string) => readFile(join(folder, file), 'utf8')
  const views = files
    .filter((file) => file.endsWith(SIDECAR_SUFFIX))
    .map((file) => file.slice(0, -SIDECAR_SUFFIX.length))
  const code = await read(`${name}.tsx`)
  const imported = importedFiles(code)
  const helpers = files.filter((file) => imported.has(file) && !views.some((view) => file === `${view}.tsx`))
  return {
    code,
    sidecar: JSON.parse(await read(`${name}${SIDECAR_SUFFIX}`)) as unknown,
    helpers: Object.fromEntries(await Promise.all(helpers.map(async (file) => [file, await read(file)] as const))),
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
  return {
    definition,
    script: { code: await read(`${label}.ts`), sidecar },
    ...(view === undefined ? {} : { view }),
  }
}
