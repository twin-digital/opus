export interface Block {
  readonly language: string
  /**
   * The line of the opening fence, from 1.
   */
  readonly line: number
  readonly text: string
}

/**
 * The fenced blocks of a Markdown text.
 */
export const blocksOf = (text: string): Block[] => {
  const blocks: Block[] = []
  let open: { language: string; line: number; lines: string[] } | undefined
  text.split(/\r?\n/).forEach((content, index) => {
    const fence = /^```(\S*)\s*$/.exec(content)
    if (open === undefined) {
      if (fence) {
        open = { language: fence[1], line: index + 1, lines: [] }
      }
    } else if (fence?.[1] === '') {
      blocks.push({ language: open.language, line: open.line, text: open.lines.join('\n') })
      open = undefined
    } else {
      open.lines.push(content)
    }
  })
  return blocks
}
