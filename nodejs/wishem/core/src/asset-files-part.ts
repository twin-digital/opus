import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { Input, InputProblem, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { deepFreeze, isEqual } from './equality.js'
import { ModelError } from './errors.js'
import type { Id } from './model.js'

/**
 * The ID of the part of the asset files of the workbench.
 */
export const ASSET_FILES_ID = 'asset-files'

/**
 * The ID of the part of the asset files of the product.
 */
export const PRODUCT_ASSET_FILES_ID = 'product-asset-files'

/**
 * A frozen record from an asset ID to the paths of its asset files.
 */
export type AssetFilesPart = Readonly<Record<Id, readonly string[]>>

export interface SetAssetFilesPayload {
  paths: AssetFilesPart
}

const ASSET_PATH = /^assets\/[^./\\][^/\\]*$/
/**
 * Whether a path is `assets/<name>`, with no folder, no `\`, and no `.` at the start of `<name>`.
 */
export const isAssetFilePath = (path: string): boolean => ASSET_PATH.test(path)

const NO_PATHS: AssetFilesPart = deepFreeze({})

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const prototype = Object.getPrototypeOf(value) as unknown
  return prototype === Object.prototype || prototype === null
}

/**
 * The problems of the paths of a part. Each path of a problem starts with `paths`.
 */
export const assetFilesProblems = (paths: unknown): InputProblem[] => {
  if (!isPlainObject(paths)) {
    return [{ message: 'The paths are not an object', path: ['paths'] }]
  }
  const problems: InputProblem[] = []
  for (const [asset, list] of Object.entries(paths)) {
    if (asset === '') {
      problems.push({ message: 'An asset ID is empty', path: ['paths', asset] })
    }
    if (!Array.isArray(list) || list.length === 0) {
      problems.push({ message: `The asset "${asset}" has no list of one path or more`, path: ['paths', asset] })
      continue
    }
    const seen = new Set<string>()
    // `entries` also visits the holes of a list.
    for (const [index, item] of (list as unknown[]).entries()) {
      const path = ['paths', asset, index]
      if (typeof item !== 'string' || !isAssetFilePath(item)) {
        problems.push({ message: `An item of the asset "${asset}" is not a path "assets/<name>"`, path })
      } else if (seen.has(item)) {
        problems.push({ message: `The asset "${asset}" has the path "${item}" two times`, path })
      } else {
        seen.add(item)
      }
    }
  }
  return problems
}

/**
 * Gives `value` when it has no problem, else a part with no paths.
 */
export const readAssetFilesPart = (value: unknown): AssetFilesPart =>
  assetFilesProblems(value).length === 0 ? (value as AssetFilesPart) : NO_PATHS

const copyPaths = (paths: AssetFilesPart): AssetFilesPart =>
  deepFreeze(Object.fromEntries(Object.entries(paths).map(([asset, list]) => [asset, [...list]])))

/**
 * The type of the input that replaces the paths of a part.
 */
export const setAssetFilesType = (id: string): string => `${id}/set`

/**
 * Throws a `ModelError` when the first paths are not correct.
 */
export const createAssetFilesPart = (options: {
  id: string
  paths?: AssetFilesPart
}): ModelSubsystem<AssetFilesPart> => {
  const { id, paths = NO_PATHS } = options
  const type = setAssetFilesType(id)
  const found = assetFilesProblems(paths)
  if (found.length > 0) {
    throw new ModelError(
      found.map(({ message, path }) => ({ severity: 'error' as const, message, path: [...(path ?? [])] })),
    )
  }

  return {
    id,
    inputs: [type],
    initial: copyPaths(paths),
    apply: (part: AssetFilesPart, input: RecordedInput): AssetFilesPart => {
      if (input.type !== type) {
        throw new InputRefusedError([
          { message: `The part "${id}" does not apply the input type "${input.type}"`, path: ['type'] },
        ])
      }
      if (!isPlainObject(input.payload)) {
        throw new InputRefusedError([{ message: 'The payload is not an object', path: ['payload'] }])
      }
      const next = input.payload.paths
      const problems = assetFilesProblems(next)
      if (problems.length > 0) {
        throw new InputRefusedError(
          problems.map(({ message, path }) => ({ message, path: ['payload', ...(path ?? [])] })),
        )
      }
      return isEqual(part, next) ? part : copyPaths(next as AssetFilesPart)
    },
  }
}

/**
 * The functions that make the inputs of a part of the asset files.
 */
export const assetFilesInputs = (id: string) => ({
  set: (paths: AssetFilesPart): Input => ({ type: setAssetFilesType(id), payload: { paths } }),
})
