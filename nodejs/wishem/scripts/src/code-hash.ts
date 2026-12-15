import { isCodeFileName } from '@thrashplay/wishem-core'
import { codeMark } from './stored-wish.js'
import { SIDECAR_SUFFIX } from './suffixes.js'

/**
 * The code file names of a scripts folder, in the order of the names.
 */
export const scriptCodeNames = (names: readonly string[]): string[] =>
  names.filter((file) => isCodeFileName('scripts', file)).sort()

/**
 * The names of the scripts of a list of code file names: the sidecar names without the suffix.
 */
export const scriptNames = (names: readonly string[]): string[] =>
  names.filter((file) => file.endsWith(SIDECAR_SUFFIX)).map((file) => file.slice(0, -SIDECAR_SUFFIX.length))

/**
 * Gives the function that selects the files of one script: its code file, its sidecar, and each helper file of the
 * folder, in the order of the names.
 */
export const scriptFileSelection = (names: readonly string[]): ((script: string) => string[]) => {
  const code = scriptCodeNames(names)
  const own = new Set(scriptNames(code).flatMap((name) => [`${name}${SIDECAR_SUFFIX}`, `${name}.ts`]))
  const helpers = code.filter((file) => !own.has(file))
  return (script) => {
    const mine = [`${script}.ts`, `${script}${SIDECAR_SUFFIX}`].filter((file) => code.includes(file))
    return [...mine, ...helpers].sort()
  }
}

/**
 * The code hash of a script of a folder: the `codeMark` of the names and the texts of the files of the script.
 * `files` holds the text of each file of the folder by its name.
 */
export const codeHash = (files: Readonly<Record<string, string>>, script: string): string =>
  codeMark(JSON.stringify(scriptFileSelection(Object.keys(files))(script).map((file) => [file, files[file]])))
