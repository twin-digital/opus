import type { ProblemSeverity } from '@thrashplay/wishem-core'
import type { ProblemPlace } from './problem-place.js'

/**
 * A go-to of the page: the place to show and the mark to put on it. `n` grows by one at each go-to.
 */
export interface Reveal {
  n: number
  place: ProblemPlace
  severity: ProblemSeverity
  message: string
}
