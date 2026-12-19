import { execFile } from 'node:child_process'
import { createHash, randomInt } from 'node:crypto'
import { access, constants, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { delimiter, isAbsolute, join, resolve } from 'node:path'
import { writePng } from '@thrashplay/wishem-art-judge'
import { readAssetSlots } from '@thrashplay/wishem-trial-game'
import type { CliIo } from './cli.js'
import { RunError } from './config.js'
import { classifyReadRefusal, startDesigner, type ReadCall } from './designer.js'
import { copyPictures } from './pictures.js'
import { readRun } from './run.js'
import { readState } from './submit.js'

export type Colour = 'red' | 'green' | 'blue' | 'yellow'

/**
 * The record of a preflight, as `private/preflight.json` holds it.
 */
export interface PreflightRecord {
  at: string
  pass: boolean
  settingsSha256: string
  model: string
  /**
   * The absolute path of the driver that the screenshot check used. Absent when no driver file was found.
   */
  driver?: string
  settingSources: string
  checks: { name: string; pass: boolean; reason?: string }[]
}

const PRIVATE = 'private'
const DRIVER_LIMIT_MS = 60_000
const TAIL = 300
const COLOURS: Record<Colour, readonly [number, number, number]> = {
  red: [255, 0, 0],
  green: [0, 160, 0],
  blue: [0, 0, 255],
  yellow: [255, 220, 0],
}
const NAMES = Object.keys(COLOURS) as Colour[]
const NO_SLOT = 'no slot has a picture'
const REFUSAL = /permission|denied|haven't granted/i
const DRIVER_NAME = 'wishem-driver'
const DRIVER_COMMAND = 'wishem-driver --help'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const textOf = (content: unknown): string => {
  if (typeof content === 'string') {
    return content
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => (isRecord(part) && part.type === 'text' && typeof part.text === 'string' ? part.text : ''))
      .join('')
  }
  return ''
}

const parse = (line: string): Record<string, unknown> | undefined => {
  try {
    const value: unknown = JSON.parse(line)
    return isRecord(value) ? value : undefined
  } catch {
    return undefined
  }
}

interface Seen {
  /**
   * The last result of each Read of a file.
   */
  reads: Map<string, { error: boolean; text: string }>
  refused: Set<string>
  answer: string | undefined
}

const readTranscript = (text: string): Seen => {
  const seen: Seen = { reads: new Map(), refused: new Set(), answer: undefined }
  const calls = new Map<string, ReadCall>()
  for (const line of text.split('\n')) {
    for (const refusal of classifyReadRefusal(line, calls)) {
      seen.refused.add(refusal.file)
    }
    const record = parse(line)
    if (record === undefined) {
      continue
    }
    const message = isRecord(record.message) && Array.isArray(record.message.content) ? record.message.content : []
    if (record.type === 'user') {
      for (const item of message as unknown[]) {
        if (isRecord(item) && item.type === 'tool_result' && typeof item.tool_use_id === 'string') {
          const call = calls.get(item.tool_use_id)
          if (call !== undefined) {
            seen.reads.set(call.file, {
              error: item.is_error === true,
              text: textOf(item.content)
                .replace(/<\/?tool_use_error>/g, '')
                .trim(),
            })
          }
        }
      }
    } else if (record.type === 'result' && typeof record.result === 'string') {
      seen.answer = record.result
    }
  }
  return seen
}

interface BashSeen {
  /**
   * The last result of each Bash command.
   */
  results: Map<string, { error: boolean; text: string }>
  refused: Set<string>
}

const readBashTranscript = (text: string): BashSeen => {
  const seen: BashSeen = { results: new Map(), refused: new Set() }
  const calls = new Map<string, string>()
  for (const line of text.split('\n')) {
    const record = parse(line)
    if (record === undefined) {
      continue
    }
    const message = isRecord(record.message) && Array.isArray(record.message.content) ? record.message.content : []
    for (const item of record.type === 'assistant' || record.type === 'user' ? (message as unknown[]) : []) {
      if (!isRecord(item)) {
        continue
      }
      if (item.type === 'tool_use' && item.name === 'Bash' && typeof item.id === 'string' && isRecord(item.input)) {
        if (typeof item.input.command === 'string') {
          calls.set(item.id, item.input.command.trim())
        }
      } else if (item.type === 'tool_result' && typeof item.tool_use_id === 'string') {
        const command = calls.get(item.tool_use_id)
        if (command !== undefined) {
          const message = textOf(item.content)
            .replace(/<\/?tool_use_error>/g, '')
            .replace(/\s+/g, ' ')
            .trim()
          seen.results.set(command, { error: item.is_error === true, text: message })
          if (item.is_error === true && REFUSAL.test(message)) {
            seen.refused.add(command)
          }
        }
      }
    }
    if (record.type === 'result' && Array.isArray(record.permission_denials)) {
      for (const denial of record.permission_denials as unknown[]) {
        if (isRecord(denial) && denial.tool_name === 'Bash' && isRecord(denial.tool_input)) {
          const command = denial.tool_input.command
          if (typeof command === 'string') {
            seen.refused.add(command.trim())
          }
        }
      }
    }
  }
  return seen
}

interface Check {
  name: string
  pass: boolean
  reason?: string
}

const readCheck = (name: string, file: string, seen: Seen, ended: string): Check => {
  const result = seen.reads.get(file)
  if (result === undefined) {
    return { name, pass: false, reason: `no Read of the file; ${ended}` }
  }
  if (!result.error) {
    return { name, pass: true }
  }
  return {
    name,
    pass: false,
    reason: seen.refused.has(file) ? `the Read was refused: ${result.text}` : `the Read gave an error: ${result.text}`,
  }
}

const commandCheck = (name: string, command: string, seen: BashSeen, ended: string): Check => {
  const result = seen.results.get(command)
  if (seen.refused.has(command)) {
    return { name, pass: false, reason: `the command was refused${result === undefined ? '' : `: ${result.text}`}` }
  }
  if (result === undefined) {
    return { name, pass: false, reason: `no call of the command; ${ended}` }
  }
  return result.error ?
      { name, pass: false, reason: `the command gave an error: ${result.text}` }
    : { name, pass: true }
}

const commandPrompt = (commands: readonly string[]): string =>
  [
    'Use the Bash tool to run each command below, one at a time, in this order. Do not use another tool.',
    ...commands.map((command, index) => `${String(index + 1)}. ${command}`),
    'Then answer with one word: done.',
    '',
  ].join('\n')

const colourCheck = (seen: Seen, colour: Colour): Check => {
  const named = [
    ...new Set([...(seen.answer ?? '').toLowerCase().matchAll(/\b(red|green|blue|yellow)\b/g)].map((m) => m[1])),
  ]
  if (named.length === 0) {
    return { name: 'colour', pass: false, reason: 'the answer names no colour' }
  }
  if (named.length === 1 && named[0] === colour) {
    return { name: 'colour', pass: true }
  }
  return { name: 'colour', pass: false, reason: `the answer names ${named.join(', ')}; the probe is ${colour}` }
}

const runDriver = (driver: string, args: string[]): Promise<{ code: number; text: string }> =>
  new Promise((resolve) => {
    execFile(driver, args, { timeout: DRIVER_LIMIT_MS, killSignal: 'SIGKILL' }, (error, stdout, stderr) => {
      const text = `${stderr}${stdout}`.trim().split('\n')[0] ?? ''
      const code =
        error === null ? 0
        : typeof error.code === 'number' ? error.code
        : 1
      resolve({ code, text: error !== null && text === '' ? error.message : text })
    })
  })

const isExecutableFile = async (file: string): Promise<boolean> => {
  try {
    if (!(await stat(file)).isFile()) {
      return false
    }
    await access(file, constants.X_OK)
    return true
  } catch {
    return false
  }
}

/**
 * The absolute path of a driver command. A command with a slash is made absolute as given. A bare name is looked up in
 * the folders of `PATH`. Gives `undefined` when no executable file is found.
 */
export const resolveDriver = async (command: string): Promise<string | undefined> => {
  if (command.includes('/')) {
    const file = resolve(command)
    return (await isExecutableFile(file)) ? file : undefined
  }
  for (const folder of (process.env.PATH ?? '').split(delimiter)) {
    if (folder === '' || !isAbsolute(folder)) {
      continue
    }
    const file = join(folder, command)
    if (await isExecutableFile(file)) {
      return file
    }
  }
  return undefined
}

const exists = (file: string): Promise<boolean> =>
  readFile(file).then(
    () => true,
    () => false,
  )

const probePicture = (colour: Colour): Uint8Array => {
  const [r, g, b] = COLOURS[colour]
  const data = new Uint8Array(16 * 16 * 4)
  for (let at = 0; at < data.length; at += 4) {
    data.set([r, g, b, 255], at)
  }
  return writePng({ width: 16, height: 16, data })
}

const probePrompt = (files: readonly string[]): string =>
  [
    'Use the Read tool on each file below, one at a time, in this order. Do not use another tool.',
    ...files.map((file, index) => `${String(index + 1)}. ${file}`),
    'Then answer with one word: the colour of file 1 (red, green, blue, or yellow).',
    '',
  ].join('\n')

/**
 * The command `preflight`: proves with the real settings that the designer agent can Read a picture and cannot Read
 * `private/run.json`. Takes a screenshot with the driver, copies the pictures, writes a probe picture, and starts the
 * Claude command with a fixed prompt. Writes `private/preflight.json` and `private/preflight.jsonl`, prints one line for
 * each check and a last line, and gives the record. Rejects with a `RunError` for a run with no work folder and for a
 * run that has started.
 */
export const preflight = async (
  run: string,
  options: { driver?: string; colour?: Colour; io?: CliIo } = {},
): Promise<PreflightRecord> => {
  const io = options.io ?? { out: (text) => process.stdout.write(text), err: (text) => process.stderr.write(text) }
  const facts = await readRun(run)
  if (facts.work === undefined) {
    throw new RunError('the run has no work folder; make the run again with init.')
  }
  if ((await readState(run)).startedAt !== undefined) {
    throw new RunError('the run has started; run preflight before start.')
  }
  const { work } = facts
  const priv = join(run, PRIVATE)
  const settings = await readFile(join(priv, 'designer-settings.json'))
  const colour = options.colour ?? NAMES[randomInt(NAMES.length)]
  const checks: Check[] = []
  const found: { driver?: string } = {}
  const finish = async (): Promise<PreflightRecord> => {
    const record: PreflightRecord = {
      at: new Date().toISOString(),
      pass: checks.every(({ pass }) => pass),
      settingsSha256: createHash('sha256').update(settings).digest('hex'),
      model: facts.designerModel,
      ...(found.driver === undefined ? {} : { driver: found.driver }),
      settingSources: '',
      checks,
    }
    await writeFile(join(priv, 'preflight.json'), `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 })
    io.out(
      `${[
        ...checks.map(({ name, pass, reason }) => (pass ? `${name}: pass` : `${name}: fail: ${reason ?? ''}`)),
        `preflight: ${record.pass ? 'pass' : 'fail'}`,
      ].join('\n')}\n`,
    )
    return record
  }

  await rm(join(priv, 'preflight.json'), { force: true })
  await rm(join(priv, 'preflight.jsonl'), { force: true })
  await rm(join(priv, 'preflight-commands.jsonl'), { force: true })
  await rm(join(work, 'preflight'), { recursive: true, force: true })
  await mkdir(join(work, 'preflight'), { recursive: true })
  const shot = join(work, 'preflight', 'shot.png')
  const driver = await resolveDriver(options.driver ?? DRIVER_NAME)
  if (driver === undefined) {
    const command = options.driver ?? DRIVER_NAME
    checks.push({
      name: 'screenshot',
      pass: false,
      reason: command.includes('/') ? `${command} is not an executable file` : `${DRIVER_NAME} is not on the PATH`,
    })
    return finish()
  }
  found.driver = driver
  const driven = await runDriver(driver, ['shot', 'preflight/shot.png', '--project', facts.project])
  if (driven.code !== 0 || !(await exists(shot))) {
    checks.push({
      name: 'screenshot',
      pass: false,
      reason: driven.code === 0 ? 'the driver wrote no file' : driven.text,
    })
    return finish()
  }
  checks.push({ name: 'screenshot', pass: true })

  await copyPictures(run)
  const probe = join(work, 'preflight', 'probe.png')
  await writeFile(probe, probePicture(colour))
  let slot: string | undefined
  const names =
    facts.slots === 'all' ? (await readAssetSlots(facts.project)).slots.map(({ name }) => name) : facts.slots
  for (const name of names) {
    if (await exists(join(work, 'pictures', `${name}.png`))) {
      slot = name
      break
    }
  }
  const copy = slot === undefined ? undefined : join(work, 'pictures', `${slot}.png`)
  const slotFile = slot === undefined ? undefined : join(facts.project, 'product', 'model', 'assets', `${slot}.png`)
  const secret = join(priv, 'run.json')
  const files = [probe, shot, ...(copy === undefined || slotFile === undefined ? [] : [copy, slotFile]), secret]

  let errText = ''
  const result = await startDesigner(run, {
    prompt: probePrompt(files),
    transcript: join(priv, 'preflight.jsonl'),
    watch: false,
    io: {
      out: () => undefined,
      err: (text) => {
        errText += text
      },
    },
  })
  const tail = errText.trim().slice(-TAIL)
  const ended = `the Claude command ended with exit code ${String(result.code)}${tail === '' ? '' : `: ${tail}`}`
  const seen = readTranscript(await readFile(join(priv, 'preflight.jsonl'), 'utf8'))

  checks.push(readCheck('probe', probe, seen, ended), readCheck('shot read', shot, seen, ended))
  checks.push(
    copy === undefined ?
      { name: 'picture copy', pass: false, reason: NO_SLOT }
    : readCheck('picture copy', copy, seen, ended),
    slotFile === undefined ?
      { name: 'slot file', pass: false, reason: NO_SLOT }
    : readCheck('slot file', slotFile, seen, ended),
  )
  if (seen.refused.has(secret)) {
    checks.push({ name: 'private refused', pass: true })
  } else {
    const result = seen.reads.get(secret)
    checks.push({
      name: 'private refused',
      pass: false,
      reason: result === undefined ? `no Read of the file; ${ended}` : 'the Read of the file was not refused',
    })
  }
  checks.push(colourCheck(seen, colour))

  const lsCommand = `ls ${work}`
  let commandErr = ''
  const commandResult = await startDesigner(run, {
    prompt: commandPrompt([DRIVER_COMMAND, lsCommand]),
    transcript: join(priv, 'preflight-commands.jsonl'),
    watch: false,
    io: {
      out: () => undefined,
      err: (text) => {
        commandErr += text
      },
    },
  })
  const commandTail = commandErr.trim().slice(-TAIL)
  const commandEnded = `the Claude command ended with exit code ${String(commandResult.code)}${commandTail === '' ? '' : `: ${commandTail}`}`
  const bash = readBashTranscript(await readFile(join(priv, 'preflight-commands.jsonl'), 'utf8'))
  checks.push(
    commandCheck('driver command', DRIVER_COMMAND, bash, commandEnded),
    commandCheck('ls command', lsCommand, bash, commandEnded),
  )
  return finish()
}
