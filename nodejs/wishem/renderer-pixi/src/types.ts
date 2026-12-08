import type { Container, Texture } from 'pixi.js'
import type { Component, FieldValue, Id, TaskView } from '@thrashplay/wishem-core'
import type { InputProblem, Port, RejectionReason } from '@thrashplay/wishem-hub'

/**
 * The operations of a port that a renderer uses. `bytesUrl` gives the URL of the bytes of a content hash.
 */
export type PortReader = Pick<Port, 'read' | 'subscribe'> & { bytesUrl?: (hash: string) => string }

/**
 * The state of the texture of one content hash.
 */
export type TextureState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly texture: Texture }
  | { readonly status: 'failed' }

export interface Viewport {
  readonly width: number
  readonly height: number
}

export type ViewProps = Readonly<Record<string, FieldValue | undefined>>

/**
 * The outcome of an input that a view sends.
 */
export type PixiInputOutcome =
  | { readonly ok: true; readonly seq: number }
  | {
      readonly ok: false
      /**
       * `unknown`: the link ended before the result.
       * `failed`: the hub failed to apply the input.
       */
      readonly reason: RejectionReason | 'unknown' | 'failed'
      readonly problems: readonly InputProblem[]
    }

/**
 * The tools that `update` gets as its fourth argument.
 */
export interface PixiViewTools {
  /**
   * The first enabled component of the type in the enabled asset.
   */
  assetComponent(asset: FieldValue | undefined, componentType: Id): Component | undefined
  /**
   * The state of the texture of a content hash. Gives `failed` for a value that is not a hash.
   * Only valid in the `update` that got the tools: a later call throws.
   */
  texture(hash: FieldValue | undefined): TextureState
  /**
   * The status of the task of the component of the view.
   */
  readonly task: TaskView
  /**
   * Sends `tasks/stop` for the component of the view. The promise never rejects.
   * Valid also after the `update` that got the tools.
   */
  stopTask(): Promise<PixiInputOutcome>
  /**
   * The status of the task of a component, read at the call.
   * Gives no value for an argument that is not a string.
   */
  taskOf(component: FieldValue | undefined): TaskView | undefined
}

/**
 * The default export of a PixiJS view file.
 */
export interface PixiView<Props = ViewProps, Display extends Container = Container> {
  /**
   * Makes the display object of one component. Called one time for each component.
   */
  create(): Display
  /**
   * Sets each property of the object from the props, the viewport, and the tools.
   */
  update(display: Display, props: Props, viewport: Viewport, tools: PixiViewTools): void
}

export interface CollectedView {
  /**
   * For example `ClearColor.view.json`.
   */
  sidecar: string
  componentType: Id
  /**
   * The name of each prop, mapped to the ID of a field.
   */
  props: Readonly<Record<string, Id>>
  view: PixiView
}

export type ViewTable = ReadonlyMap<Id, CollectedView>

export interface RendererOptions {
  port: PortReader
  views: ViewTable
  /**
   * The renderer adds one root container to it.
   */
  stage: Container
  /**
   * Read at each update.
   */
  viewport: Viewport
  /**
   * Gets each error of a view. Default: `console.error`.
   */
  onError?: (error: unknown) => void
  /**
   * Gets the inputs of the views. With no value, each input has the outcome `not-permitted`.
   */
  input?: Pick<Port, 'submit'>
}

export interface DrawnComponent {
  entity: Id
  component: Id
  componentType: Id
}

export interface PixiRenderer {
  /**
   * The top visible component at a point of the viewport.
   */
  entityAt(x: number, y: number): DrawnComponent | undefined
  /**
   * Removes the listener and destroys the objects of the renderer. A second call does nothing.
   */
  stop(): void
}
