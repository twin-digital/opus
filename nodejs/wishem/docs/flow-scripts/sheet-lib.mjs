// The parts of the lead sheet that more than one script reads: the block of no-start lines and the sheet of the resume text.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const NO_START_HEADING = '## Slot lines (no start)'

/** One no-start line: the milestone, then `HH:MMZ` or an ISO UTC time. */
export const NO_START_LINE =
  /^- M(\d+): (?:(\d{2}):(\d{2})Z|(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z))(?=\s|$)/

const PAUSED_PREFIX = 'Paused (control/milestones.json):'

/** The one line of the paused milestones. */
export const pausedLine = (paused) => `${PAUSED_PREFIX} ${paused.map((number) => `M${number}`).join(', ')}`

/** The most bytes of the sheet in the resume text. */
export const RESUME_SHEET_BYTES = 20 * 1024

const blockRange = (lines) => {
  const start = lines.findIndex((line) => line.trimEnd() === NO_START_HEADING)
  if (start === -1) return null
  const next = lines.findIndex((line, index) => index > start && line.startsWith('## '))
  return { start, end: next === -1 ? lines.length : next }
}

/** The text of the no-start block of a sheet, with no heading. Empty when the sheet has no block. */
export const noStartBlock = (text) => {
  const lines = String(text ?? '').split('\n')
  const range = blockRange(lines)
  return range ? lines.slice(range.start + 1, range.end).join('\n') : ''
}

/**
 * The sheet with one no-start line for each entry `[milestone, reason]`, in the no-start block.
 * Each earlier no-start line of these milestones and of the paused ones in the block is removed.
 * The paused milestones (numbers) show in one line. The block is added when the sheet has none.
 */
export const writeNoStart = (text, entries, now, paused = []) => {
  const numbers = new Set([...entries.map(([number]) => number), ...paused])
  const lines = text.split('\n')
  if (!blockRange(lines)) {
    while (lines.at(-1) === '') lines.pop()
    lines.push('', NO_START_HEADING, '')
  }
  const { start, end } = blockRange(lines)
  const time = now.toISOString().slice(11, 16)
  const kept = lines
    .slice(start + 1, end)
    .filter(
      (line) =>
        line.trim() !== '' && !line.startsWith(PAUSED_PREFIX) && !numbers.has(Number(NO_START_LINE.exec(line)?.[1])),
    )
  const added = entries.map(([number, reason]) => `- M${number}: ${time}Z ${reason}`)
  if (paused.length > 0) added.push(pausedLine(paused))
  lines.splice(start + 1, end - start - 1, '', ...kept, ...added, '')
  return lines.join('\n')
}

/** The sheet for the resume text. A sheet above the limit is cut at a line, with one line that says so. */
export const sheetForResume = (file, now = new Date()) => {
  const bytes = readFileSync(file)
  if (bytes.length <= RESUME_SHEET_BYTES) return bytes.toString('utf8')
  const head = bytes.subarray(0, RESUME_SHEET_BYTES)
  const newline = head.lastIndexOf('\n')
  // `stream` drops a character that the cut divides.
  const kept =
    newline === -1 ? `${new TextDecoder().decode(head, { stream: true })}\n` : head.toString('utf8', 0, newline + 1)
  const stamp = now.toISOString().slice(0, 16).replace(':', '')
  const archive = join(dirname(file), 'archive', `lead-${stamp}.md`)
  return `${kept}SHEET CUT: ${file} is ${bytes.length} bytes; the text above is only its start. Archive it with \`cp ${file} ${archive}\`, then cut the sheet to about 5 KB.`
}
