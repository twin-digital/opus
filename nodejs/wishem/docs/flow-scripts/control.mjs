#!/usr/bin/env node
// The control folder of the two-agent model. Usage: node control.mjs <command>
//   rules [--role <role> | --lead]     one line for each rule, or the block that a role or the lead gets
//   rule <id>                          one rule in full
//   rule-add --title <t> --to <brief|lead|both> [--roles <list>] [--until <time>] --source <s> --by <who> <text>
//   rule-expire <id> --by <who>
//   limits                             the limits
//   limit <path> <value> --by <who>    set one value, for example: limit caps.total 8 --by owner
//   switch <hold|hook-off> <on|off> --by <who>
//   gates                              each gate with its current values and its switch
//   check                              the faults of the folder (exit 1 when one exists), and one line `DIFFERS ...`
//                                      for each number of limits.json that differs from autonomous-flow.md
//   commit --by <who> <what>           record a change that was made by hand: the log line and the #521 note
//   note <text>                        post one note on #521 (it waits in pending-notes/ when GitHub does not answer)
//   notes-flush                        post the notes that wait
//   drain start --by <who> [--hours <1-24>] [--session <id>]   start the drain of a lead session (default 4 hours)
//   drain status                       the state of the drain, its agents and land runs
//   drain end --by <who> [--now]       move the drain file to drain-done; --now sets the stop signal and keeps the file
//   drain cancel --by <who>            remove the drain file
import { existsSync, mkdirSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { list } from './frontmatter.mjs'
import * as lib from './control-lib.mjs'
import { gateLines } from './gates.mjs'
import { flowDifferences, loadLimits, readFlowFile } from './limits.mjs'
import { dispatchRole } from './role.mjs'
import { currentSession } from './capacity.mjs'
import { drainStatus, markEmpty } from './drain-status.mjs'
import { processMatches, readDrain, readLeadPids, transcriptFile, writeDrain } from './drain-lib.mjs'

const { values: flag, positionals } = parseArgs({
  allowPositionals: true,
  options: Object.fromEntries(
    ['role', 'title', 'to', 'roles', 'until', 'source', 'by', 'hours', 'session']
      .map((name) => [name, { type: 'string' }])
      .concat([
        ['lead', { type: 'boolean' }],
        ['now', { type: 'boolean' }],
      ]),
  ),
})
const [command, ...rest] = positionals
const fail = (text) => {
  console.error(`control.mjs: ${text}`)
  process.exit(1)
}
const by = () => flag.by ?? fail('give --by <owner|concierge|lead>')

const drainLines = (status) => [
  ...status.claims.map((claim) => `agent ${claim.role} ${claim.id} #${claim.issue} ${claim.slot}`),
  ...status.lands.map((issue) => `land #${issue}`),
]

const drainCommands = {
  start: () => {
    const who = by()
    const existing = readDrain()
    if (existing) fail(`a drain exists for the session ${existing.session}: run drain status`)
    const hours = Number(flag.hours ?? 4)
    if (!Number.isInteger(hours) || hours < 1 || hours > 24) fail('--hours is an integer from 1 to 24')
    const session = flag.session ?? currentSession() ?? fail('no session is known: give --session <id>')
    if (!existsSync(transcriptFile(session))) fail(`no transcript ${transcriptFile(session)}`)
    if (!processMatches(process.env.WISHEM_PROC_DIR ?? '/proc', readLeadPids()[session]))
      fail(`session ${session} has no live process record: make one dispatch after the flow-main refresh`)
    const since = Date.now()
    const drain = {
      session,
      since: new Date(since).toISOString().replace(/\.\d+Z$/, 'Z'),
      until: new Date(since + hours * 3_600_000).toISOString().replace(/\.\d+Z$/, 'Z'),
      by: who,
    }
    writeDrain(drain)
    console.log(`drain started: session ${session} until ${drain.until}`)
    console.log(`note ${lib.commit(who, `drain started: session ${session} until ${drain.until}`)}`)
  },
  status: () => {
    const status = drainStatus({ proc: process.env.WISHEM_PROC_DIR ?? '/proc' })
    if (!status) return console.log('no drain')
    markEmpty(status)
    const { drain } = status
    console.log(`DRAIN ${status.state} session ${drain.session} since ${drain.since} until ${drain.until}`)
    for (const line of drainLines(status)) console.log(line)
    if (drain.stop) console.log('STOP NOW')
  },
  end: () => {
    const who = by()
    const status = drainStatus({ proc: process.env.WISHEM_PROC_DIR ?? '/proc' }) ?? fail('no drain exists')
    const { drain } = status
    if (flag.now) {
      writeDrain({ ...drain, stop: new Date().toISOString().replace(/\.\d+Z$/, 'Z') })
      console.log(`drain stop now: session ${drain.session}`)
      return console.log(`note ${lib.commit(who, `drain stop now: session ${drain.session}`)}`)
    }
    const lines = drainLines(status)
    if (['active', 'past-limit'].includes(status.state) && lines.length > 0) {
      const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
      fail(
        `the drain has ${plural(status.claims.length, 'live agent')} and ${plural(status.lands.length, 'land run')}: wait, or give --now\n${lines.join('\n')}`,
      )
    }
    const done = join(lib.CONTROL, 'drain-done')
    mkdirSync(done, { recursive: true })
    renameSync(join(lib.CONTROL, 'drain.json'), join(done, `${drain.since}.json`))
    console.log(`drain ended: session ${drain.session}`)
    console.log(`note ${lib.commit(who, `drain ended: session ${drain.session}`)}`)
  },
  cancel: () => {
    const who = by()
    let drain = null
    try {
      drain = readDrain()
    } catch {
      drain = {}
    }
    if (drain === null) fail('no drain exists')
    const text =
      typeof drain === 'object' && typeof drain.session === 'string' ?
        `drain cancelled: session ${drain.session}`
      : 'drain cancelled: the drain file was unreadable'
    writeDrain(null)
    console.log(text)
    console.log(`note ${lib.commit(who, text)}`)
  },
}

const commands = {
  drain: () => (drainCommands[rest[0]] ?? fail('usage: drain <start|status|end|cancel> --by <who>'))(),
  rules: () => {
    if (flag.role) {
      const role = dispatchRole({ agent: flag.role, brief: `Role: ${flag.role}` })
      return console.log(lib.briefBlock(role) || `no rule for the role ${role}`)
    }
    if (flag.lead)
      return console.log(
        lib
          .rulesFor('lead')
          .map((rule) => `- ${rule.meta.id} ${rule.meta.title}: ${rule.body.replace(/\s*\n\s*/g, ' ')}`)
          .join('\n') || 'no rule for the lead',
      )
    for (const rule of lib.readRules()) {
      console.log(
        rule.error ?
          `FAULT ${rule.file}: ${rule.error}`
        : `${rule.meta.id} [${rule.meta.to}; ${rule.meta.to === 'lead' ? 'lead' : list(rule.meta.roles).join(',')}; until ${rule.meta.until}] ${rule.meta.title}`,
      )
    }
  },
  rule: () => {
    const rule = lib.readRules().find((item) => item.meta?.id === rest[0]) ?? fail(`no rule ${rest[0]}`)
    console.log(
      `${rule.file}\n${Object.entries(rule.meta)
        .map(([key, value]) => `${key}: ${value}`)
        .join('\n')}\n\n${rule.body}`,
    )
  },
  'rule-add': () => {
    const who = by()
    const meta = {
      id: lib.nextRuleId(),
      title: flag.title,
      to: flag.to,
      roles: flag.roles ?? 'all',
      since: lib.now(),
      source: flag.source,
      until: flag.until ?? 'none',
    }
    const file = lib.saveRule(meta, rest.join(' '))
    console.log(
      `${meta.id} written: ${file}; note ${lib.commit(who, `rule ${meta.id} added: ${meta.title}`, rest.join(' '))}`,
    )
  },
  'rule-expire': () => {
    const who = by()
    const rule = lib.expireRule(rest[0])
    console.log(
      `${rest[0]} moved to rules/expired/; note ${lib.commit(who, `rule ${rest[0]} removed: ${rule.meta.title}`)}`,
    )
  },
  limits: () => console.log(JSON.stringify(lib.readLimits(), null, 2)),
  limit: () => {
    const who = by()
    const { old, next } = lib.setLimit(rest[0], rest[1])
    console.log(`${rest[0]}: ${old} -> ${next}; note ${lib.commit(who, `limit ${rest[0]}: ${old} -> ${next}`)}`)
  },
  switch: () => {
    if (!['on', 'off'].includes(rest[1])) fail('usage: switch <hold|hook-off> <on|off> --by <who>')
    const who = by()
    lib.setSwitch(rest[0], rest[1] === 'on', who)
    console.log(`${rest[0]} ${rest[1]}; note ${lib.commit(who, `switch ${rest[0]} ${rest[1]}`)}`)
  },
  gates: () => console.log(gateLines().join('\n')),
  check: () => {
    const faults = lib.checkControl()
    console.log(faults.length === 0 ? 'CONTROL ok' : faults.join('\n'))
    for (const line of flowDifferences(loadLimits().limits, readFlowFile())) console.log(line)
    process.exitCode = faults.length === 0 ? 0 : 1
  },
  commit: () => console.log(`note ${lib.commit(by(), rest.join(' ') || fail('give the text of the change'))}`),
  note: () => {
    const result = lib.note(rest.join(' ') || fail('give the text of the note'))
    console.log(`note ${result}`)
    process.exitCode = result.startsWith('refused') ? 1 : 0
  },
  'notes-flush': () => {
    const { posted, left } = lib.flushNotes()
    console.log(`notes posted ${posted}, left ${left}`)
  },
}
if (!(command in commands))
  fail(
    'usage: node control.mjs <rules|rule|rule-add|rule-expire|limits|limit|switch|gates|check|commit|note|notes-flush|drain>',
  )
try {
  commands[command]()
} catch (error) {
  fail(error.message)
}
