import {
  enabledComponents,
  type Asset,
  type Component,
  type ComponentTypeDefinition,
  type FieldValue,
  type Id,
  type SetFieldPayload,
} from '@thrashplay/wishem-core'
import { LinkClosedError, type Input, type InputProblem, type Port, type RejectionReason } from '@thrashplay/wishem-hub'
import { isCustomEventName, SEND_INPUT, type SendPayload } from '@thrashplay/wishem-scripts'
import { mappedProps, RESERVED_PROP_NAMES } from './field-names.js'
import type { PropMap } from './sidecar.js'

export { RESERVED_PROP_NAMES }

/** The operation of a port that sends. */
export type InputPort = Pick<Port, 'submit'>

export type InputOutcome =
  | { readonly ok: true; readonly seq: number }
  | {
      readonly ok: false
      /** `unknown`: the link ended before the result. `failed`: the hub failed to apply the input. */
      readonly reason: RejectionReason | 'unknown' | 'failed'
      readonly problems: readonly InputProblem[]
    }

/** The prop `wishem` of a view. The promises never reject. */
export interface ViewTools<Values extends object = Readonly<Record<string, FieldValue>>> {
  /** Sends `store/set-field` for the field whose prop has this name, in the component of the view. */
  setField<Name extends keyof Values & string>(name: Name, value: Values[Name]): Promise<InputOutcome>
  /** Sends `update/send` for the component of the view. The name must be a custom name. */
  send(name: string): Promise<InputOutcome>
  submit(input: Input): Promise<InputOutcome>
  /**
   * The first enabled component of the type in the enabled asset.
   */
  assetComponent(asset: FieldValue | undefined, componentType: Id): Component | undefined
  /**
   * The URL of the bytes of a content hash.
   * The function is the same while the link is the same.
   */
  bytesUrl(hash: FieldValue | undefined): string | undefined
}

export type ViewToolsCall =
  | { readonly kind: 'setField'; readonly name: string; readonly value: FieldValue }
  | { readonly kind: 'send'; readonly name: string }
  | { readonly kind: 'submit'; readonly input: Input }

export interface ViewToolsStub<Values extends object> {
  readonly tools: ViewTools<Values>
  /** Each call, in order. */
  readonly calls: readonly ViewToolsCall[]
}

export interface ViewToolsTarget {
  /** With no value, each call has the outcome `not-permitted`. */
  input: InputPort | undefined
  /** The ID of the component of the view. */
  component: Id
  definition: ComponentTypeDefinition
  /** The prop map of the sidecar of the view. */
  props: PropMap
  /**
   * The assets of the part that the renderer draws.
   * Default: none.
   */
  assets?: readonly Asset[]
  /**
   * Default: gives no value.
   */
  bytesUrl?: ViewTools['bytesUrl']
}

/**
 * The functions of the stub that read images.
 */
export interface StubImages {
  assetComponent?: ViewTools['assetComponent']
  bytesUrl?: ViewTools['bytesUrl']
}

const rejection = (reason: Extract<InputOutcome, { ok: false }>['reason'], problems: InputProblem[] = []) =>
  ({ ok: false, reason, problems }) as const

/** Sends one input to the port and gives the outcome. The promise never rejects. With no port, the outcome is `not-permitted`. */
export const sendInput = async (input: InputPort | undefined, message: Input): Promise<InputOutcome> => {
  if (!input) {
    return rejection('not-permitted')
  }
  try {
    return await input.submit(message)
  } catch (error) {
    return rejection(error instanceof LinkClosedError ? 'unknown' : 'failed')
  }
}

const disabledOwner: Asset = { id: '', enabled: false, components: [] }

const noUrl: ViewTools['bytesUrl'] = () => undefined

/** The tools of one component. The tools keep the input port that they get. */
export const createViewTools = ({
  input,
  component,
  definition,
  props,
  assets = [],
  bytesUrl,
}: ViewToolsTarget): ViewTools => {
  const fields = new Map(mappedProps(props, definition).props.map(({ name, field }) => [name, field.id]))

  return {
    setField: (name, value) => {
      const field = fields.get(name)
      if (field === undefined) {
        return Promise.resolve(rejection('invalid', [{ message: `No field has the prop name "${name}"` }]))
      }
      const payload: SetFieldPayload = { component, field, value }
      return sendInput(input, { type: 'store/set-field', payload })
    },
    send: (name) => {
      if (!isCustomEventName(name)) {
        return Promise.resolve(rejection('invalid', [{ message: `"${name}" is not a custom event name` }]))
      }
      const payload: SendPayload = { component, name }
      return sendInput(input, { type: SEND_INPUT, payload })
    },
    submit: (message) => sendInput(input, message),
    assetComponent: (asset, componentType) =>
      typeof asset === 'string' ?
        enabledComponents(assets.find((candidate) => candidate.id === asset) ?? disabledOwner).find(
          (component) => component.type === componentType,
        )
      : undefined,
    bytesUrl: bytesUrl ?? noUrl,
  }
}

/**
 * Default outcome: `{ ok: true, seq: <number of the call> }`.
 * A function can give a promise that never settles.
 * `images` gives the results of `assetComponent` and `bytesUrl`.
 * Their default gives no value.
 * The stub records no call of them.
 */
export const stubViewTools = <Values extends object = Readonly<Record<string, FieldValue>>>(
  outcome?: InputOutcome | ((call: ViewToolsCall) => InputOutcome | Promise<InputOutcome>),
  images?: StubImages,
): ViewToolsStub<Values> => {
  const calls: ViewToolsCall[] = []
  const record = (call: ViewToolsCall): Promise<InputOutcome> => {
    calls.push(call)
    if (outcome === undefined) {
      return Promise.resolve({ ok: true, seq: calls.length })
    }
    return Promise.resolve(typeof outcome === 'function' ? outcome(call) : outcome)
  }
  return {
    tools: {
      setField: (name, value) => record({ kind: 'setField', name, value: value as FieldValue }),
      send: (name) => record({ kind: 'send', name }),
      submit: (input) => record({ kind: 'submit', input }),
      assetComponent: (asset, componentType) => images?.assetComponent?.(asset, componentType),
      bytesUrl: (hash) => images?.bytesUrl?.(hash),
    },
    calls,
  }
}
