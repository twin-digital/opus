#!/usr/bin/env node
// The web page of the owner for the control folder and the mail. Usage: node control-ui.mjs [--port <n>]
// It listens on 127.0.0.1 only. Each write needs the token that the start prints. Stop it with Ctrl-C.
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as lib from './control-lib.mjs'
import { makeMetrics } from './metrics-lib.mjs'
import * as mail from './mail-lib.mjs'
import { applyControl, orderLine, readControl, setOrder, setPaused } from './milestone-control.mjs'
import { makeWork, readSnapshot, refetchGithub, REPO } from './work-lib.mjs'

let metrics = null
const getMetrics = () => (metrics ??= makeMetrics(lib.STATE_DIR))
let work = null
const getWork = () => (work ??= makeWork())

const WHO = 'owner (page)'
const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '')
const doc = ({ file, meta, body, error }) => ({ file, meta, body, error })

/** One hint for each value of `limits.json`. The page shows it below the key. */
export const LIMIT_HINTS = {
  'caps.implementers':
    'The implementation slots: the most subagents that build changes at one time (subleads, implementers, fixers, task reviews, finishers).',
  'caps.total':
    'The most subagents of each kind at one time. It includes the Fable slots, the reviews, and the delegation agents.',
  'caps.fableSlots':
    'The slots for issues with the label agent:fable. They are separate from the implementation slots, and they count in the total.',
  'caps.milestoneSlot': 'One more slot for the milestone [WSH] Token use. It does not count in the other caps.',
  'caps.uiRuns':
    'The most UI test runs (test:ui or Playwright) at one time. The lead gives the run to one agent by name.',
  heavySlots:
    'The most lint, type check, test, and build commands that run at one time through heavy.mjs, from 1 to 4. The file heavy-slots can give a lower number.',
  testWorkers: 'The most vitest workers of one test run.',
  'stops.anonPct': 'No dispatch when the anon memory of the container is at or above this percent of its limit.',
  'stops.memoryPsi':
    'No dispatch when the memory pressure of the last 60 seconds (mem_psi_some60) is at or above this value.',
  'stops.minFreeGb': 'No dispatch when /tmp has less free space than this, in GB.',
  'stops.maxLogAgeMinutes': 'No dispatch when the last line of the resource log is older than this, in minutes.',
  'pace.targetUnitsPerHour':
    'The target of the token pace, in weighted units for each hour. The lead measures it each 4 hours.',
  'pace.slotDownAbove': 'Above this pace, the lead uses one implementation slot less.',
  'pace.slotUpBelow': 'Below this pace, the lead uses one implementation slot more, inside the caps.',
  'pace.weekEnd': 'The time (UTC) at which the weekly token limit must be used up.',
  'notify.mailToOwner':
    'true: a mail to the concierge can send a notice to your phone, at most one for each notify.minIntervalMinutes.',
  'notify.minIntervalMinutes':
    'The shortest time between two mail notices, in minutes. The next notice gives the count of all mail that waits.',
  'notify.urgentBypass': 'true: a mail with the priority now sends its notice at once, also inside the interval.',
  'ui.port': 'The port of this page. A change applies at the next start of the page.',
  'gates.G1': 'true: a final-review dispatch needs a gate record "pass" of review-gate.mjs for the head commit.',
  'gates.G2':
    'true: a fixer dispatch that names a Critical or Important finding needs a rulings file of the change, or a line No-ruling in the brief.',
  'gates.G3': 'true: land.mjs needs a rulings file for the close of an issue of the milestone [WSH] CI Stability.',
  'gates.hookCheck':
    'true: the hook runs dispatch-check.mjs with the line Check of the brief at each dispatch of the lead agent. false: the lead runs dispatch-check.mjs itself.',
  'gates.G4':
    'true: the hook refuses an Edit, a Write, a MultiEdit, or a NotebookEdit of the lead session in the control folder.',
}

const alive = (name) =>
  spawnSync('pgrep', ['-f', `^claude .*--name ${name}`], { encoding: 'utf8' })
    .stdout.trim()
    .split('\n')
    .filter(Boolean)
/** Returns the start commands of the two sessions, and whether each session runs. */
export const sessions = () => [
  {
    name: 'The lead',
    pids: alive('wishem-lead'),
    notes: [
      'Run it in a terminal of the devcontainer. Only one lead session runs at one time.',
      'Start a new session. Do not use --resume: the lead sheet holds the state, and the resume hook gives it to the session.',
      'Do not type in this terminal after the start. Talk with the concierge.',
    ],
    command: `cd /workspace/opus\nclaude --model claude-sonnet-5-5 \\\n  --settings ${join(lib.STATE_DIR, 'lead-settings.json')} \\\n  --name wishem-lead \\\n  "Continue as the Wishem lead agent."`,
  },
  {
    name: 'The concierge',
    pids: alive('wishem-concierge'),
    notes: [
      'Run it in a second terminal. It is idle between your requests, so it costs nothing while you are away.',
      'Each request starts with a status block. Use /clear between topics.',
    ],
    command: `cd ${join(lib.STATE_DIR, 'concierge')}\nclaude --settings ${join(lib.STATE_DIR, 'concierge-settings.json')} --name wishem-concierge`,
  },
  {
    name: 'This page',
    pids: [String(process.pid)],
    notes: ['The start prints the address with the token for the writes. Stop it with Ctrl-C.'],
    command: `node ${join(import.meta.dirname, 'control-ui.mjs')}`,
  },
]

/** Returns the full state that the page shows. */
export const state = () => ({
  limits: lib.readLimits(),
  limitHints: LIMIT_HINTS,
  rules: lib.readRules().map((rule) => ({ ...doc(rule), faults: lib.ruleFaults(rule) })),
  due: lib.dueStatus().map(({ id, on, done, next, due, body, meta }) => ({ id, on, done, next, due, body, meta })),
  mail: Object.fromEntries(
    mail.READERS.map((reader) => [
      reader,
      mail.waiting(reader).map((item) => ({ ...doc(item), age: mail.ageMinutes(item) })),
    ]),
  ),
  mailLog: read(join(mail.MAIL, 'log.csv')).trimEnd().split('\n').filter(Boolean).slice(-15),
  switches: Object.fromEntries(lib.SWITCHES.map((name) => [name, lib.switchOn(name)])),
  changes: read(join(lib.CONTROL, 'changes.log')).trimEnd().split('\n').filter(Boolean).slice(-30),
  experiments: read(join(lib.CONTROL, 'experiments.md')),
  sessions: sessions(),
  status: spawnSync(process.execPath, [join(import.meta.dirname, 'concierge-status.mjs')], {
    encoding: 'utf8',
    timeout: 8000,
  }).stdout,
  pendingNotes: lib.pendingNotes(),
  faults: lib.checkControl(),
})

const findMilestone = (number) => {
  const milestone = readSnapshot()?.milestones?.find((item) => item.number === Number(number))
  if (!milestone) throw new Error(`no open milestone ${number} in the work snapshot`)
  return milestone
}
const MILESTONE_RULE = 'R-029'
const tellLead = (body) =>
  `mail ${mail.send({ from: 'concierge', to: 'lead', kind: 'rule', ref: MILESTONE_RULE, body: `${body} The owner did this on the page; see ${MILESTONE_RULE} and control/milestones.json.` })}`

// A series of order changes gives one log line, one note, and one mail.
const orderQuiet = () => Number(process.env.WISHEM_ORDER_QUIET_MS ?? 30_000)
let orderTimer = null
const sendOrder = () => {
  try {
    const line = orderLine(applyControl(readSnapshot()?.milestones ?? [], readControl()))
    tellLead(`The owner changed the priority order. ${line}`)
    lib.commit(WHO, `milestone order: ${readControl().order.join(', ')}`)
  } catch (error) {
    console.error(`order mail failed: ${error.message}`)
  }
}

/** The writes of the page. Each one returns a short text for the owner. */
export const actions = {
  limit: ({ path, value }) => {
    const { old, next } = lib.setLimit(path, value)
    return `${path}: ${old} -> ${next}; note ${lib.commit(WHO, `limit ${path}: ${old} -> ${next}`)}`
  },
  rule: ({ id, title, to, roles, until, source, body }) => {
    const old = lib.readRules().find((rule) => rule.meta?.id === id)
    if (id && !old) throw new Error(`no rule ${id}`)
    const meta = {
      id: id || lib.nextRuleId(),
      title,
      to,
      roles: roles || 'all',
      since: old?.meta.since ?? lib.now(),
      source: source || old?.meta.source || WHO,
      until: until || 'none',
    }
    lib.saveRule(meta, body ?? '')
    return `${meta.id} saved; note ${lib.commit(WHO, `rule ${meta.id} ${old ? 'changed' : 'added'}: ${title}`, body)}`
  },
  'rule-expire': ({ id }) => {
    const rule = lib.expireRule(id)
    return `${id} moved to rules/expired/; note ${lib.commit(WHO, `rule ${id} removed: ${rule.meta.title}`)}`
  },
  due: ({ id, every, at, on, body }) => {
    lib.saveDue({ id, ...(every ? { every } : { at }), on: String(on) }, body ?? '')
    return `due item ${id} saved; note ${lib.commit(WHO, `due item ${id}: ${every ? `every ${every}` : `at ${at}`}, ${on ? 'on' : 'off'}`)}`
  },
  'due-done': ({ id }) => {
    if (!lib.dueStatus().some((item) => item.id === id)) throw new Error(`no due item ${id}`)
    lib.finishDue(id, WHO)
    return `${id} done`
  },
  'mail-send': ({ kind, priority, ref, body }) =>
    `sent ${mail.send({ from: 'owner', to: 'lead', kind, priority, ref, body })}`,
  'mail-ack': ({ id, note }) => {
    mail.ack(id, 'concierge', note ?? 'acked by the owner on the page')
    return `acked ${id}`
  },
  'milestone-pause': ({ number, paused }) => {
    const milestone = findMilestone(number)
    setPaused(milestone.number, Boolean(paused), WHO)
    const what = `milestone ${milestone.number} ${paused ? 'paused' : 'resumed'}`
    return `${what}; ${tellLead(`${what} (${milestone.title}). ${paused ? 'Start no new task, issue, or change in it. Let running work finish.' : 'Schedule it again in its order.'}`)}; note ${lib.commit(WHO, what)}`
  },
  'milestone-order': ({ order }) => {
    setOrder((order ?? []).map(Number))
    clearTimeout(orderTimer)
    orderTimer = setTimeout(sendOrder, orderQuiet())
    return `order saved; the lead gets it ${orderQuiet() / 1000} s after your last change`
  },
  'milestone-release': ({ number }) => {
    const milestone = findMilestone(number)
    if (!milestone.marker) throw new Error(`milestone ${milestone.number} has no marker issue`)
    if (milestone.released) throw new Error(`milestone ${milestone.number} is already released`)
    const result = spawnSync(
      'gh',
      ['api', '-X', 'POST', `repos/${REPO}/issues/${milestone.marker}/labels`, '-f', 'labels[]=autonomous:ready'],
      { encoding: 'utf8', timeout: 30_000, env: { ...process.env, GH_ORG: 'twin-digital' } },
    )
    if (result.status !== 0)
      throw new Error(`gh: ${(result.stderr || result.error?.message || 'failed').trim().split('\n')[0]}`)
    refetchGithub()
    const what = `milestone ${milestone.number} released: autonomous:ready on #${milestone.marker}`
    return `${what}; ${tellLead(`The owner released milestone ${milestone.number} (${milestone.title}) on the page: autonomous:ready is on #${milestone.marker}.`)}; note ${lib.commit(WHO, what)}`
  },
  switch: ({ name, on }) => {
    lib.setSwitch(name, Boolean(on), WHO)
    return `${name} ${on ? 'on' : 'off'}; note ${lib.commit(WHO, `switch ${name} ${on ? 'on' : 'off'}`)}`
  },
}

/** Returns the server. `token` protects each write. */
export const makeServer = (token, port) =>
  createServer((request, response) => {
    const send = (code, type, text) =>
      response.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }).end(text)
    const json = (code, value) => send(code, 'application/json', JSON.stringify(value))
    // A page of a different site cannot reach the server through a name that points to this address.
    if (!new RegExp(`^(127\\.0\\.0\\.1|localhost):${port}$`).test(request.headers.host ?? ''))
      return send(403, 'text/plain', 'wrong host')
    const { pathname } = new URL(request.url, 'http://localhost')
    try {
      if (request.method === 'GET' && pathname === '/')
        return send(200, 'text/html; charset=utf-8', readFileSync(join(import.meta.dirname, 'control-ui.html'), 'utf8'))
      if (request.method === 'GET' && pathname === '/api/state') return json(200, state())
      if (request.method === 'GET' && pathname === '/api/metrics') return json(200, getMetrics().get())
      if (request.method === 'GET' && pathname === '/api/work') return json(200, getWork().get())
      const name = /^\/api\/([a-z-]+)$/.exec(pathname)?.[1]
      if (request.method !== 'POST' || !(name in actions)) return send(404, 'text/plain', 'not found')
      if (request.headers['x-token'] !== token)
        return json(403, { error: 'wrong token: open the address that the start of control-ui.mjs printed' })
      let text = ''
      request.on('data', (chunk) => (text += chunk))
      request.on('end', () => {
        try {
          json(200, { ok: actions[name](JSON.parse(text || '{}')) })
        } catch (error) {
          json(400, { error: error.message })
        }
      })
    } catch (error) {
      json(500, { error: error.message })
    }
  })

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf('--port')
  const port = Number(at > 0 ? process.argv[at + 1] : (lib.readLimits().ui?.port ?? 4790))
  const token = randomBytes(12).toString('hex')
  getMetrics().start()
  getWork().start()
  makeServer(token, port)
    .on('error', (error) => {
      console.error(
        error.code === 'EADDRINUSE' ?
          `control-ui.mjs: port ${port} is in use. A page server runs already, or give --port <n>.`
        : `control-ui.mjs: ${error.message}`,
      )
      process.exit(1)
    })
    .listen(port, '127.0.0.1', () => console.log(`Wishem control page: http://127.0.0.1:${port}/?token=${token}`))
}
