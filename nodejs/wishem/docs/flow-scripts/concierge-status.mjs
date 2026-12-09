#!/usr/bin/env node
// The status for the concierge: critical items only. A UserPromptSubmit hook adds it to each request of the owner.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CONTROL, dueStatus, pendingNotes, STATE_DIR, switchOn, SWITCHES } from './control-lib.mjs'
import { ageMinutes, waiting } from './mail-lib.mjs'
import { readSnapshot, refreshInBackground, snapshotLines } from './work-lib.mjs'

const CREDS_DIR = process.env.WISHEM_CREDS_DIR ?? '/creds/status'
const LEAD_MAIL_LATE_MIN = 30
const ANON_ALERT_PCT = 75
const PSI_ALERT = 5

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '')
const tail = (path, count) => read(path).trimEnd().split('\n').filter(Boolean).slice(-count)
const clip = (line, size = 120) => (line.length > size ? `${line.slice(0, size)}...` : line)
const part = (run) => {
  try {
    return run()
  } catch (error) {
    return [`(status part failed: ${error.message})`]
  }
}
const oldest = (mail) => Math.max(...mail.map((item) => ageMinutes(item)))

const summary = []
const alerts = []
const add = (run) => {
  const [short, ...more] = part(run)
  if (short) summary.push(short)
  alerts.push(...more)
}

add(() => {
  const lead = spawnSync(process.env.WISHEM_PGREP ?? 'pgrep', ['-f', '^claude .*--name wishem-lead'], {
    encoding: 'utf8',
  }).stdout.trim()
  return lead ? ['lead alive'] : ['LEAD NOT FOUND']
})
add(() => {
  const mail = waiting('concierge')
  return mail.length ?
      [
        `mail for you ${mail.length}`,
        ...mail.map((item) => `  ${item.meta.id} ${item.meta.kind}: ${clip(item.body.split('\n')[0])}`),
      ]
    : []
})
add(() => {
  const mail = waiting('lead')
  if (!mail.length) return []
  const late = oldest(mail) >= LEAD_MAIL_LATE_MIN
  return [`lead mail ${mail.length} (oldest ${oldest(mail)} min)${late ? ' LATE' : ''}`]
})
add(() => {
  const due = dueStatus().filter((item) => item.due)
  return due.length ? [`due: ${due.map((item) => item.id).join(', ')}`] : []
})
add(() => {
  const on = SWITCHES.filter((name) => switchOn(name))
  return on.length ? [`SWITCH ON: ${on.join(', ')}`] : []
})
add(() => {
  const head = read(join(STATE_DIR, 'resources.csv')).split('\n')[0].split(',')
  const last = tail(join(STATE_DIR, 'resources.csv'), 1)[0]?.split(',') ?? []
  const cell = (name) => last[head.indexOf(name)]
  const anon = Math.round((100 * cell('anon_mb')) / cell('mem_max_mb'))
  const psi = Number(cell('mem_psi_some60'))
  return anon >= ANON_ALERT_PCT || psi >= PSI_ALERT ? [`MEMORY anon ${anon} %, pressure ${psi}`] : []
})
add(() => {
  if (!existsSync(CREDS_DIR)) return []
  const bad = readdirSync(CREDS_DIR).filter(
    (name) => !name.startsWith('.') && read(join(CREDS_DIR, name)).trim().split(/\s/)[0] !== 'ok',
  )
  return bad.length ? [`CREDENTIALS not ok: ${bad.join(', ')}`] : []
})
add(() => {
  const errors = tail(join(CONTROL, 'hook-errors.log'), 1000).length
  return errors ? [`HOOK ERRORS ${errors}`] : []
})
add(() => {
  refreshInBackground()
  const flagged = snapshotLines(readSnapshot(), { max: 5 }).filter((line) => line.startsWith('- '))
  const count = flagged.filter((line) => !/^- \d+ more flagged/.test(line)).length
  return flagged.length ? [`work flagged ${count}`, ...flagged.map((line) => `  ${clip(line.slice(2))}`)] : []
})
add(() => {
  const notes = pendingNotes()
  return notes ? [`#521 notes waiting ${notes}`] : []
})

console.log([`WISHEM ${new Date().toISOString().slice(11, 16)}Z | ${summary.join(' | ')}`, ...alerts].join('\n'))
