/**
 * A box of pixels: the top left corner and the size.
 */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/**
 * One rule of a request, as data. `rule` names the rule. The other fields are the values of the rule.
 */
export interface RuleSpec {
  rule: string
  [field: string]: unknown
}

/**
 * One entry of a request file.
 */
export interface RequestEntry {
  id?: string
  rules: RuleSpec[]
}

/**
 * The folders of the start pieces, of the pieces before the request, and of the pieces after it.
 * Each folder holds `<piece>.png` files.
 */
export interface CheckInput {
  startDir: string
  beforeDir: string
  afterDir: string
  request: RequestEntry
}

export interface CheckFailure {
  rule: string
  /**
   * Key of the sentence for the designer. The default is `rule`.
   */
  key?: string
  message: string
}

/**
 * `damage` is true when a pixel or a piece changed that had to stay.
 */
export interface CheckResult {
  pass: boolean
  damage: boolean
  failures: CheckFailure[]
}
