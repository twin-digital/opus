// The brief head of a dispatch: the lines `Role:`, `Issue:`, and `Check:`. The lead card, the Stop text, and the hook use it.
import { DELEGATION_ROLES } from './role.mjs'

/**
 * Returns the `Check:` line that is valid for the role. With no role, it gives the line of an implementation role.
 * With `counts`, the line has the counts of the running agents that the hook gives when its library is missing.
 */
export const checkLine = (role = '<role>', { counts = false } = {}) => {
  if (DELEGATION_ROLES.includes(role)) return `Check: --delegation${counts ? ' --total <n>' : ''} --row "<row>"`
  if (role === 'fable-slot') return `Check:${counts ? ' --total <n> --fable-running <n>' : ''} --row "<row>"`
  return `Check:${counts ? ' --implementers <n> --total <n>' : ''} --stability-running <n> --stability-ready <n> --row "<row>"`
}

/** Returns the three lines of the brief head: `Role:`, `Issue:`, and the `Check:` line of the role. */
export const briefHead = (role = '<role>', issue = '<n>') => `Role: ${role}\nIssue: #${issue}\n${checkLine(role)}`
