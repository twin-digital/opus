import type { Context } from './context.js'
import type { Spec } from './spec.js'

/**
 * A fault of a rule. `damage` is true when a pixel or a piece changed that had to stay.
 */
export interface Problem {
  message: string
  damage?: boolean
  /**
   * Key of the sentence for the designer. The default is the name of the rule.
   */
  key?: string
}

export type Rule = (context: Context, spec: Spec) => Problem[]
