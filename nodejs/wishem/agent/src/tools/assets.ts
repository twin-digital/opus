import type { FieldValue, NewComponent } from '@thrashplay/wishem-core'
import { submit } from './change.js'
import { newId } from './new-id.js'
import type { AddAssetArgs, RemoveAssetArgs } from './schemas.js'
import type { Tool } from './types.js'

interface NewComponentArgs {
  type: string
  fields?: Record<string, FieldValue> | undefined
  enabled?: boolean | undefined
}

const toComponent = (args: NewComponentArgs): NewComponent => ({
  id: newId('c'),
  type: args.type,
  fields: args.fields ?? {},
  ...(args.enabled === undefined ? {} : { enabled: args.enabled }),
})

export const addAsset: Tool<AddAssetArgs> = (context, args) => {
  const components = (args.components ?? []).map(toComponent)
  const asset = {
    id: newId('a'),
    components,
    ...(args.enabled === undefined ? {} : { enabled: args.enabled }),
  }
  return submit(context, 'addAsset', args.target, (inputs) => inputs.addAsset(asset, args.index), {
    asset: asset.id,
    components: components.map((component) => component.id),
  })
}

export const removeAsset: Tool<RemoveAssetArgs> = (context, args) =>
  submit(context, 'removeAsset', args.target, (inputs) =>
    inputs.removeAsset(args.asset, args.clear === undefined ? undefined : { clear: args.clear }),
  )
