/**
 * An ID has a prefix for its kind (`ct_`, `fld_`, `e_`, `a_`, or `c_`) and a UUID in lowercase.
 */
export type Id = string

export type FieldType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'reference'
  | 'reference-list'
  | 'bytes'
  | 'asset'
  | 'asset-list'
  | 'image-list'
  | 'component'
  | 'component-list'

/**
 * The field types, in the order of the specification.
 */
export const FIELD_TYPES: readonly FieldType[] = [
  'string',
  'number',
  'boolean',
  'reference',
  'reference-list',
  'bytes',
  'asset',
  'asset-list',
  'image-list',
  'component',
  'component-list',
]

/**
 * A reference is the ID of an entity. A reference list is a list of distinct entity IDs.
 * A `bytes` value is a content hash. An `asset` value is the ID of an asset.
 * An `asset-list` value is a list of distinct asset IDs.
 * An `image-list` value is a list of image items.
 * A `component` value is the ID of a component.
 * A `component-list` value is a list of distinct component IDs.
 */
export type FieldValue = string | number | boolean | readonly Id[] | readonly ImageItem[]

/**
 * One item of an `image-list` value.
 */
export interface ImageItem {
  /**
   * A content hash of image bytes.
   */
  readonly image: string
  /**
   * The ID of an asset of the same model.
   */
  readonly candidate?: Id
  readonly notes: Readonly<Record<string, string | number | boolean>>
}

/**
 * One item of the `requires` of a `component` field and of a `component-list` field.
 */
export interface FieldRequirement {
  /**
   * A prop name. It matches the first field whose label is this name, character for character, and else the first
   * field whose prop name (`fieldName(label)`, `tileSize` for `Tile size`) is this name.
   */
  name: string
  type: FieldType
  /**
   * Only for the type `bytes`: one media type that the field of the target must accept.
   */
  accept?: string
}

export interface FieldDefinition {
  id: Id
  label: string
  type: FieldType
  /**
   * Only on a `bytes` field: one media type or more, such as `image/*`.
   */
  accept?: string[]
  /**
   * On an `asset` field and an `asset-list` field: the ID of a component type. On a `component` field and a `component-list` field: the fields that a target must have.
   */
  requires?: Id | FieldRequirement[]
  /**
   * Only on a `number` field: `true` lets a renderer draw the value between two ticks.
   */
  smooth?: boolean
}

export interface ComponentTypeDefinition {
  id: Id
  label: string
  fields: FieldDefinition[]
}

export interface Component {
  id: Id
  /**
   * The ID of the component type.
   */
  type: Id
  enabled: boolean
  /**
   * Field ID to value.
   */
  fields: Record<Id, FieldValue>
}

/**
 * The form of an entity and of an asset.
 */
export interface ComponentOwner {
  id: Id
  enabled: boolean
  /**
   * In their order.
   */
  components: Component[]
}

/**
 * A live thing.
 */
export type Entity = ComponentOwner

/**
 * A thing that is not live.
 */
export type Asset = ComponentOwner

export interface Model {
  definitions: ComponentTypeDefinition[]
  entities: Entity[]
  assets: Asset[]
}

/**
 * A snapshot has the same shape as a model.
 */
export type Snapshot = Model

export interface Problem {
  severity: 'error' | 'warning'
  message: string
  /**
   * Where the problem is in the model data, such as `['definitions', 0, 'fields', 1, 'type']`.
   */
  path: (string | number)[]
  /**
   * The file that has the problem. The host sets it. The core does not.
   */
  source?: string
  /**
   * From 1. `formatProblem` prints it after the file.
   */
  line?: number
  /**
   * From 1. Only with `line`.
   */
  column?: number
}

export type ValidationResult = { ok: true; model: Model; warnings: Problem[] } | { ok: false; problems: Problem[] }
