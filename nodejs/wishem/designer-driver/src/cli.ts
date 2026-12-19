import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { closeSync, mkdirSync, openSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseCommand, UsageError, USAGE, type ParsedCommand } from './args.js'
import { cleanupSession, removeOrphanContainers } from './cleanup.js'
import { callSession } from './client.js'
import type { CallResult, SessionFile } from './index.js'
import type { PageHostOptions } from './page-host.js'
import {
  appendCommand,
  containerName,
  findProject,
  isLive,
  readSession,
  sessionFolder,
  writeSession,
  type CommandLine,
} from './session-file.js'

export interface CliIo {
  out: (text: string) => void
  err: (text: string) => void
}

const processIo: CliIo = {
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
}

const POLL_MS = 250
const LOG_LINES = 20

const sleep = (ms: number) =>
  new Promise<void>((resolveSleep) => {
    setTimeout(resolveSleep, ms)
  })

const logTail = (project: string): string => {
  try {
    const lines = readFileSync(join(sessionFolder(project), 'session.log'), 'utf8')
      .trimEnd()
      .split('\n')
    return `${lines.slice(-LOG_LINES).join('\n')}\n`
  } catch {
    return ''
  }
}

const readSessionSafe = (project: string): SessionFile | undefined => {
  try {
    return readSession(project)
  } catch {
    return undefined
  }
}

const print = (io: CliIo, result: CallResult): number => {
  if (result.out !== '') {
    io.out(result.out)
  }
  if (result.err !== undefined) {
    io.err(`${result.err}\n`)
  }
  return result.exitCode
}

const runOpen = async (parsed: Extract<ParsedCommand, { command: 'open' }>, io: CliIo): Promise<number> => {
  let project: string
  try {
    project = realpathSync(resolve(process.cwd(), parsed.project))
    if (!statSync(project).isDirectory()) {
      throw new Error('not a folder')
    }
  } catch {
    io.err(`open: ${parsed.project} is not a folder\n`)
    return 1
  }
  const existing = readSessionSafe(project)
  if (existing !== undefined && isLive(existing.sessionPid)) {
    io.err(`open: ${project} has an open session; run close first\n`)
    return 1
  }
  let work: string | undefined
  if (parsed.work !== undefined) {
    work = resolve(process.cwd(), parsed.work)
    try {
      mkdirSync(work, { recursive: true })
    } catch (error) {
      io.err(`open: cannot make the work folder ${work}: ${error instanceof Error ? error.message : String(error)}\n`)
      return 1
    }
  }
  await cleanupSession(project)
  await removeOrphanContainers()

  const options: PageHostOptions = {
    token: randomBytes(32).toString('hex'),
    container: containerName(project),
    width: parsed.width,
    startLimit: parsed.startLimit,
    ...(parsed.wishem === undefined ? {} : { wishem: parsed.wishem }),
    ...(parsed.port === undefined ? {} : { port: parsed.port }),
    ...(parsed.hubPort === undefined ? {} : { hubPort: parsed.hubPort }),
    ...(work === undefined ? {} : { work }),
  }
  mkdirSync(sessionFolder(project), { recursive: true, mode: 0o700 })
  const log = openSync(join(sessionFolder(project), 'session.log'), 'w')
  const sessionFile = join(dirname(fileURLToPath(import.meta.url)), 'session.js')
  const child = spawn(process.execPath, [sessionFile, project, JSON.stringify(options)], {
    detached: true,
    stdio: ['ignore', log, log],
  })
  closeSync(log)
  child.unref()
  const sessionPid = child.pid
  if (sessionPid === undefined) {
    io.err('open: the session process did not start\n')
    return 1
  }
  writeSession({
    version: 1,
    state: 'starting',
    project,
    token: options.token,
    sessionPid,
    container: options.container,
    ...(work === undefined ? {} : { work }),
    startedAt: new Date().toISOString(),
  })

  const end = Date.now() + parsed.startLimit * 1000
  for (;;) {
    const session = readSessionSafe(project)
    if (session?.state === 'open' && session.url !== undefined) {
      io.out(`open: ${session.url}\n`)
      return 0
    }
    if (session?.state === 'failed' || !isLive(sessionPid)) {
      const reason = session?.reason ?? 'the session process ended before the page opened'
      await cleanupSession(project)
      io.err(`${logTail(project)}open: ${reason}\n`)
      return 1
    }
    if (Date.now() >= end) {
      await cleanupSession(project)
      io.err(`${logTail(project)}open: the session did not start in ${String(parsed.startLimit)} s\n`)
      return 1
    }
    await sleep(POLL_MS)
  }
}

const runClose = async (project: string, io: CliIo): Promise<number> => {
  const session = readSessionSafe(project)
  if (session?.endpoint !== undefined && isLive(session.sessionPid)) {
    try {
      await callSession(session, 'close', {})
    } catch {
      // The cleanup below stops the session.
    }
  }
  await cleanupSession(project)
  io.out('close: done\n')
  return 0
}

const bodyOf = (parsed: ParsedCommand, work: string | undefined): object => {
  const { command: _command, ...rest } = parsed
  const body: Record<string, unknown> = { ...rest }
  delete body.project
  if (parsed.command === 'shot') {
    body.file = resolve(work ?? process.cwd(), parsed.file)
  }
  return body
}

const runCall = async (
  parsed: Exclude<ParsedCommand, { command: 'open' }>,
  project: string,
  io: CliIo,
): Promise<number> => {
  const session = readSessionSafe(project)
  const { command } = parsed
  if (session === undefined || !isLive(session.sessionPid)) {
    io.err(`${command}: no open session for ${project}\n`)
    return 1
  }
  if (session.endpoint === undefined) {
    io.err(
      session.state === 'failed' ?
        `${command}: the session failed: ${session.reason ?? 'unknown reason'}\n`
      : `${command}: the session is not open yet\n`,
    )
    return 1
  }
  try {
    return print(io, await callSession(session, command, bodyOf(parsed, session.work)))
  } catch (error) {
    io.err(`${command}: ${error instanceof Error ? error.message : String(error)}\n`)
    return 1
  }
}

const commandLine = (parsed: ParsedCommand, exitCode: number): CommandLine => ({
  at: new Date().toISOString(),
  command: parsed.command,
  ...(parsed.command === 'click' ? { label: parsed.label } : {}),
  ...(parsed.command === 'key' ? { key: parsed.key } : {}),
  ...(parsed.command === 'wish' ? { words: parsed.text.split(/\s+/).filter((word) => word !== '').length } : {}),
  exitCode,
})

const logCommand = (parsed: ParsedCommand, project: string, exitCode: number, io: CliIo): void => {
  try {
    appendCommand(project, commandLine(parsed, exitCode))
  } catch (error) {
    io.err(`wishem-driver: cannot write the command log: ${error instanceof Error ? error.message : String(error)}\n`)
  }
}

/**
 * Runs one command and returns its exit code:
 * 0 done, 1 error or refusal, 2 the limit of `wait-reply`, 3 a question of `wait-reply`.
 */
export const runCli = async (argv: string[], io: CliIo = processIo): Promise<number> => {
  if (argv.length === 1 && (argv[0] === '--help' || argv[0] === 'help')) {
    io.out(USAGE)
    return 0
  }
  let parsed: ParsedCommand
  try {
    parsed = parseCommand(argv)
  } catch (error) {
    if (error instanceof UsageError) {
      io.err(`wishem-driver: ${error.message}\n${USAGE}`)
      return 1
    }
    throw error
  }
  if (parsed.command === 'open') {
    const code = await runOpen(parsed, io)
    try {
      logCommand(parsed, realpathSync(resolve(process.cwd(), parsed.project)), code, io)
    } catch {
      // The folder is not there: no log.
    }
    return code
  }
  let project: string
  try {
    project = findProject({
      ...(parsed.project === undefined ? {} : { project: parsed.project }),
      env: process.env,
      cwd: process.cwd(),
    })
  } catch {
    io.err(`${parsed.command}: the project folder is not there\n`)
    return 1
  }
  const code = await (parsed.command === 'close' ? runClose(project, io) : runCall(parsed, project, io))
  logCommand(parsed, project, code, io)
  return code
}
