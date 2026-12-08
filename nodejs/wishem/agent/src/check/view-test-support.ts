import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { startCheck } from './check-program.js'
import type { CodeCheck, CodeRequest } from './problems.js'

export const VIEW_FOLDER = '/virtual/project/views'
export const COUNT = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
export const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'

export const countDefinition = {
  id: COUNT,
  label: 'Count',
  fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }],
} as ComponentTypeDefinition

export const COUNT_SIDECAR = JSON.stringify({ kind: 'react', componentType: COUNT, props: { count: COUNT_FIELD } })

export const viewRequest = (code: string, extra: Partial<CodeRequest> = {}): CodeRequest => ({
  kind: 'view',
  name: 'Count',
  code,
  sidecar: COUNT_SIDECAR,
  definitions: [countDefinition],
  folder: VIEW_FOLDER,
  root: VIEW_FOLDER,
  others: [],
  ...extra,
})

/**
 * Runs a check and answers each need with the given files, or `null`.
 */
export const checkView = (
  code: string,
  files: Record<string, string | true | null> = {},
  extra: Partial<CodeRequest> = {},
): CodeCheck => {
  const running = startCheck(viewRequest(code, extra))
  for (let round = 0; round < 20; round++) {
    const needs = running.needs()
    if (needs.length === 0) {
      break
    }
    running.give(Object.fromEntries(needs.map((path) => [path, path in files ? files[path] : null])))
  }
  return running.run()
}

/**
 * Runs a check and answers each need with the file below `root` on the disk, or `null`.
 */
export const checkViewOnDisk = async (request: CodeRequest): Promise<CodeCheck> => {
  const running = startCheck(request)
  for (let round = 0; round < 20; round++) {
    const needs = running.needs()
    if (needs.length === 0) {
      break
    }
    const entries = await Promise.all(
      needs.map(async (path) => {
        try {
          return [path, await readFile(join(request.root, path), 'utf8')] as const
        } catch {
          return [path, null] as const
        }
      }),
    )
    running.give(Object.fromEntries(entries))
  }
  return running.run()
}

/**
 * The imports and the Props type of a view of `Count`; `wishem` is the declaration of the prop `wishem`.
 */
export const countHead = (wishem = 'wishem: ViewTools<Values>'): string =>
  "import type { ViewTools } from '@thrashplay/wishem-renderer-react'\n" +
  "import type { Values } from './Count.view.gen.ts'\n" +
  `interface P { count: number | undefined; ${wishem} }\n`
