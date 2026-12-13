import { createHash } from 'node:crypto'
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { TrialError } from './trial-requests.js'

export interface RunState {
  version: 1
  project: string
  requests: string
  requestsSha: string
  wishem: string
  driver: string
  testLimit: number
  startedAt: number
  index: number
  tries: number
}

export const ASSETS = join('product', 'model', 'assets')

export const assetsOf = (project: string): string => join(project, ASSETS)

const stateFile = (run: string) => join(run, 'trial-run.json')

export const triesFile = (run: string) => join(run, 'tries.jsonl')

export const startDir = (run: string) => join(run, 'start')

export const beforeDir = (run: string, index: number) => join(run, `before-${String(index)}`)

export const hasState = (run: string): boolean => existsSync(stateFile(run))

export const readState = (run: string): RunState => {
  try {
    return JSON.parse(readFileSync(stateFile(run), 'utf8')) as RunState
  } catch {
    throw new TrialError(`${run} is not a run folder: run start first`)
  }
}

/**
 * Writes the state in one step, so a stop of the script leaves the old state or the new one.
 */
export const writeState = (run: string, state: RunState): void => {
  mkdirSync(run, { recursive: true })
  const temporary = join(run, '.trial-run.json.tmp')
  writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`)
  renameSync(temporary, stateFile(run))
}

export const pngNames = (folder: string): string[] =>
  existsSync(folder) ?
    readdirSync(folder)
      .filter((file) => file.endsWith('.png'))
      .sort()
  : []

/**
 * Puts the PNG files of a folder in another folder. The target keeps no PNG file that the source lacks.
 */
export const copyPngs = (from: string, to: string): void => {
  mkdirSync(to, { recursive: true })
  const names = pngNames(from)
  for (const old of pngNames(to)) {
    if (!names.includes(old)) {
      unlinkSync(join(to, old))
    }
  }
  for (const name of names) {
    copyFileSync(join(from, name), join(to, name))
  }
}

/**
 * Writes each PNG file of the source over the file of the project, through a temporary name and a rename.
 */
export const saveOver = (from: string, to: string): string[] => {
  const names = pngNames(from)
  for (const name of names) {
    const temporary = join(to, `.${name}.tmp`)
    copyFileSync(join(from, name), temporary)
    renameSync(temporary, join(to, name))
  }
  return names.map((name) => name.slice(0, -4))
}

/**
 * The sha256 of each piece of a folder, by piece name.
 */
export const hashPieces = (folder: string): Record<string, string> =>
  Object.fromEntries(
    pngNames(folder).map((name) => [
      name.slice(0, -4),
      createHash('sha256')
        .update(readFileSync(join(folder, name)))
        .digest('hex'),
    ]),
  )

export interface TryLine {
  at: string
  request: string
  try: number
  pass: boolean
  damage: boolean
  failures: { rule: string; message: string }[]
  pieces: Record<string, string>
  replaced?: string[]
  afterReplacement?: Record<string, string>
}

export const appendTry = (run: string, line: TryLine): void => {
  appendFileSync(triesFile(run), `${JSON.stringify(line)}\n`)
}

/**
 * The count of wishes that the driver logged for the project. Each reply of one wish has the same `wishAt`, and a line
 * with no `wishAt` counts as one wish.
 */
export const countWishes = (project: string): number => {
  try {
    const lines = readFileSync(join(project, '.wishem', 'driver', 'wishes.jsonl'), 'utf8')
      .split('\n')
      .filter((line) => line.trim() !== '')
    const sent = new Set<string>()
    let alone = 0
    for (const line of lines) {
      let wishAt: unknown
      try {
        wishAt = (JSON.parse(line) as { wishAt?: unknown }).wishAt
      } catch {
        wishAt = undefined
      }
      if (typeof wishAt === 'string') {
        sent.add(wishAt)
      } else {
        alone++
      }
    }
    return sent.size + alone
  } catch {
    return 0
  }
}

/**
 * The files that a task of the workbench writes for a picture: the PNG files and the file of their hashes.
 */
export const fingerprint = (project: string): string => {
  const entries: string[] = []
  const add = (file: string) => {
    try {
      const stat = statSync(file)
      entries.push(`${file}:${String(stat.size)}:${String(stat.mtimeMs)}`)
    } catch {
      entries.push(`${file}:none`)
    }
  }
  const folder = assetsOf(project)
  if (existsSync(folder)) {
    for (const name of readdirSync(folder).sort()) {
      add(join(folder, name))
    }
  }
  add(join(project, 'product', 'model', 'asset-files.json'))
  return entries.join('\n')
}
