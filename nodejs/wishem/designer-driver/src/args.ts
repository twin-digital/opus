import { parseArgs } from 'node:util'
import type { Command } from './index.js'

export class UsageError extends Error {}

export type ParsedCommand =
  | {
      command: 'open'
      project: string
      wishem?: string
      port?: number
      hubPort?: number
      work?: string
      width: number
      startLimit: number
    }
  | { command: 'wish'; text: string; project?: string }
  | { command: 'wait-reply'; timeout: number; project?: string }
  | { command: 'click'; label: string; in?: string; project?: string }
  | { command: 'fill'; label: string; value: string; in?: string; project?: string }
  | { command: 'controls'; in?: string; project?: string }
  | { command: 'key'; key: string; hold?: number; project?: string }
  | { command: 'shot'; file: string; project?: string }
  | { command: 'state'; project?: string }
  | { command: 'close'; project?: string }

export const USAGE = `usage:
  wishem-driver open <project> [--wishem <command>] [--port <n>] [--hub-port <n>] [--work <folder>] [--width <px>] [--start-limit <s>]
  wishem-driver wish <text> [--project <folder>]
  wishem-driver wait-reply [--timeout <s>] [--project <folder>]
  wishem-driver click <label> [--in <name>] [--project <folder>]
  wishem-driver fill <label> <value> [--in <name>] [--project <folder>]
  wishem-driver controls [--in <name>] [--project <folder>]
  wishem-driver key <key> [--hold <ms>] [--project <folder>]
  wishem-driver shot <file> [--project <folder>]
  wishem-driver state [--project <folder>]
  wishem-driver close [--project <folder>]
`

const COMMANDS: readonly Command[] = [
  'open',
  'wish',
  'wait-reply',
  'click',
  'fill',
  'controls',
  'key',
  'shot',
  'state',
  'close',
]

const OPTIONS = {
  open: ['wishem', 'port', 'hub-port', 'work', 'width', 'start-limit'],
  wish: ['project'],
  'wait-reply': ['timeout', 'project'],
  click: ['in', 'project'],
  fill: ['in', 'project'],
  controls: ['in', 'project'],
  key: ['hold', 'project'],
  shot: ['project'],
  state: ['project'],
  close: ['project'],
} satisfies Record<Command, string[]>

const NEEDS: Partial<Record<Command, string>> = {
  open: 'a project',
  wish: 'the text of the wish',
  click: 'a label',
  fill: 'a label and a value',
  key: 'a key',
  shot: 'a file',
}

const positive = (name: string, value: string | undefined): number | undefined => {
  if (value === undefined) {
    return undefined
  }
  const number = /^\d+(\.\d+)?$/.test(value) ? Number(value) : NaN
  if (!(number > 0)) {
    throw new UsageError(`--${name} is not a positive number: ${value}`)
  }
  return number
}

const port = (name: string, value: string | undefined): number | undefined => {
  if (value === undefined) {
    return undefined
  }
  const number = /^\d+$/.test(value) ? Number(value) : NaN
  if (!(number >= 1 && number <= 65535)) {
    throw new UsageError(`--${name} is not a port: ${value}`)
  }
  return number
}

const isCommand = (value: string): value is Command => (COMMANDS as readonly string[]).includes(value)

const at = (list: string[], index: number): string | undefined => list[index]

export const parseCommand = (argv: string[]): ParsedCommand => {
  const name = at(argv, 0)
  const rest = argv.slice(1)
  if (name === undefined) {
    throw new UsageError('no command')
  }
  if (!isCommand(name)) {
    throw new UsageError(`unknown command: ${name}`)
  }
  let parsed: ReturnType<typeof parseArgs>
  try {
    parsed = parseArgs({
      args: rest,
      allowPositionals: true,
      options: Object.fromEntries(OPTIONS[name].map((option) => [option, { type: 'string' as const }])),
    })
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error))
  }
  const values = parsed.values as Record<string, string | undefined>
  const extra = parsed.positionals.slice(name === 'fill' ? 2 : 1)
  const first = at(parsed.positionals, 0)
  const needs = NEEDS[name]
  if (needs !== undefined && first === undefined) {
    throw new UsageError(`${name} needs ${needs}`)
  }
  if (name === 'fill' && extra.length === 0 && parsed.positionals.length < 2) {
    throw new UsageError('fill needs a label and a value')
  }
  if (extra.length > 0 || (needs === undefined && first !== undefined)) {
    throw new UsageError(`unexpected argument: ${at(extra, 0) ?? first ?? ''}`)
  }
  const project = values.project
  const withProject = project === undefined ? {} : { project }
  switch (name) {
    case 'open':
      return {
        command: 'open',
        project: first ?? '',
        ...(values.wishem === undefined ? {} : { wishem: values.wishem }),
        ...optional('port', port('port', values.port)),
        ...optional('hubPort', port('hub-port', values['hub-port'])),
        ...(values.work === undefined ? {} : { work: values.work }),
        width: positive('width', values.width) ?? 1500,
        startLimit: positive('start-limit', values['start-limit']) ?? 180,
      }
    case 'wish':
      return { command: 'wish', text: first ?? '', ...withProject }
    case 'wait-reply':
      return { command: 'wait-reply', timeout: positive('timeout', values.timeout) ?? 900, ...withProject }
    case 'click':
      return {
        command: 'click',
        label: first ?? '',
        ...(values.in === undefined ? {} : { in: values.in }),
        ...withProject,
      }
    case 'fill':
      return {
        command: 'fill',
        label: first ?? '',
        value: at(parsed.positionals, 1) ?? '',
        ...(values.in === undefined ? {} : { in: values.in }),
        ...withProject,
      }
    case 'controls':
      return { command: 'controls', ...(values.in === undefined ? {} : { in: values.in }), ...withProject }
    case 'key':
      return { command: 'key', key: first ?? '', ...optional('hold', positive('hold', values.hold)), ...withProject }
    case 'shot':
      return { command: 'shot', file: first ?? '', ...withProject }
    case 'state':
      return { command: 'state', ...withProject }
    case 'close':
      return { command: 'close', ...withProject }
  }
}

const optional = <K extends string>(key: K, value: number | undefined): Partial<Record<K, number>> =>
  value === undefined ? {} : ({ [key]: value } as Record<K, number>)
