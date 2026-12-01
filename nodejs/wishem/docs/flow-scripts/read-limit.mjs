// The output limit (in bytes) of read-many.mjs and read-pack.mjs; a block is `{ label, first, lines, path, from, to, plain }`.
export const LIMIT = 40 * 1024
export const LINE_MAX = 8 * 1024
const NOTES_MAX = 6 * 1024
const NOTE_MAX = 600
const MAX_ENTRIES = 20
const READ_MANY = 'node nodejs/wishem/docs/flow-scripts/read-many.mjs'

export const size = (text) => Buffer.byteLength(text)

// The largest byte offset at or below `at` that starts a character.
const boundary = (buffer, at) => {
  let index = Math.min(at, buffer.length)
  while (index > 0 && index < buffer.length && (buffer[index] & 0xc0) === 0x80) index -= 1
  return index
}

/** Returns the bytes `[from, to)` of `text`, moved down to whole characters. */
export const sliceBytes = (text, from, to) => {
  const buffer = Buffer.from(text)
  const start = boundary(buffer, from)
  const end = boundary(buffer, to)
  return { text: buffer.subarray(start, end).toString(), from: start, to: end, total: buffer.length }
}

/** True for a note that is an error (exit 1). */
export const isError = (note) => !/^(EMPTY|SKIPPED|WHOLE):/.test(note)

const quote = (arg) => (/^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replaceAll("'", "'\\''")}'`)

const display = (block) => {
  const width = String(block.first + Math.max(block.lines.length - 1, 0)).length
  return block.lines.map((line, index) => {
    const number = block.first + index
    let text = line
    if (size(line) > LINE_MAX) {
      const base = index === 0 ? (block.offset ?? 0) : 0
      const full = index === 0 && block.fullBytes !== undefined ? block.fullBytes : size(line)
      const cut = sliceBytes(line, 0, LINE_MAX)
      const end = base + cut.to
      const rest = block.path ? `; rest: ${block.path}:${number}@${end}-${Math.min(full, end + LINE_MAX)}` : ''
      text = `${cut.text} [bytes ${base}-${end} of ${full}${rest}]`
    }
    return block.plain ? text : `${String(number).padStart(width)}  ${text}`
  })
}

const bytesOf = (lines) => lines.reduce((sum, line) => sum + size(line) + 1, 0)

// The argument of read-many.mjs for the part of a block from line `count` on.
const restArg = (block, count) => {
  if (block.rest) return block.rest(count)
  return block.path ? `${block.path}:${block.from + count}-${block.to}` : undefined
}

const noteLines = (notes) => {
  const lines = []
  let used = 0
  for (const note of notes) {
    const text = size(note) > NOTE_MAX ? `${sliceBytes(note, 0, NOTE_MAX).text}...` : note
    if (used + size(text) + 1 > NOTES_MAX - 40) break
    lines.push(text)
    used += size(text) + 1
  }
  const omitted = notes.length - lines.length
  if (omitted > 0) lines.push(`and ${omitted} more`)
  return { lines, overflow: omitted > 0 }
}

/**
 * Returns `{ text, truncated, overflow }`. The text has the blocks, a line for each cut or unprinted part,
 * the notes, and the `tail` block, in this order, and has at most `max` bytes.
 * A part that does not fit prints as far as the space goes; the later parts that fit still print.
 * Each line of the footer holds the argument of read-many.mjs for the rest; several are together in a last command.
 */
export const fit = (blocks, notes = [], { max = LIMIT, tail } = {}) => {
  const { lines: noteOut, overflow } = noteLines(notes)
  const tailOut = tail ? [`==> ${tail.label} <==`, ...display(tail)] : []
  const rendered = blocks.map((block) => [`==> ${block.label} <==`, ...display(block)])

  const layout = (budget, cap) => {
    let left = budget
    const state = rendered.map(() => ({ count: undefined }))
    let first = -1
    rendered.forEach((lines, index) => {
      const need = bytesOf(lines)
      if (need <= left) {
        state[index] = { whole: true }
        left -= need
      } else if (first < 0) first = index
    })
    if (first >= 0) {
      const [header, ...body] = rendered[first]
      let used = size(header) + 1
      let count = 0
      while (count < body.length && used + size(body[count]) + 1 <= left) {
        used += size(body[count]) + 1
        count += 1
      }
      if (count > 0) state[first] = { count }
    }
    const out = []
    const entries = []
    const args = []
    blocks.forEach((block, index) => {
      const { whole, count = 0 } = state[index]
      if (whole) return out.push(...rendered[index])
      const arg = restArg(block, count)
      if (arg) args.push(arg)
      const hint = arg ? `; ${count > 0 ? 'rest' : 'read'}: ${arg}` : ''
      if (count > 0) {
        out.push(...rendered[index].slice(0, count + 1))
        entries.push(`CUT: ${block.label} after line ${block.first + count - 1}${hint}`)
      } else entries.push(`NOT PRINTED: ${block.label}${hint}`)
    })
    const footer = entries.slice(0, cap)
    if (entries.length > footer.length) footer.push(`and ${entries.length - footer.length} more`)
    if (args.length > 1) footer.push(`READ THE REST: ${READ_MANY} ${args.map(quote).join(' ')}`)
    return { text: [...out, ...footer, ...noteOut, ...tailOut].join('\n'), truncated: entries.length > 0 }
  }

  let budget = max - bytesOf(noteOut) - bytesOf(tailOut)
  let result = layout(budget, MAX_ENTRIES)
  while (size(result.text) > max && budget > 0) {
    budget = Math.max(0, budget - (size(result.text) - max))
    result = layout(budget, MAX_ENTRIES)
  }
  return { ...result, overflow }
}
