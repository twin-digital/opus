#!/usr/bin/env node
// The status for the concierge, at most about 40 lines. A UserPromptSubmit hook adds it to each request of the owner.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CONTROL, dueStatus, pendingNotes, STATE_DIR, switchOn, SWITCHES } from './control-lib.mjs'
import { ageMinutes, READERS, waiting } from './mail-lib.mjs'
import { readSnapshot, refreshInBackground, snapshotLines } from './work-lib.mjs'

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '')
const tail = (path, count) => read(path).trimEnd().split('\n').filter(Boolean).slice(-count)
const section = (text, title) => (text.split(new RegExp(`^## ${title}.*$`, 'm'))[1] ?? '').split(/^## /m)[0].trim()
const clip = (line, size = 200) => (line.length > size ? `${line.slice(0, size)}...` : line)
const part = (run) => {
  try {
    return run()
  } catch (error) {
    return [`(status part failed: ${error.message})`]
  }
}

const lines = [`WISHEM STATUS ${new Date().toISOString().slice(0, 16)}Z (from concierge-status.mjs)`]
lines.push(
  ...part(() => {
    const lead = spawnSync('pgrep', ['-f', '^claude .*--name wishem-lead'], { encoding: 'utf8' }).stdout.trim()
    return [`Lead process: ${lead ? `alive (pid ${lead.split('\n')[0]})` : 'NOT FOUND'}`]
  }),
  ...part(() => {
    const sheet = read(join(STATE_DIR, 'lead.md'))
    const running = section(sheet, 'Running agents')
      .split('\n')
      .filter((line) => line.startsWith('|') && !/^\|\s*(Agent|-)/.test(line))
    return [
      'Lead now:',
      ...section(sheet, 'Lead now')
        .split('\n')
        .filter(Boolean)
        .slice(0, 8)
        .map((line) => `  ${clip(line)}`),
      `Running agents (${running.length}):`,
      ...running.slice(0, 6).map((line) => `  ${clip(line)}`),
    ]
  }),
  ...part(() => {
    const due = dueStatus().filter((item) => item.due)
    return [`Due (${due.length}): ${due.map((item) => item.id).join(', ') || 'none'}`]
  }),
  ...part(() =>
    READERS.flatMap((reader) => {
      const mail = waiting(reader)
      return [
        `Mail to the ${reader} with no ack: ${mail.length}${mail.length ? ` (oldest ${Math.max(...mail.map((item) => ageMinutes(item)))} min)` : ''}`,
        ...mail
          .slice(0, 4)
          .map(
            (item) =>
              `  ${item.meta.id} ${item.meta.kind} ${item.meta.priority}: ${clip(item.body.split('\n')[0], 100)}`,
          ),
      ]
    }),
  ),
  ...part(() => {
    refreshInBackground()
    return ['Work:', ...snapshotLines(readSnapshot(), { max: 5 }).map((line) => `  ${clip(line)}`)]
  }),
  ...part(() => ['Last changes:', ...tail(join(CONTROL, 'changes.log'), 5).map((line) => `  ${clip(line)}`)]),
  ...part(() => [
    'Experiments:',
    ...read(join(CONTROL, 'experiments.md'))
      .split('\n')
      .filter((line) => /^(## |- State)/.test(line))
      .map((line) => `  ${clip(line.replace(/^## /, ''))}`)
      .slice(0, 8),
  ]),
  ...part(() => {
    const [head, last] = [
      read(join(STATE_DIR, 'resources.csv')).split('\n')[0].split(','),
      tail(join(STATE_DIR, 'resources.csv'), 1)[0]?.split(',') ?? [],
    ]
    const cell = (name) => last[head.indexOf(name)]
    return [
      `Resources ${cell('time')}: anon ${Math.round((100 * cell('anon_mb')) / cell('mem_max_mb'))} % of ${cell('mem_max_mb')} MB, memory pressure ${cell('mem_psi_some60')}, CPU ${cell('cpu_pct')} %`,
    ]
  }),
  ...part(() => [`Usage reports of the owner (last): ${tail(join(STATE_DIR, 'utilization.csv'), 1)[0] ?? 'none'}`]),
  ...part(() => [
    `Credentials: ${
      existsSync('/creds/status') ?
        readdirSync('/creds/status')
          .filter((name) => !name.startsWith('.'))
          .map((name) => `${name} ${read(join('/creds/status', name)).trim().split(/\s/)[0]}`)
          .join(', ')
      : 'no status folder'
    }`,
  ]),
  ...part(() => [
    `Notes that wait for #521: ${pendingNotes()}. Switches: ${SWITCHES.map((name) => `${name} ${switchOn(name) ? 'ON' : 'off'}`).join(', ')}. Hook errors: ${tail(join(CONTROL, 'hook-errors.log'), 1000).length}`,
  ]),
)
console.log(lines.join('\n'))
