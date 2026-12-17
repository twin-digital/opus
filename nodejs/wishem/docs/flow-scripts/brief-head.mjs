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

// The places of a brief where a number is the issue of the work: the line Check, a `Closes` word, an API path.
const ISSUE_PLACES = [/^[ \t]*Check:.*?#(\d+)/gm, /\b(?:issue|Closes|Fixes|Resolves) #(\d+)/gi, /\bissues\/(\d+)\b/g]

/**
 * Returns a text that names the first number of another issue than `issue` in the places of the brief where the number is
 * the issue of the work, or `null`. A copy of an old brief keeps the old number in these places.
 */
export const issueFault = (brief, issue) => {
  const body = brief.replace(/^[ \t]*Issue:.*$/m, '')
  for (const place of ISSUE_PLACES)
    for (const found of body.matchAll(place)) {
      if (Number(found[1]) === issue) continue
      const text = found[0].replace(/^[ \t]*Check:.*?(?=#)/, '')
      return `#${found[1]} in ${/^[ \t]*Check:/.test(found[0]) ? 'the line Check' : `"${text}"`}`
    }
  return null
}
