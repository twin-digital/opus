import { randomBytes } from 'node:crypto'
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

import { secretNameProblem } from '@thrashplay/wishem-core'

/**
 * The error of the secret store. Its text never holds a value or a part of the text of the file.
 */
export class SecretStoreError extends Error {}

const VALUE_RULE = 'A secret value has 8 to 4096 characters and no line break or control character.'
const FORM_REASON = 'the form is not { "version": 1, "secrets": { ... } }'
const JSON_REASON = 'the text is not valid JSON'
const MIN_VALUE_LENGTH = 8
const MAX_VALUE_LENGTH = 4096

/**
 * Gives the file of the secret store. It reads no file.
 *
 * The value of `WISHEM_SECRETS_FILE` wins when it is not empty, and it must be an absolute path. Else the file is
 * `%APPDATA%\wishem\secrets.json` on Windows (`~/AppData/Roaming` with no `APPDATA`), and
 * `$XDG_CONFIG_HOME/wishem/secrets.json` or `~/.config/wishem/secrets.json` in each other case.
 */
export const secretStoreFile = (
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
  platform: NodeJS.Platform = process.platform,
): string => {
  const flavor = platform === 'win32' ? path.win32 : path.posix
  const given = env.WISHEM_SECRETS_FILE
  if (given !== undefined && given !== '') {
    if (!flavor.isAbsolute(given)) {
      throw new SecretStoreError('WISHEM_SECRETS_FILE must be an absolute path.')
    }
    return given
  }
  if (platform === 'win32') {
    const appData = env.APPDATA
    const base = appData !== undefined && appData !== '' ? appData : flavor.join(home, 'AppData', 'Roaming')
    return flavor.join(base, 'wishem', 'secrets.json')
  }
  const xdg = env.XDG_CONFIG_HOME
  const config = xdg !== undefined && flavor.isAbsolute(xdg) ? xdg : flavor.join(home, '.config')
  return flavor.join(config, 'wishem', 'secrets.json')
}

/**
 * Gives the problem of a secret value, or `undefined` for a correct value.
 * A value is a well-formed string of 8 to 4096 characters. It has no character in U+0000 to U+001F, U+007F to U+009F,
 * U+2028, or U+2029, and no lone surrogate. The check does not trim.
 */
export const secretValueProblem = (value: unknown): string | undefined =>
  (
    typeof value === 'string' &&
    value.length >= MIN_VALUE_LENGTH &&
    value.length <= MAX_VALUE_LENGTH &&
    value.isWellFormed() &&
    // eslint-disable-next-line no-control-regex
    !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value)
  ) ?
    undefined
  : VALUE_RULE

export interface SecretStoreOptions {
  /**
   * The absolute path of the file.
   */
  file: string
  /**
   * For tests: a change waits for it after it wrote the temporary file and before it renames it.
   */
  beforeRename?: () => Promise<void>
}

export interface SecretStore {
  readonly file: string
  /**
   * The names in sorted order.
   */
  names(): Promise<readonly string[]>
  /**
   * The values of the names that the store holds. It is the only operation that gives values.
   */
  get(names: readonly string[]): Promise<Readonly<Record<string, string>>>
  set(name: string, value: string): Promise<void>
  /**
   * Gives `false`, and writes no file, when the store holds no secret of the name.
   */
  remove(name: string): Promise<boolean>
}

const codeOf = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string' ?
    /^[A-Z0-9_]{1,32}$/.test(error.code) ?
      error.code
    : 'UNKNOWN'
  : 'UNKNOWN'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Makes the secret store of one file. A read and a change read the file each time. The changes of one store run one
 * at a time, and each change writes a temporary file and renames it over the file.
 */
export const createSecretStore = (options: SecretStoreOptions): SecretStore => {
  const { file } = options
  const notCorrect = (reason: string) => new SecretStoreError(`The secret store ${file} is not correct: ${reason}.`)

  const read = async (): Promise<Map<string, string>> => {
    let text: string
    try {
      text = await readFile(file, 'utf8')
    } catch (error) {
      if (codeOf(error) === 'ENOENT' || codeOf(error) === 'ENOTDIR') {
        return new Map()
      }
      throw new SecretStoreError(`The secret store ${file} cannot be read (${codeOf(error)}).`)
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      throw notCorrect(JSON_REASON)
    }
    if (!isObject(parsed) || Object.keys(parsed).length !== 2 || parsed.version !== 1 || !isObject(parsed.secrets)) {
      throw notCorrect(FORM_REASON)
    }
    const secrets = new Map<string, string>()
    for (const [name, value] of Object.entries(parsed.secrets)) {
      if (
        secretNameProblem(name) !== undefined ||
        typeof value !== 'string' ||
        secretValueProblem(value) !== undefined
      ) {
        throw notCorrect(FORM_REASON)
      }
      secrets.set(name, value)
    }
    return secrets
  }

  const write = async (secrets: ReadonlyMap<string, string>) => {
    const sorted = Object.fromEntries(
      [...secrets].sort(([a], [b]) =>
        a < b ? -1
        : a > b ? 1
        : 0,
      ),
    )
    const text = `${JSON.stringify({ version: 1, secrets: sorted }, null, 2)}\n`
    const posix = process.platform !== 'win32'
    const temporary = `${file}.${String(process.pid)}.${randomBytes(4).toString('hex')}.tmp`
    try {
      await mkdir(path.dirname(file), posix ? { recursive: true, mode: 0o700 } : { recursive: true })
      const handle = await open(temporary, 'wx', posix ? 0o600 : undefined)
      try {
        await handle.writeFile(text)
        await handle.sync()
      } finally {
        await handle.close()
      }
      await options.beforeRename?.()
      await rename(temporary, file)
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => undefined)
      throw new SecretStoreError(`The secret store ${file} cannot be written (${codeOf(error)}).`)
    }
  }

  let tail: Promise<unknown> = Promise.resolve()
  const change = <T>(action: () => Promise<T>): Promise<T> => {
    const run = tail.then(action, action)
    tail = run.catch(() => undefined)
    return run
  }

  const names = async () => [...(await read()).keys()].sort()

  return {
    file,
    names,
    get: async (wanted) => {
      const secrets = await read()
      const result: Record<string, string> = {}
      for (const name of wanted) {
        const value = secrets.get(name)
        if (value !== undefined) {
          result[name] = value
        }
      }
      return result
    },
    set: (name, value) =>
      change(async () => {
        const problem = secretNameProblem(name) ?? secretValueProblem(value)
        if (problem !== undefined) {
          throw new SecretStoreError(problem)
        }
        const secrets = await read()
        secrets.set(name, value)
        await write(secrets)
      }),
    remove: (name) =>
      change(async () => {
        const problem = secretNameProblem(name)
        if (problem !== undefined) {
          throw new SecretStoreError(problem)
        }
        const secrets = await read()
        if (!secrets.delete(name)) {
          return false
        }
        await write(secrets)
        return true
      }),
  }
}

/**
 * Gives a reader of the values in the secret store of the user. The first call finds the file with
 * `secretStoreFile(env)` and keeps that store. Each call reads the file. A `SecretStoreError` rejects the call.
 *
 * ```ts
 * const readSecrets = userSecretReader()
 * await readSecrets(['fake-image'])
 * ```
 */
export const userSecretReader = (env: NodeJS.ProcessEnv = process.env): SecretStore['get'] => {
  let store: SecretStore | undefined
  return async (names) => {
    store ??= createSecretStore({ file: secretStoreFile(env) })
    return store.get(names)
  }
}
