import { TASKS_ID, PRODUCT_ASSET_FILES_ID, type AssetFilesPart, type Id, type Model } from '@thrashplay/wishem-core'
import {
  builtInDefinitions,
  readPipeline,
  stageTypesOf,
  type PipelineState,
  type PipelineView,
  type StageType,
} from '@thrashplay/wishem-image-pipeline'
import type { PortReader } from '@thrashplay/wishem-renderer-react'
import { UPDATE_ID } from '@thrashplay/wishem-update/names'
import { use, useMemo } from 'react'
import { stageFiles } from '../views.js'
import { PagePartsContext } from './page-parts.js'
import { usePart } from './use-part.js'

const CODE_PART = 'code'
const SCRIPTS_PREFIX = 'scripts/'
const BUILT_IN_IDS = new Set<Id>(builtInDefinitions.map(({ id }) => id))
const NO_PORT: PortReader = { read: () => ({}), subscribe: () => () => undefined }

const usePagePort = (): PortReader => use(PagePartsContext) ?? NO_PORT

/**
 * The stage types that the workbench process has: those of Wishem, then those of the scripts of the part `code`.
 */
export const stageTypesOfParts = (
  code: Readonly<Record<string, string>> | undefined,
  definitions: Model['definitions'] = [],
): readonly StageType[] => {
  const files = Object.fromEntries(
    Object.entries(code ?? {}).flatMap(([path, text]) =>
      path.startsWith(SCRIPTS_PREFIX) ? [[path.slice(SCRIPTS_PREFIX.length), text]] : [],
    ),
  )
  return [
    ...stageTypesOf(stageFiles, definitions, true),
    ...stageTypesOf(files, definitions, false).filter(({ componentType }) => !BUILT_IN_IDS.has(componentType)),
  ]
}

/**
 * `stageTypesOfParts` of the parts of the page.
 */
export const useStageTypes = (): readonly StageType[] => {
  const port = usePagePort()
  const code = usePart(port, CODE_PART) as Readonly<Record<string, string>> | undefined
  const definitions = (usePart(port, 'store') as Model | undefined)?.definitions
  return useMemo(() => stageTypesOfParts(code, definitions), [code, definitions])
}

/**
 * The state that the actions of the pipeline use, from the parts of the page, or no value.
 */
export const usePipelineState = (): PipelineState | undefined => {
  const port = usePagePort()
  const product = usePart(port, 'product') as Model | undefined
  const workbench = usePart(port, 'store') as Model | undefined
  const tasks = usePart(port, TASKS_ID)
  const digest = (usePart(port, UPDATE_ID) as { readonly digest: string } | undefined)?.digest ?? ''
  const files = usePart(port, PRODUCT_ASSET_FILES_ID) as AssetFilesPart | undefined
  const stageTypes = useStageTypes()
  return useMemo(
    () =>
      product === undefined || workbench === undefined ?
        undefined
      : { product, workbench, tasks, digest, files: files ?? {}, stageTypes },
    [product, workbench, tasks, digest, files, stageTypes],
  )
}

/**
 * The pipeline of an image asset from the parts of the page, or no value.
 */
export const usePipeline = (asset: Id | undefined): PipelineView | undefined => {
  const state = usePipelineState()
  return useMemo(
    () => (asset === undefined || state === undefined ? undefined : readPipeline(state, asset)),
    [asset, state],
  )
}
