// The writer of the fault rows of the hooks `flow-hook`, `lead-slot-hook`, `bash-hook`, `designer-guard`, and `hook-dispatch`: one row in `<state>/hook-faults.csv`.
// A fault of the write goes as one line to `control/hook-errors.log`. `appendFault` never throws.
import { appendFileSync, mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

export const FAULTS_FILE = 'hook-faults.csv'
export const FAULTS_HEADER = 'time,hook,class,reason'
const REASON_LIMIT = 160

/**
 * Makes one CSV line (no new line) for a refusal of a hook.
 * The reason has single spaces, at most 160 characters, doubled quotes, and outer quotes.
 * @param {{ hook: 'flow-hook' | 'lead-slot-hook' | 'bash-hook' | 'drain-guard' | 'designer-guard' | 'hook-dispatch', kind: 'usage' | 'correct' | 'gate' | 'crash' | 'stop' | 'subagent', reason: string, now?: Date }} row
 */
export const faultRow = ({ hook, kind, reason, now = new Date() }) => {
  const text = String(reason).replace(/\s+/g, ' ').trim().slice(0, REASON_LIMIT).replaceAll('"', '""')
  return `${now.toISOString()},${hook},${kind},"${text}"`
}

const size = (file) => {
  try {
    return statSync(file).size
  } catch {
    return 0
  }
}

/** Appends the row to `<state>/hook-faults.csv`, with the header for a new or empty file. Never throws. */
export const appendFault = (state, row) => {
  try {
    const file = join(state, FAULTS_FILE)
    const head = size(file) === 0 ? `${FAULTS_HEADER}\n` : ''
    appendFileSync(file, `${head}${faultRow(row)}\n`)
  } catch (error) {
    try {
      const message = String(error?.message ?? error)
        .replace(/\s+/g, ' ')
        .trim()
      mkdirSync(join(state, 'control'), { recursive: true })
      appendFileSync(
        join(state, 'control/hook-errors.log'),
        `${new Date().toISOString()} ${row?.hook}: hook-faults: ${message}\n`,
      )
    } catch {}
  }
}
