// The image pipeline of the workbench: the definitions of the stage types of Wishem, the stage types, and the reconciler.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { newId } from '@thrashplay/wishem-agent/tools/new-id'
import { isWishId } from '@thrashplay/wishem-agent/wishes'
import { storeInputs, type ByteIndexPart, type CodePart, type Model } from '@thrashplay/wishem-core'
import { CODE_ID, PRODUCT_BYTES_ID, type StoredBytes } from '@thrashplay/wishem-host-nodejs'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import {
  attachPipelines,
  builtInDefinitions,
  RECONCILER_SOURCE,
  type StageType,
} from '@thrashplay/wishem-image-pipeline'
import { stagesFolder } from '@thrashplay/wishem-image-pipeline/node'
import { parseScriptSidecar, type ScriptSidecar } from '@thrashplay/wishem-scripts'

/**
 * The source of the input port of the page (`hub-client.ts`).
 */
export const PAGE_INPUT_ID = /^page-[0-9a-f]{16}-input$/
/**
 * The source of the input port of `call-tools.ts`.
 */
export const CALL_TOOLS_SOURCE = 'call-tools'

/**
 * True for the source of an action of a person: the page, a wish, and `call-tools.ts`.
 */
export const isPerson = (source: string): boolean =>
  PAGE_INPUT_ID.test(source) || isWishId(source) || source === CALL_TOOLS_SOURCE

const SIDECAR_SUFFIX = '.script.json'
const PREFIXES = { asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' } as const

/**
 * The sidecar of a text, or no value for a text that is not a correct sidecar.
 */
const sidecarOf = (file: string, text: string): ScriptSidecar | undefined => {
  try {
    return parseScriptSidecar(file, JSON.parse(text))
  } catch {
    return undefined
  }
}

const builtInSidecars = (): ScriptSidecar[] =>
  readdirSync(stagesFolder)
    .filter((file) => file.endsWith(SIDECAR_SUFFIX))
    .flatMap((file) => sidecarOf(file, readFileSync(join(stagesFolder, file), 'utf8')) ?? [])

/**
 * Gives the stage types of the workbench at each call: the stage types of Wishem, and those of the scripts of the part
 * `code`.
 */
const stageTypesOf = (hub: Pick<Port, 'read'>): (() => readonly StageType[]) => {
  const builtIn = builtInSidecars()
  let last: { code: unknown; definitions: unknown; types: readonly StageType[] } | undefined
  return () => {
    const joined = hub.read()
    const code = (joined[CODE_ID] ?? {}) as CodePart
    const { definitions } = joined.store as Model
    if (last?.code === code && last.definitions === definitions) {
      return last.types
    }
    const taken = new Set(builtIn.map(({ componentType }) => componentType))
    const own = Object.entries(code)
      .filter(([path]) => path.startsWith('scripts/') && path.endsWith(SIDECAR_SUFFIX))
      .flatMap(([path, text]) => sidecarOf(path, text) ?? [])
      .filter(({ componentType }) => !taken.has(componentType))
    const types = [...builtIn, ...own].flatMap(({ componentType, stage, props }) => {
      const label = definitions.find(({ id }) => id === componentType)?.label
      return stage === undefined || label === undefined ?
          []
        : [{ componentType, label, builtIn: taken.has(componentType), stage, props }]
    })
    last = { code, definitions, types }
    return types
  }
}

export interface WorkbenchPipelinesOptions {
  hub: Hub
  bytes: { workbench: StoredBytes; product: StoredBytes }
  log: (line: string) => void
}

export interface WorkbenchPipelines {
  stageTypes: () => readonly StageType[]
  /**
   * Ends the reconciler, after its open check.
   */
  close(): Promise<void>
}

/**
 * Adds each missing definition and field of a stage type of Wishem to the store `store`, and attaches the reconciler.
 */
export const attachWorkbenchPipelines = async ({
  hub,
  bytes,
  log,
}: WorkbenchPipelinesOptions): Promise<WorkbenchPipelines> => {
  const port = hub.attach({ id: RECONCILER_SOURCE, kind: 'input' })
  for (const definition of builtInDefinitions) {
    const held = (port.read().store as Model).definitions.find(({ id }) => id === definition.id)
    const inputs =
      held === undefined ?
        [storeInputs().addComponentType({ componentType: definition })]
      : definition.fields
          .filter((field) => !held.fields.some(({ id }) => id === field.id))
          .map((field) => storeInputs().addField({ componentType: definition.id, field }))
    for (const input of inputs) {
      const outcome = await port.submit(input)
      if (!outcome.ok) {
        log(
          `wishem: the stage type ${definition.label} was not added: ${outcome.problems[0]?.message ?? outcome.reason}`,
        )
      }
    }
  }

  const stageTypes = stageTypesOf(port)
  const reconciler = attachPipelines({
    reader: hub.attach({ id: `${RECONCILER_SOURCE}-reader`, kind: 'output' }),
    input: port,
    stageTypes,
    copyBytes: async (hash) => {
      const data = (await bytes.product.read(hash)) ?? (await bytes.workbench.read(hash))
      if (data === undefined) {
        throw new Error(`No byte storage holds the picture ${hash}.`)
      }
      const mediaType = (hub.read()[PRODUCT_BYTES_ID] as ByteIndexPart | undefined)?.[hash]?.mediaType
      const result = await bytes.workbench.put(data, mediaType === undefined ? {} : { mediaType })
      if (!result.ok) {
        throw new Error(result.problems[0]?.message ?? `The byte storage refused the picture: ${result.reason}`)
      }
    },
    newId: (kind) => newId(PREFIXES[kind]),
    log,
  })

  return {
    stageTypes,
    close: async () => {
      reconciler.close()
      await reconciler.idle()
    },
  }
}
