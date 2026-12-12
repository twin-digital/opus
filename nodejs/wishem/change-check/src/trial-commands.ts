import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, realpathSync } from 'node:fs'
import { relative, resolve } from 'node:path'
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
  requests: string
  wishem?: string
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
  const requests = real(options.requests)
  const runPath = real(run)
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
  if (existsSync(runPath) && readdirSync(runPath).length > 0) {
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
    testLimit: options.testLimit ?? DEFAULT_TEST_LIMIT,
    startedAt: clock.now(),
    index: 0,
    tries: 0,
  }
  writeState(runPath, state)
  return { exitCode: 0, out: `${show(state, file.requests[0], runPath)}\n` }
}

/**
 * Waits until the files of the pictures keep their size and time for `quietMs`. Gives false at the limit.
 */
export const waitQuiet = async (project: string, options: DoneOptions, clock: TrialClock): Promise<boolean> => {
  const quiet = options.quietMs ?? DEFAULT_QUIET_MS
  const limit = options.quietLimitMs ?? DEFAULT_QUIET_LIMIT_MS
  const poll = options.pollMs ?? DEFAULT_POLL_MS
  const began = clock.now()
  let seen = fingerprint(project)
  let since = clock.now()
  while (clock.now() - since < quiet) {
    if (clock.now() - began >= limit) {
      return false
    }
    await clock.sleep(poll)
    const next = fingerprint(project)
    if (next !== seen) {
      seen = next
      since = clock.now()
    }
  }
  return true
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
  if (!(await waitQuiet(state.project, options, clock))) {
    return {
      exitCode: 2,
      out: 'The workbench still writes a picture. No try is counted. Wait, then run done again.\n',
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
    failures.map((failure) => failure.rule),
    result.damage,
  )
  if (tryNumber < MAX_TRIES) {
    appendTry(run, line)
    writeState(run, { ...state, tries: tryNumber })
    return { exitCode: 0, out: `${sentence}\n${head}, try ${String(tryNumber + 1)} of ${String(MAX_TRIES)}.\n` }
  }
  const replaced = saveOver(request.references, assetsOf(state.project))
  appendTry(run, { ...line, replaced, pieces: hashPieces(assetsOf(state.project)) })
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
