import type { ProblemSeverity } from '@thrashplay/wishem-core'

const MARKS: Readonly<Record<ProblemSeverity, string>> = {
  error: 'outline-2 outline-offset-2 outline-danger-text',
  warning: 'outline-2 outline-offset-2 outline-warning-text',
  message: 'outline-2 outline-offset-2 outline-info-text',
}

/**
 * The classes of the mark of a component, a field, or an asset: an outline in the text role of the severity.
 */
export const markClass = (severity: ProblemSeverity): string => MARKS[severity]

/**
 * Scrolls the target into view. A target that is not there, or a browser with no scroll, does nothing.
 */
export const scrollToMark = (target: Element | null | undefined): void => {
  if (target && 'scrollIntoView' in target) {
    target.scrollIntoView({ block: 'nearest' })
  }
}
