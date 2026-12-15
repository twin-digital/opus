import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { checkRequest } from './check.js'
import {
  MAX_TRIES,
  readRequestsFile,
  sentenceFor,
  TrialError,
  type RequestsFile,
  type TrialRequest,
} from './trial-requests.js'
import {
  appendTry,
  assetsOf,
  beforeDir,
  copyPngs,
  countWishes,
  fingerprint,
  hashPieces,
  hasState,
  readState,
  saveOver,
  startDir,
  writeState,
  type RunState,
} from './trial-run.js'

export interface TrialClock {
  now: () => number
  sleep: (ms: number) => Promise<void>
}

export interface StartOptions {
  project: string
  requests?: string
  wishem?: string
  driver?: string
  testLimit?: number
}

export interface DoneOptions {
  quietMs?: number
  quietLimitMs?: number
  pollMs?: number
}

export interface Reply {
  out: string
  exitCode: number
}

const DEFAULT_QUIET_MS = 3000
const DEFAULT_QUIET_LIMIT_MS = 60_000
const DEFAULT_POLL_MS = 250
const DEFAULT_TEST_LIMIT = 600
/**
 * The files that the lead agent puts in the run folder before the start.
 */
const LEAD_FILES = new Set(['run.json', 'dispatch.md', 'designer-guard.log'])
const REQUESTS_NAME = 'requests.json'

const real = (path: string): string => {
  try {
    return realpathSync(path)
  } catch {
    return resolve(path)
  }
}

const isInside = (inner: string, outer: string): boolean => {
  const path = relative(outer, inner)
  return path === '' || (!path.startsWith('..') && !path.startsWith('/'))
}

/**
 * Gives `requests.json` of the nearest folder above the run folder.
 */
const findRequests = (run: string): string => {
  for (let dir = dirname(run); ; dir = dirname(dir)) {
    const file = join(dir, REQUESTS_NAME)
    if (existsSync(file)) {
      return file
    }
    if (dir === dirname(dir)) {
      throw new TrialError(`no ${REQUESTS_NAME} in a folder above the run folder`)
    }
  }
}

const show = (state: RunState, request: TrialRequest, run: string): string =>
  [
    `Request ${String(state.index + 1)}, try ${String(state.tries + 1)} of ${String(MAX_TRIES)}.`,
    request.text,
    `When the work is done, run: wishem-change-trial done ${run}`,
  ].join('\n')

const current = (run: string): { state: RunState; file: RequestsFile; request: TrialRequest | undefined } => {
  const state = readState(run)
  const file = readRequestsFile(state.requests)
  if (file.sha !== state.requestsSha) {
    throw new TrialError('the request file changed after start')
  }
  return { state, file, request: file.requests.at(state.index) }
}

/**
 * Keeps a copy of the start pieces and shows request 1. A second start with the same project and request file
 * shows the open request and changes nothing.
 */
export const start = (run: string, options: StartOptions, clock: TrialClock): Reply => {
  const project = real(options.project)
  const runPath = real(run)
  const requests = real(options.requests ?? findRequests(runPath))
  if (!existsSync(assetsOf(project))) {
    throw new TrialError(`${project} is not a project: it has no ${assetsOf(project)}`)
  }
  if (isInside(requests, project) || isInside(requests, runPath)) {
    throw new TrialError('the request file must be outside the project and the run folder')
  }
  const file = readRequestsFile(requests)
  if (hasState(runPath)) {
    const { state, request } = current(runPath)
    if (state.project !== project || state.requests !== requests) {
      throw new TrialError(`${runPath} has a run of another project or request file`)
    }
    return {
      exitCode: 0,
      out: request === undefined ? 'No request is left.\n' : `${show(state, request, runPath)}\n`,
    }
  }
  if (existsSync(runPath) && readdirSync(runPath).some((name) => !LEAD_FILES.has(name))) {
    throw new TrialError(`${runPath} is not empty`)
  }
  mkdirSync(runPath, { recursive: true })
  copyPngs(assetsOf(project), startDir(runPath))
  copyPngs(assetsOf(project), beforeDir(runPath, 0))
  const state: RunState = {
    version: 1,
    project,
    requests,
    requestsSha: file.sha,
    wishem: options.wishem ?? 'wishem',
    driver: options.driver ?? 'wishem-driver',
    testLimit: options.testLimit ?? DEFAULT_TEST_LIMIT,
    startedAt: clock.now(),
    index: 0,
    tries: 0,
  }
  writeState(runPath, state)
  return { exitCode: 0, out: `${show(state, file.requests[0], runPath)}\n` }
}

export type Quiet = { quiet: true } | { quiet: false; reason: string }

type Agent = { ok: true; busy: boolean } | { ok: false; reason: string }

const DRIVER_LIMIT_MS = 30_000

/**
 * Reads `<driver> state`. The agent is busy, a task works, or a row is saving, when the state says so.
 */
const readAgent = (driver: string, project: string): Agent => {
  const result = spawnSync(driver, ['state', '--project', project], {
    encoding: 'utf8',
    timeout: DRIVER_LIMIT_MS,
    killSignal: 'SIGKILL',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  if (result.error !== undefined || result.status !== 0) {
    const why = result.error?.message ?? result.stderr.trim().split('\n')[0]
    return { ok: false, reason: `the state of the driver cannot be read (${why})` }
  }
  const lines = result.stdout.split('\n')
  if (!lines.some((line) => line === 'agent: busy' || line === 'agent: idle')) {
    return { ok: false, reason: 'the state of the driver has no line "agent:"' }
  }
  const busy = lines.includes('agent: busy') || lines.includes('tasks: working')
  return { ok: true, busy: busy || lines.some((line) => line.endsWith(' [saving]')) }
}

/**
 * Waits until the files of the pictures keep their size and time for `quietMs`, the agent is not busy,
 * no task works, and no row is saving. Gives the reason at the limit, or when the state of the driver cannot be read.
 */
export const waitQuiet = async (
  project: string,
  driver: string,
  options: DoneOptions,
  clock: TrialClock,
): Promise<Quiet> => {
  const quiet = options.quietMs ?? DEFAULT_QUIET_MS
  const limit = options.quietLimitMs ?? DEFAULT_QUIET_LIMIT_MS
  const poll = options.pollMs ?? DEFAULT_POLL_MS
  const began = clock.now()
  let seen = ''
  let since = clock.now()
  const look = (): string | undefined => {
    const agent = readAgent(driver, project)
    if (!agent.ok) {
      return agent.reason
    }
    const next = fingerprint(project)
    if (next !== seen || agent.busy) {
      seen = next
      since = clock.now()
    }
    return undefined
  }
  let problem = look()
  while (problem === undefined && clock.now() - since < quiet) {
    if (clock.now() - began >= limit) {
      return { quiet: false, reason: 'the workbench still writes a picture, or a task works or the agent is busy' }
    }
    await clock.sleep(poll)
    problem = look()
  }
  return problem === undefined ? { quiet: true } : { quiet: false, reason: problem }
}

const runPlayTests = (state: RunState): boolean => {
  const result = spawnSync(state.wishem, ['test', state.project], {
    encoding: 'utf8',
    timeout: state.testLimit * 1000,
    killSignal: 'SIGKILL',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  if (result.error !== undefined && (result.error as NodeJS.ErrnoException).code !== 'ETIMEDOUT') {
    throw new TrialError(`the play tests cannot run: ${result.error.message}`)
  }
  return result.error === undefined && result.status === 0
}

const advance = (run: string, state: RunState): RunState => {
  const index = state.index + 1
  const next: RunState = { ...state, index, tries: 0 }
  copyPngs(assetsOf(state.project), beforeDir(run, index))
  writeState(run, next)
  return next
}

const nextText = (run: string, state: RunState, file: RequestsFile): string => {
  const request = file.requests.at(state.index)
  return request === undefined ? 'No request is left.' : show(state, request, run)
}

/**
 * Runs the play tests and the checks of the open request. It counts no try while the workbench still writes.
 */
export const done = async (run: string, options: DoneOptions, clock: TrialClock): Promise<Reply> => {
  const { state, file, request } = current(run)
  if (request === undefined) {
    throw new TrialError('no request is left')
  }
  const settled = await waitQuiet(state.project, state.driver, options, clock)
  if (!settled.quiet) {
    return {
      exitCode: 2,
      out: `Done is not counted: ${settled.reason}. No try is counted. Wait, then run done again.\n`,
    }
  }
  const testsPass = runPlayTests(state)
  const result = checkRequest({
    startDir: startDir(run),
    beforeDir: beforeDir(run, state.index),
    afterDir: assetsOf(state.project),
    request: { id: request.id, rules: request.rules },
  })
  const pass = testsPass && result.pass
  const tryNumber = state.tries + 1
  const failures =
    testsPass ? result.failures : [{ rule: 'play-tests', message: 'a play test failed' }, ...result.failures]
  const line = {
    at: new Date(clock.now()).toISOString(),
    request: request.id,
    try: tryNumber,
    pass,
    damage: result.damage,
    failures,
    pieces: hashPieces(assetsOf(state.project)),
  }
  const head = `Request ${String(state.index + 1)}`
  if (pass) {
    appendTry(run, line)
    return {
      exitCode: 0,
      out: `${head} passed at try ${String(tryNumber)}.\n\n${nextText(run, advance(run, state), file)}\n`,
    }
  }
  const sentence = sentenceFor(
    request,
    file,
    failures.map((failure) => failure.key ?? failure.rule),
    result.damage,
  )
  if (tryNumber < MAX_TRIES) {
    appendTry(run, line)
    writeState(run, { ...state, tries: tryNumber })
    return { exitCode: 0, out: `${sentence}\n${head}, try ${String(tryNumber + 1)} of ${String(MAX_TRIES)}.\n` }
  }
  const replaced = saveOver(request.references, assetsOf(state.project))
  appendTry(run, { ...line, replaced, afterReplacement: hashPieces(assetsOf(state.project)) })
  const next = advance(run, state)
  return {
    exitCode: 0,
    out: `${sentence}\n${head} failed after ${String(MAX_TRIES)} tries. The pieces of the reference are in the project.\n\n${nextText(run, next, file)}\n`,
  }
}

/**
 * Shows the open request number, the try, and the limits that are left. It shows no later request.
 */
export const status = (run: string, clock: TrialClock): Reply => {
  const { state, file, request } = current(run)
  const minutes = Math.max(0, Math.ceil(file.limits.minutes - (clock.now() - state.startedAt) / 60_000))
  const wishes = Math.max(0, file.limits.wishes - countWishes(state.project))
  const limits = `Minutes left: ${String(minutes)}. Wishes left: ${String(wishes)}.`
  const head =
    request === undefined ? 'No request is left.' : (
      `Request ${String(state.index + 1)}, try ${String(state.tries + 1)} of ${String(MAX_TRIES)}.`
    )
  return { exitCode: 0, out: `${head}\n${limits}\n` }
}
