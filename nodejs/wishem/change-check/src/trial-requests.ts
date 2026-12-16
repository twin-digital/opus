import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { RuleSpec } from './types.js'

/**
 * A refusal that the command prints as one line. The run folder stays as it was.
 */
export class TrialError extends Error {}

export const MAX_TRIES = 3
const DEFAULT_SENTENCE = 'A check failed.'

export interface TrialRequest {
  id: string
  text: string
  rules: RuleSpec[]
  sentences: Record<string, string>
  references: string
}

export interface RequestsFile {
  sha: string
  sentences: Record<string, string>
  limits: { minutes: number; wishes: number }
  requests: TrialRequest[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const sentencesOf = (value: unknown, where: string): Record<string, string> => {
  if (value === undefined) {
    return {}
  }
  if (!isRecord(value) || !Object.values(value).every((item) => typeof item === 'string')) {
    throw new TrialError(`${where} needs "sentences" as an object of texts`)
  }
  return value as Record<string, string>
}

const limitOf = (value: unknown, fallback: number, name: string): number => {
  if (value === undefined) {
    return fallback
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new TrialError(`the request file needs limits.${name} as a number above 0`)
  }
  return value
}

const requestOf = (raw: unknown, index: number, base: string): TrialRequest => {
  const where = `request ${index + 1} of the request file`
  if (!isRecord(raw) || typeof raw.text !== 'string' || raw.text === '') {
    throw new TrialError(`${where} needs "text"`)
  }
  if (!Array.isArray(raw.rules) || raw.rules.length === 0) {
    throw new TrialError(`${where} needs a list of "rules"`)
  }
  if (typeof raw.references !== 'string' || raw.references === '') {
    throw new TrialError(`${where} needs "references", a folder of reference pieces`)
  }
  const references = resolve(base, raw.references)
  if (!existsSync(references) || !statSync(references).isDirectory()) {
    throw new TrialError(`${where} has no reference folder`)
  }
  if (!readdirSync(references).some((file) => file.endsWith('.png'))) {
    throw new TrialError(`${where} has no reference piece`)
  }
  return {
    id: typeof raw.id === 'string' && raw.id !== '' ? raw.id : String(index + 1),
    text: raw.text,
    rules: raw.rules as RuleSpec[],
    sentences: sentencesOf(raw.sentences, where),
    references,
  }
}

/**
 * Reads a request file. Reference folders are relative to the folder of the file.
 */
export const readRequestsFile = (file: string): RequestsFile => {
  let bytes: Buffer
  try {
    bytes = readFileSync(file)
  } catch {
    throw new TrialError(`the request file ${file} cannot be read`)
  }
  let raw: unknown
  try {
    raw = JSON.parse(bytes.toString('utf8'))
  } catch {
    throw new TrialError(`the request file ${file} is not JSON`)
  }
  if (!isRecord(raw) || !Array.isArray(raw.requests) || raw.requests.length === 0) {
    throw new TrialError('the request file needs a list "requests"')
  }
  const limits = isRecord(raw.limits) ? raw.limits : {}
  const base = dirname(resolve(file))
  return {
    sha: createHash('sha256').update(bytes).digest('hex'),
    sentences: sentencesOf(raw.sentences, 'the request file'),
    limits: { minutes: limitOf(limits.minutes, 150, 'minutes'), wishes: limitOf(limits.wishes, 40, 'wishes') },
    requests: raw.requests.map((item: unknown, index) => requestOf(item, index, base)),
  }
}

/**
 * One sentence for a failed try. It never holds a pixel position or a message of a rule.
 */
export const sentenceFor = (
  request: TrialRequest,
  file: RequestsFile,
  failedRules: readonly string[],
  damage: boolean,
): string => {
  const find = (key: string): string | undefined => {
    for (const table of [request.sentences, file.sentences]) {
      if (Object.hasOwn(table, key)) {
        return table[key]
      }
    }
    return undefined
  }
  const found = [...(damage ? ['damage'] : []), ...failedRules].flatMap((key) => find(key) ?? [])
  const first = damage && find('damage') !== undefined ? found.slice(0, 1) : [...new Set(found)]
  return first.length > 0 ? first.join(' ') : (find('default') ?? DEFAULT_SENTENCE)
}
