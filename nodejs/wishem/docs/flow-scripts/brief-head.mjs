// The brief head of a dispatch: the lines `Role:`, `Issue:`, and `Check:`. The lead card, the Stop text, and the hook use it.
import { DELEGATION_ROLES } from './role.mjs'

/** Returns the `Check:` line that is valid for the role. With no role, it gives the line of an implementation role. */
export const checkLine = (role = '<role>') => {
  if (DELEGATION_ROLES.includes(role)) return 'Check: --delegation --total <n> --row "<row>"'
  const fable = role === 'fable-slot' ? ' --fable-running <n>' : ''
  return `Check: --implementers <n> --total <n> --stability-running <n> --stability-ready <n>${fable} --row "<row>"`
}

/** Returns the three lines of the brief head: `Role:`, `Issue:`, and the `Check:` line of the role. */
export const briefHead = (role = '<role>', issue = '<n>') => `Role: ${role}\nIssue: #${issue}\n${checkLine(role)}`
