import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { validateModel } from '@thrashplay/wishem-core'

/**
 * Reads and validates a model folder in one synchronous step.
 */
export const readFolderSync = (folder: string) => {
  const names = readdirSync(path.join(folder, 'definitions'))
    .filter((name) => name.endsWith('.json'))
    .sort()
  const state = JSON.parse(readFileSync(path.join(folder, 'state.json'), 'utf8')) as {
    entities?: unknown
    assets?: unknown
  }
  return validateModel({
    definitions: names.map(
      (name) => JSON.parse(readFileSync(path.join(folder, 'definitions', name), 'utf8')) as unknown,
    ),
    entities: state.entities,
    ...(state.assets === undefined ? {} : { assets: state.assets }),
  })
}
