// The output limit of read-many.mjs and read-pack.mjs.
// A block is `{ label, first, lines, plain }`: `first` is the number of the first line, `plain` prints no line numbers.
// It prints whole lines only and never drops a block or a note without a line that says so.
export const LIMIT = 40 * 1024
const FOOTER_RESERVE = 2048
const MAX_FOOTER_ENTRIES = 12
const MAX_LABEL = 90

const size = (text) => Buffer.byteLength(text)
const short = (label) => (label.length <= MAX_LABEL ? label : `...${label.slice(3 - MAX_LABEL)}`)

/** Returns the lines of a block with line numbers. */
export const numbered = (block) => {
  if (block.plain) return block.lines
  const width = String(block.first + Math.max(block.lines.length - 1, 0)).length
  return block.lines.map((line, index) => `${String(block.first + index).padStart(width)}  ${line}`)
}

const renderWhole = (block) => [`==> ${block.label} <==`, ...numbered(block)]

// The part of a block that fits in `budget` bytes, as whole lines.
const renderPart = (block, budget) => {
  const header = `==> ${block.label} <==`
  const lines = numbered(block)
  let used = size(header) + 1
  if (used > budget) return { text: [], count: 0 }
  let count = 0
  while (count < lines.length && used + size(lines[count]) + 1 <= budget) {
    used += size(lines[count]) + 1
    count += 1
  }
  return { text: count === 0 && lines.length > 0 ? [] : [header, ...lines.slice(0, count)], count }
}

/**
 * Returns `{ text, truncated }`. `notes` always print, after the blocks.
 * A block that does not fit whole is cut at a whole line; the blocks after it print nothing.
 * The footer lists each cut block and each block not printed, with the line to continue from.
 */
export const fit = (blocks, notes = [], max = LIMIT) => {
  const noteText = notes.join('\n')
  const whole = blocks.flatMap(renderWhole)
  const wholeSize = size(whole.join('\n')) + size(noteText) + 2
  if (wholeSize <= max) return { text: [...whole, ...notes].join('\n'), truncated: false }
  let budget = max - size(noteText) - FOOTER_RESERVE
  const out = []
  const entries = []
  let stopped = false
  for (const block of blocks) {
    if (stopped) {
      entries.push(`NOT PRINTED: ${short(block.label)}; continue from line ${block.first}`)
      continue
    }
    const whole1 = renderWhole(block)
    const need = size(whole1.join('\n')) + 1
    if (need <= budget) {
      out.push(...whole1)
      budget -= need
      continue
    }
    stopped = true
    const part = renderPart(block, budget)
    if (part.count === 0) {
      entries.push(`NOT PRINTED: ${short(block.label)}; continue from line ${block.first}`)
    } else {
      out.push(...part.text)
      entries.push(
        `CUT: ${short(block.label)} after line ${block.first + part.count - 1}; continue from line ${block.first + part.count}`,
      )
    }
  }
  const shown = entries.slice(0, MAX_FOOTER_ENTRIES)
  if (entries.length > shown.length) shown.push(`... ${entries.length - shown.length} more ranges not printed`)
  return { text: [...out, ...shown, ...notes].join('\n'), truncated: true }
}
