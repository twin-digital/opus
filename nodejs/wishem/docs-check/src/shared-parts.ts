const START = /^<!-- shared: (.*) -->$/
const END = '<!-- /shared -->'
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/

/**
 * One shared part of a Markdown file.
 */
export interface SharedPart {
  /**
   * The line of the start marker, from 1.
   */
  readonly line: number
  /**
   * The lines between the markers, joined with a line feed.
   */
  readonly text: string
}

/**
 * The shared parts of a Markdown text, by name. A part is the text between the line `<!-- shared: <name> -->` and the
 * line `<!-- /shared -->`. Throws for a marker with no partner, for a part inside a part, for a name two times, and for
 * a name that does not match `^[a-z0-9]+(-[a-z0-9]+)*$`. The message starts with `file:line:`.
 */
export const sharedParts = (text: string, file: string): ReadonlyMap<string, SharedPart> => {
  const parts = new Map<string, SharedPart>()
  let open: { name: string; line: number; lines: string[] } | undefined
  text.split(/\r?\n/).forEach((content, index) => {
    const line = index + 1
    const start = START.exec(content.trim())
    if (start) {
      const name = start[1]
      if (!NAME.test(name)) {
        throw new Error(`${file}:${line}: the name of a shared part must match ${NAME.source}: "${name}"`)
      }
      if (open) {
        throw new Error(
          `${file}:${line}: the shared part ${name} starts inside the shared part ${open.name} of line ${open.line}`,
        )
      }
      const before = parts.get(name)
      if (before) {
        throw new Error(`${file}:${line}: the shared part ${name} is also in line ${before.line}`)
      }
      open = { name, line, lines: [] }
    } else if (content.trim() === END) {
      if (!open) {
        throw new Error(`${file}:${line}: the end marker has no start marker`)
      }
      parts.set(open.name, { line: open.line, text: open.lines.join('\n') })
      open = undefined
    } else {
      open?.lines.push(content)
    }
  })
  if (open) {
    throw new Error(`${file}:${open.line}: the shared part ${open.name} has no end marker`)
  }
  return parts
}
