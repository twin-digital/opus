import type { Model } from '@thrashplay/wishem-core'
import type { Target, ToolContext, TargetFolders } from './types.js'

export const NO_PRODUCT = 'The workbench has no product.'

export type TargetResult =
  | { readonly ok: true; readonly model: Model; readonly folders: TargetFolders | undefined }
  | { readonly ok: false; readonly text: string }

/**
 * The model and the folders of a target.
 */
export const resolveTarget = (
  context: Pick<ToolContext, 'port' | 'stores' | 'folders'>,
  target: Target,
): TargetResult => {
  const model = context.port.read()[context.stores[target]] as Model | undefined
  if (model === undefined) {
    return { ok: false, text: target === 'product' ? NO_PRODUCT : 'The workbench has no model.' }
  }
  return { ok: true, model, folders: context.folders[target] }
}
