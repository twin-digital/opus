import { execFile } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { chmod, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { secretStoreFile } from '@thrashplay/wishem-host-nodejs/secret-store'
import { builtInDefinitions, SERVICES_FIELDS, SERVICES_TYPE } from '@thrashplay/wishem-image-pipeline'
import { checkPin, readAssetSlots, slotFile } from '@thrashplay/wishem-trial-game'
import { parseConfig, RunError, type RunConfig } from './config.js'

export { RunError, type RunConfig } from './config.js'

/**
 * The facts of a run: its configuration and what `init` found.
 */
export interface RunFacts extends RunConfig {
  project: string
  briefSha256: string
  criteriaSha256: string
  criteriaMark: string
  pinCommit: string
  pinSha256: string
  createdAt: string
  /**
   * The absolute path of `<run>/work`. Absent for a run that `init` made before the work folder.
   */
  work?: string
  /**
   * The sha256 of the slot file of each slot of the manifest at `init`. A slot with no file is not in the table. Absent for a run that `init` made before the table.
   */
  startSlots?: Readonly<Record<string, string>>
  /**
   * The steps that the designer wrote, one entry for each non-built-in stage of a slot. `evaluate` records them.
   */
  writtenSteps?: readonly { slot: string; step: string }[]
  /**
   * The length of the baseline prompt of each slot, in characters.
   */
  baselinePromptLength?: Readonly<Record<string, number>>
  /**
   * The baseline arm that `evaluate` made: the time, the options for each slot, and its cost apart from the run cost.
   */
  baselineArm?: { at: string; options: number; requests: number; failed: number; usd: number }
  /**
   * The sha256 of the vision file. Present only for a run with an open vision.
   */
  visionSha256?: string
}

const PRIVATE = 'private'
const WORK = 'work'
const MODEL_FOLDER = ['workbench', 'model']

const sha256Of = (data: Uint8Array | string): string => createHash('sha256').update(data).digest('hex')

/**
 * The FNV-1a mark of 64 bits of a text, as 12 hexadecimal digits.
 */
const markOf = (text: string): string => {
  const mask = (1n << 64n) - 1n
  let hash = 0xcbf29ce484222325n
  for (const byte of Buffer.from(text, 'utf8')) {
    hash = ((hash ^ BigInt(byte)) * 0x100000001b3n) & mask
  }
  return hash.toString(16).padStart(16, '0').slice(0, 12)
}

const isInside = (folder: string, path: string): boolean => {
  const from = relative(folder, path)
  return from === '' || (!from.startsWith('..') && !isAbsolute(from))
}

const missing = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error.code === 'ENOENT' || error.code === 'ENOTDIR')

const readOrNull = async (file: string): Promise<string | null> =>
  readFile(file, 'utf8').catch((error: unknown) => {
    if (missing(error)) {
      return null
    }
    throw error
  })

const repoRoot = async (): Promise<string> => {
  const { stdout } = await promisify(execFile)('git', ['rev-parse', '--show-toplevel'], {
    cwd: dirname(fileURLToPath(import.meta.url)),
  })
  return stdout.trim()
}

interface StateFile {
  entities: {
    id?: string
    enabled?: boolean
    components?: { id?: string; type?: unknown; enabled?: boolean; fields?: Record<string, unknown> }[]
  }[]
}

const hasServices = async (file: string): Promise<boolean> => {
  const text = await readOrNull(file)
  if (text === null) {
    return false
  }
  const state = JSON.parse(text) as StateFile
  return state.entities.some(({ components }) => (components ?? []).some(({ type }) => type === SERVICES_TYPE))
}

/**
 * The options of `initRun`. The paths are absolute. `repo` is for tests: the repository that holds the tag of the pin.
 */
export interface InitOptions {
  run: string
  project: string
  config: string
  brief: string
  criteria: string
  /**
   * The vision file of an open vision. Absent: a hidden vision.
   */
  vision?: string
  repo?: string
}

/**
 * The permission settings of Claude Code for the designer agent: it may read the copy and the work folder, and it may
 * run the driver and three commands of the run. It may not read or name a private place.
 */
export interface DesignerSettings {
  permissions: {
    defaultMode: 'dontAsk'
    additionalDirectories: string[]
    allow: string[]
    deny: string[]
  }
}

/**
 * Makes the settings of the designer agent. `kit` holds the folders of the trial kit, and `stores` the secret store files.
 * Each path is absolute.
 */
export const designerSettings = (facts: {
  run: string
  project: string
  work: string
  kit: readonly string[]
  pin: string
  stores: readonly string[]
}): DesignerSettings => {
  const folders = [join(facts.run, PRIVATE), ...facts.kit, facts.pin]
  return {
    permissions: {
      defaultMode: 'dontAsk',
      additionalDirectories: [facts.project, facts.work],
      allow: [
        `Read(/${facts.project}/**)`,
        `Read(/${facts.work}/**)`,
        'Bash(wishem-driver *)',
        `Bash(wishem-image-trial submit ${facts.run})`,
        `Bash(wishem-image-trial status ${facts.run})`,
        `Bash(wishem-image-trial pictures ${facts.run})`,
        'Bash(ls)',
        `Bash(ls ${facts.work})`,
        `Bash(ls ${facts.work}/*)`,
      ],
      deny: [
        ...folders.map((folder) => `Read(/${folder}/**)`),
        ...facts.stores.map((file) => `Read(/${file})`),
        ...folders.flatMap((folder) => [`Bash(*${folder}/*)`, `Bash(*${folder})`, `Bash(*${folder} *)`]),
        ...facts.stores.flatMap((file) => [`Bash(*${file})`, `Bash(*${file} *)`]),
        'Bash(ls * *)',
        'Bash(ls *..*)',
        'Bash(ls *~*)',
        'Bash(ls *$*)',
        'Bash(ls *`*)',
      ],
    },
  }
}

const PATH_NAMES = ['run', 'project', 'config', 'brief', 'criteria'] as const

const read = async (name: string, file: string): Promise<string> => {
  const text = await readOrNull(file)
  if (text === null) {
    throw new RunError(`the ${name} does not exist`)
  }
  return text
}

/**
 * Makes the run folder, writes the private part, and adds the component `Services` to the copy. It checks everything
 * before it makes a folder or changes a file.
 */
export const initRun = async (options: InitOptions): Promise<RunFacts> => {
  for (const name of PATH_NAMES) {
    if (!isAbsolute(options[name])) {
      throw new RunError(`the ${name} must be an absolute path`)
    }
  }
  const { run, project } = options
  if (options.vision !== undefined && !isAbsolute(options.vision)) {
    throw new RunError('the vision must be an absolute path')
  }
  for (const name of ['config', 'brief', 'criteria', 'vision'] as const) {
    const file = options[name]
    if (file === undefined) {
      continue
    }
    if (isInside(run, file) || isInside(project, file)) {
      throw new RunError(`the ${name} must be outside the run folder and the project`)
    }
  }
  const configText = await read('config', options.config)
  const briefText = await read('brief', options.brief)
  const criteriaText = await read('criteria', options.criteria)
  const visionText =
    options.vision === undefined ?
      undefined
    : await readFile(options.vision).catch(() => {
        throw new RunError('the vision does not exist')
      })
  const { config, checkSlots } = parseConfig(configText, options.config, async () =>
    (await readAssetSlots(project)).slots.map(({ name }) => name),
  )
  if (visionText !== undefined && config.leakCheck !== 'off') {
    throw new RunError('an open vision needs leakCheck off')
  }
  const kit = [
    ...new Set(
      [options.config, options.brief, options.criteria, ...(options.vision === undefined ? [] : [options.vision])].map(
        (file) => dirname(file),
      ),
    ),
  ]
  for (const folder of [...kit, config.pin]) {
    for (const [name, path] of [
      ['run folder', run],
      ['project', project],
    ] as const) {
      if (isInside(folder, path)) {
        throw new RunError(`the ${name} must be outside ${folder}`)
      }
    }
  }
  await checkSlots()

  const entries = await readdir(run).catch((error: unknown) => {
    if (missing(error)) {
      return []
    }
    throw error
  })
  if (entries.length > 0) {
    throw new RunError(`${run} exists and is not empty`)
  }
  const modelFolder = join(project, ...MODEL_FOLDER)
  const stateFile = join(modelFolder, 'state.json')
  if ((await hasServices(stateFile)) || (await hasServices(join(project, 'product', 'model', 'state.json')))) {
    throw new RunError('the project has a Services component')
  }
  const checked = await checkPin(config.pin, { repo: options.repo ?? (await repoRoot()) })
  if (!checked.ok) {
    throw new RunError(checked.faults.join('\n'), true)
  }

  const startSlots: Record<string, string> = {}
  for (const { name } of (await readAssetSlots(project)).slots) {
    const bytes = await readFile(join(project, slotFile(name))).catch((error: unknown) => {
      if (missing(error)) {
        return undefined
      }
      throw error
    })
    if (bytes !== undefined) {
      startSlots[name] = sha256Of(bytes)
    }
  }
  const criteria = criteriaText.replace(/\s+/g, ' ').trim()
  const facts: RunFacts = {
    ...config,
    project,
    briefSha256: sha256Of(briefText),
    criteriaSha256: sha256Of(criteriaText),
    criteriaMark: markOf(criteria),
    pinCommit: checked.pin.commit,
    pinSha256: checked.pinSha256,
    createdAt: new Date().toISOString(),
    work: join(run, WORK),
    startSlots,
    ...(visionText === undefined ? {} : { visionSha256: sha256Of(visionText) }),
  }
  const token = randomBytes(16).toString('hex')

  await mkdir(run, { recursive: true })
  const folder = join(run, PRIVATE)
  await mkdir(folder, { mode: 0o700 })
  await chmod(folder, 0o700)
  const put = async (name: string, text: string | Uint8Array): Promise<void> => {
    await writeFile(join(folder, name), text, { mode: 0o600 })
    await chmod(join(folder, name), 0o600)
  }
  await put('run.json', `${JSON.stringify(facts, null, 2)}\n`)
  await put('brief.md', briefText)
  await put('secrets.json', `${JSON.stringify({ version: 1, secrets: { pixellab: token } }, null, 2)}\n`)
  await put('criteria.txt', criteria)
  if (visionText !== undefined) {
    await put('vision.md', visionText)
  }
  const work = join(run, WORK)
  await mkdir(work, { mode: 0o700 })
  await chmod(work, 0o700)
  const stores = [secretStoreFile({ ...process.env, WISHEM_SECRETS_FILE: '' })]
  if ((process.env.WISHEM_SECRETS_FILE ?? '') !== '') {
    stores.push(secretStoreFile(process.env))
  }
  const settings = designerSettings({ run, project, work, kit, pin: config.pin, stores })
  await put('designer-settings.json', `${JSON.stringify(settings, null, 2)}\n`)

  await addServices(project, `http://127.0.0.1:${String(config.gatewayPort)}/v2`)
  return facts
}

/**
 * Adds one entity with a `Services` component to the workbench model of the copy, and the definition file of the type
 * when the copy has none.
 */
const addServices = async (project: string, image: string): Promise<void> => {
  const modelFolder = join(project, ...MODEL_FOLDER)
  const definitionFile = join(modelFolder, 'definitions', `${SERVICES_TYPE}.json`)
  if ((await readOrNull(definitionFile)) === null) {
    const definition = builtInDefinitions.find(({ id }) => id === SERVICES_TYPE)
    await mkdir(dirname(definitionFile), { recursive: true })
    await writeFile(definitionFile, `${JSON.stringify(definition, null, 2)}\n`)
  }
  const stateFile = join(modelFolder, 'state.json')
  const state = JSON.parse((await readOrNull(stateFile)) ?? '{"entities":[]}') as StateFile
  state.entities.push({
    id: `e_${randomUUID()}`,
    enabled: true,
    components: [
      {
        id: `c_${randomUUID()}`,
        type: SERVICES_TYPE,
        enabled: true,
        fields: { [SERVICES_FIELDS.image]: image },
      },
    ],
  })
  await writeFile(stateFile, `${JSON.stringify(state, null, 2)}\n`)
}

/**
 * The text of `private/vision.md`, or `undefined` for a run with a hidden vision.
 */
export const readVision = async (run: string, facts: RunFacts): Promise<string | undefined> =>
  facts.visionSha256 === undefined ? undefined : await readFile(join(run, PRIVATE, 'vision.md'), 'utf8')

/**
 * Reads the facts of a run.
 */
export const readRun = async (run: string): Promise<RunFacts> => {
  const text = await readOrNull(join(run, PRIVATE, 'run.json'))
  if (text === null) {
    throw new RunError(`${run} is not a run folder`)
  }
  return JSON.parse(text) as RunFacts
}

/**
 * Writes `startedAt` to the state of the run and gives it. Rejects when the run has started.
 */
export const startRun = async (run: string, options: { clock?: () => number } = {}): Promise<string> => {
  await readRun(run)
  const file = join(run, PRIVATE, 'state.json')
  const state = JSON.parse((await readOrNull(file)) ?? '{}') as { startedAt?: string }
  if (state.startedAt !== undefined) {
    throw new RunError(`the run started at ${state.startedAt}.`)
  }
  const startedAt = new Date((options.clock ?? Date.now)()).toISOString()
  const temporary = `${file}.${randomUUID()}.tmp`
  await writeFile(temporary, `${JSON.stringify({ ...state, startedAt }, null, 2)}\n`, { mode: 0o600 })
  await rename(temporary, file)
  return startedAt
}
