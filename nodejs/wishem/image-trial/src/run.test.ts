import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSecretStore } from '@thrashplay/wishem-host-nodejs/secret-store'
import { SERVICES_FIELDS, SERVICES_TYPE } from '@thrashplay/wishem-image-pipeline'
import { stagesFolder } from '@thrashplay/wishem-image-pipeline/node'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { freshCopy, readAssetSlots, slotFile } from '@thrashplay/wishem-trial-game'
import { createPinFixture, type PinFixture } from '@thrashplay/wishem-trial-game/trial-pin.fixture'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { runCli } from './cli.js'
import { initRun, readRun, readVision, startRun, type RunConfig } from './run.js'

// The expected time of a test is 1 s (a few real git calls); the limit is 60 times that.
const TEST_TIMEOUT_MS = 60_000
const BRIEF_TEXT = 'fake-brief-7c1d'
const CRITERIA_TEXT = 'fake-criteria-2b9e'

let pin: PinFixture
const folders: string[] = []

beforeAll(async () => {
  pin = await createPinFixture()
})

afterAll(async () => {
  await pin.cleanup()
})

afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

const config = (): RunConfig => ({
  trial: 'asset-trial-1',
  run: 1,
  pin: pin.folder,
  gatewayPort: 40213,
  limits: { runUsd: 10, slotUsd: 2, minutes: 90, modelCalls: 200 },
  slots: 'all',
  thresholds: { picture: null, animation: null, screenshot: null, set: null },
  gates: { palette: { maxColors: 16 } },
  judge: { samples: 3, model: 'judge-model', checkModel: 'check-model' },
  designerModel: 'designer-model',
  agentModel: 'agent-model',
})

interface Setup {
  base: string
  run: string
  project: string
  configFile: string
  brief: string
  criteria: string
}

/**
 * A made-up base folder with a fresh copy of the trial game and the files of the operator, outside the run and the copy.
 */
const setup = async (overrides: Record<string, unknown> = {}): Promise<Setup> => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-'))
  folders.push(base)
  const project = await freshCopy(join(base, 'copy'))
  const kit = join(base, 'kit')
  await mkdir(kit)
  const configFile = join(kit, 'run-1.json')
  const brief = join(kit, 'brief.md')
  const criteria = join(kit, 'criteria.md')
  await writeFile(configFile, JSON.stringify({ ...config(), ...overrides }))
  await writeFile(brief, `${BRIEF_TEXT}\nline two\n`)
  await writeFile(criteria, `${CRITERIA_TEXT}\n\nline   three\n\tline four\n`)
  return { base, run: join(base, 'run'), project, configFile, brief, criteria }
}

const init = (made: Setup, overrides: Partial<Parameters<typeof initRun>[0]> = {}) =>
  initRun({
    run: made.run,
    project: made.project,
    config: made.configFile,
    brief: made.brief,
    criteria: made.criteria,
    repo: pin.repo,
    ...overrides,
  })

const cliArgs = (made: Setup) => [
  'init',
  made.run,
  '--project',
  made.project,
  '--config',
  made.configFile,
  '--brief',
  made.brief,
  '--criteria',
  made.criteria,
]

const cli = async (argv: string[], repo: string = pin.repo) => {
  const out: string[] = []
  const err: string[] = []
  const code = await runCli(argv, { io: { out: (t) => out.push(t), err: (t) => err.push(t) }, repo })
  return { code, out: out.join(''), err: err.join('') }
}

const modeOf = async (path: string) => (await stat(path)).mode & 0o777

const filesOf = async (folder: string): Promise<Record<string, string>> => {
  const found: Record<string, string> = {}
  const walk = async (current: string): Promise<void> => {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const path = join(current, entry.name)
      if (entry.isDirectory()) {
        await walk(path)
      } else {
        found[path.slice(folder.length)] = createHash('sha256')
          .update(await readFile(path))
          .digest('hex')
      }
    }
  }
  await walk(folder)
  return found
}

const exists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  )

describe('init makes the run folder', () => {
  it(
    'makes a new run with the private files and prints the run',
    async () => {
      const made = await setup()
      const result = await cli(cliArgs(made))

      expect(result).toEqual({ code: 0, out: `init: ${made.run}\n`, err: '' })
      const privateFolder = join(made.run, 'private')
      expect((await readdir(privateFolder)).sort()).toEqual([
        'brief.md',
        'criteria.txt',
        'designer-settings.json',
        'run.json',
        'secrets.json',
      ])
      expect(await modeOf(privateFolder)).toBe(0o700)
      expect(await readFile(join(privateFolder, 'brief.md'), 'utf8')).toBe(await readFile(made.brief, 'utf8'))
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'gives each fact of the run in run.json and through readRun',
    async () => {
      const made = await setup()
      const facts = await init(made)

      expect(await readRun(made.run)).toEqual(facts)
      expect(facts).toMatchObject({ ...config(), project: made.project, pinCommit: pin.commit })
      expect(facts.briefSha256).toBe(
        createHash('sha256')
          .update(await readFile(made.brief))
          .digest('hex'),
      )
      expect(facts.criteriaSha256).toBe(
        createHash('sha256')
          .update(await readFile(made.criteria))
          .digest('hex'),
      )
      expect(facts.pinSha256).toBe(
        createHash('sha256')
          .update(await readFile(join(pin.folder, 'trial-pin.json')))
          .digest('hex'),
      )
      expect(facts.criteriaMark).toMatch(/^[0-9a-f]{12}$/)
      expect(new Date(facts.createdAt).toISOString()).toBe(facts.createdAt)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'records the four models in run.json, and `none` for a role with no model call',
    async () => {
      const made = await setup({
        agentModel: 'none',
        judge: { samples: 3, model: 'judge-model', checkModel: 'none' },
      })
      await init(made)

      const saved = JSON.parse(await readFile(join(made.run, 'private', 'run.json'), 'utf8')) as RunConfig
      expect([saved.designerModel, saved.agentModel, saved.judge.model, saved.judge.checkModel]).toEqual([
        'designer-model',
        'none',
        'judge-model',
        'none',
      ])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'uses claude-opus-5-5 as the model of the in-app agent when the config has no agentModel, and records it',
    async () => {
      const made = await setup()
      const { agentModel: _omitted, ...rest } = config()
      await writeFile(made.configFile, JSON.stringify(rest))
      await init(made)

      const saved = JSON.parse(await readFile(join(made.run, 'private', 'run.json'), 'utf8')) as RunConfig
      expect(saved.agentModel).toBe('claude-opus-5-5')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'records 5 judge samples in run.json when the config has no samples, and keeps a value that the config gives',
    async () => {
      const made = await setup()
      const { samples: _omitted, ...judge } = config().judge
      await writeFile(made.configFile, JSON.stringify({ ...config(), judge }))
      await init(made)

      const saved = JSON.parse(await readFile(join(made.run, 'private', 'run.json'), 'utf8')) as RunConfig
      expect(saved.judge).toEqual({ samples: 5, model: 'judge-model', checkModel: 'check-model', concurrency: 4 })
      expect((await readRun(made.run)).judge.samples).toBe(5)

      const other = await setup({ judge: { samples: 2, model: 'judge-model', checkModel: 'check-model' } })
      await init(other)
      expect((await readRun(other.run)).judge.samples).toBe(2)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'records the judge concurrency 4 when the config has none, and keeps a value from 1 to 8',
    async () => {
      const made = await setup()
      await init(made)
      expect((await readRun(made.run)).judge.concurrency).toBe(4)

      for (const concurrency of [1, 8]) {
        const other = await setup({
          judge: { samples: 3, model: 'judge-model', checkModel: 'check-model', concurrency },
        })
        await init(other)
        expect((await readRun(other.run)).judge.concurrency).toBe(concurrency)
      }
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'records the sha256 of each slot file of the copy at init',
    async () => {
      const made = await setup()
      const facts = await init(made)
      const slots = (await readAssetSlots(made.project)).slots.map(({ name }) => name)
      const bytes = await readFile(join(made.project, slotFile(slots[0])))
      expect(facts.startSlots?.[slots[0]]).toBe(createHash('sha256').update(bytes).digest('hex'))
      expect((await readRun(made.run)).startSlots).toEqual(facts.startSlots)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'records the leak check on when the config has none, and off when it says so',
    async () => {
      const made = await setup()
      await init(made)
      expect((await readRun(made.run)).leakCheck).toBe('on')

      const other = await setup({ leakCheck: 'off' })
      await init(other)
      expect((await readRun(other.run)).leakCheck).toBe('off')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'records baseline false when the config has none, and true when it says so',
    async () => {
      const made = await setup()
      await init(made)
      expect((await readRun(made.run)).baseline).toBe(false)

      const other = await setup({ baseline: true })
      await init(other)
      expect((await readRun(other.run)).baseline).toBe(true)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'ends with a fault when the folder exists and is not empty, and changes no file',
    async () => {
      const made = await setup()
      await mkdir(made.run)
      await writeFile(join(made.run, 'old.txt'), 'old')
      const before = await filesOf(made.base)

      const result = await cli(cliArgs(made))

      expect(result.code).toBe(1)
      expect(result.err).toBe(`init: ${made.run} exists and is not empty\n`)
      expect(await filesOf(made.base)).toEqual(before)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'accepts an empty folder',
    async () => {
      const made = await setup()
      await mkdir(made.run)
      await init(made)

      expect(await exists(join(made.run, 'private', 'run.json'))).toBe(true)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'ends with a fault when a brief is inside the copy',
    async () => {
      const made = await setup()
      const inside = join(made.project, 'brief.md')
      await writeFile(inside, 'brief')

      const result = await cli(cliArgs({ ...made, brief: inside }))

      expect(result).toEqual({
        code: 1,
        out: '',
        err: 'init: the brief must be outside the run folder and the project\n',
      })
      expect(await exists(made.run)).toBe(false)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'ends with a fault for each file of the operator inside the run folder or the copy',
    async () => {
      const made = await setup()
      const inRun = join(made.run, 'criteria.md')
      await mkdir(made.run)
      await writeFile(inRun, 'criteria')
      await rm(inRun)
      await rm(made.run, { recursive: true })

      await expect(init(made, { criteria: inRun })).rejects.toThrow(
        'the criteria must be outside the run folder and the project',
      )
      const inCopy = join(made.project, 'run-1.json')
      await writeFile(inCopy, '{}')
      await expect(init(made, { config: inCopy })).rejects.toThrow(
        'the config must be outside the run folder and the project',
      )
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'ends with a fault for a path that is not absolute',
    async () => {
      const made = await setup()

      await expect(init(made, { run: 'run' })).rejects.toThrow('the run must be an absolute path')
      await expect(init(made, { brief: 'brief.md' })).rejects.toThrow('the brief must be an absolute path')
      expect(await exists(made.run)).toBe(false)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'ends with a fault for a brief or criteria file that does not exist',
    async () => {
      const made = await setup()

      await expect(init(made, { brief: join(made.base, 'kit', 'none.md') })).rejects.toThrow('the brief does not exist')
      await expect(init(made, { criteria: join(made.base, 'kit', 'none.md') })).rejects.toThrow(
        'the criteria does not exist',
      )
    },
    TEST_TIMEOUT_MS,
  )
})

describe('the run configuration', () => {
  const faultOf = async (overrides: Record<string, unknown>) => {
    const made = await setup(overrides)
    const result = await cli(cliArgs(made))
    expect(result.code).toBe(1)
    expect(await exists(made.run)).toBe(false)
    return { text: result.err, file: made.configFile }
  }

  it(
    'refuses a configuration of trial 1 with no thresholds.animation',
    async () => {
      const { text, file } = await faultOf({ thresholds: { picture: 60, set: 70 } })

      expect(text).toBe(`init: ${file}: thresholds.animation is missing\n`)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'names a missing key',
    async () => {
      const { text, file } = await faultOf({ limits: undefined })

      expect(text).toBe(`init: ${file}: limits is missing\n`)
    },
    TEST_TIMEOUT_MS,
  )

  it.each([
    ['gatewayPort', 80, 'is not a whole number from 1024 to 65535'],
    ['gatewayPort', 40213.5, 'is not a whole number from 1024 to 65535'],
    ['run', 'one', 'is not a number'],
    ['trial', '', 'is not a text'],
    ['pin', 'relative/pin', 'is not an absolute path'],
    ['slots', ['no-such-slot'], 'names no slot of the manifest: no-such-slot'],
    ['slots', 'some', 'is not a list of slot names or all'],
    ['thresholds', { picture: 101, set: null }, 'picture is not a number from 0 to 100 or null'],
    ['thresholds', { picture: null }, 'animation is missing'],
    ['thresholds', { picture: null, animation: null }, 'screenshot is missing'],
    [
      'thresholds',
      { picture: null, animation: null, screenshot: 101, set: null },
      'screenshot is not a number from 0 to 100 or null',
    ],
    ['thresholds', { picture: null, animation: null, screenshot: null }, 'set is missing'],
    ['limits', { runUsd: 10, slotUsd: 2, minutes: 90 }, 'modelCalls is missing'],
    [
      'limits',
      { runUsd: 10, slotUsd: 2, minutes: 90, modelCalls: 0 },
      'limits.modelCalls is not a whole number above 0 or null',
    ],
    [
      'limits',
      { runUsd: 10, slotUsd: 2, minutes: 90, modelCalls: 1.5 },
      'limits.modelCalls is not a whole number above 0 or null',
    ],
    [
      'limits',
      { runUsd: 10, slotUsd: 2, minutes: 90, modelCalls: 'none' },
      'limits.modelCalls is not a whole number above 0 or null',
    ],
    ['limits', { runUsd: -1, slotUsd: 2, minutes: 90, modelCalls: 5 }, 'runUsd is not a number above 0'],
    ['gates', { palette: { maxColors: 'x' } }, 'palette.maxColors is not a number or a flag'],
    ['judge', { samples: 0, model: 'm', checkModel: 'c' }, 'samples is not a whole number above 0'],
    [
      'judge',
      { samples: 5, model: 'm', checkModel: 'c', concurrency: 0 },
      'judge.concurrency is not a whole number from 1 to 8',
    ],
    [
      'judge',
      { samples: 5, model: 'm', checkModel: 'c', concurrency: 9 },
      'judge.concurrency is not a whole number from 1 to 8',
    ],
    [
      'judge',
      { samples: 5, model: 'm', checkModel: 'c', concurrency: 2.5 },
      'judge.concurrency is not a whole number from 1 to 8',
    ],
    ['designerModel', 7, 'is not a text'],
    ['baseline', 'yes', 'is not true or false'],
    ['leakCheck', 'maybe', 'is not on or off'],
  ])(
    'names the key %s with the value %j',
    async (key, value, fault) => {
      const { text, file } = await faultOf({ [key]: value })

      const name = key
      expect(text.startsWith(`init: ${file}: ${name}`)).toBe(true)
      expect(text).toContain(fault)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'makes the run and records modelCalls null when the limit is null',
    async () => {
      const made = await setup({ limits: { runUsd: 10, slotUsd: 2, minutes: 90, modelCalls: null } })

      const result = await cli(cliArgs(made))

      expect(result.code).toBe(0)
      const saved = JSON.parse(await readFile(join(made.run, 'private', 'run.json'), 'utf8')) as RunConfig
      expect(saved.limits.modelCalls).toBeNull()
    },
    TEST_TIMEOUT_MS,
  )

  describe('the slot groups', () => {
    const base = { runUsd: 10, slotUsd: 3, minutes: 90, modelCalls: 200 }
    const saved = async (made: Setup) =>
      JSON.parse(await readFile(join(made.run, 'private', 'run.json'), 'utf8')) as RunConfig

    it(
      'makes the run with two groups and records both keys',
      async () => {
        const groups = {
          'enemy-a': ['enemy-a', 'enemy-a-2'],
          'shield-block': ['shield-block', 'shield-block-2', 'shield-block-3'],
        }
        const made = await setup({ limits: { ...base, groups, groupUsd: 3 } })

        const result = await cli(cliArgs(made))

        expect(result.code).toBe(0)
        const { limits } = await saved(made)
        expect(limits.groups).toEqual(groups)
        expect(limits.groupUsd).toBe(3)
      },
      TEST_TIMEOUT_MS,
    )

    it(
      'names a group with no groupUsd',
      async () => {
        const { text, file } = await faultOf({ limits: { ...base, groups: { 'enemy-a': ['enemy-a'] } } })

        expect(text).toBe(`init: ${file}: limits.groupUsd is missing\n`)
      },
      TEST_TIMEOUT_MS,
    )

    it.each([0, -1, 'three', null])(
      'names a groupUsd of %j that is not a number above 0',
      async (groupUsd) => {
        const { text, file } = await faultOf({
          limits: { ...base, groups: { 'enemy-a': ['enemy-a'] }, groupUsd },
        })

        expect(text).toBe(`init: ${file}: limits.groupUsd is not a number above 0\n`)
      },
      TEST_TIMEOUT_MS,
    )

    it(
      'names a group slot that the manifest does not have',
      async () => {
        const { text, file } = await faultOf({
          limits: { ...base, groups: { floor: ['floor-13'] }, groupUsd: 3 },
        })

        expect(text).toBe(`init: ${file}: limits.groups names no slot of the manifest: floor-13\n`)
      },
      TEST_TIMEOUT_MS,
    )

    it(
      'checks the group slots against the manifest when slots is all',
      async () => {
        const { text, file } = await faultOf({
          slots: 'all',
          limits: { ...base, groups: { floor: ['enemy-a', 'floor-13'] }, groupUsd: 3 },
        })

        expect(text).toBe(`init: ${file}: limits.groups names no slot of the manifest: floor-13\n`)
      },
      TEST_TIMEOUT_MS,
    )

    it(
      'accepts a group slot that is not in slots of the run',
      async () => {
        const made = await setup({
          slots: ['enemy-a'],
          limits: { ...base, groups: { 'enemy-a': ['enemy-a', 'enemy-a-2'] }, groupUsd: 3 },
        })

        const result = await cli(cliArgs(made))

        expect(result.code).toBe(0)
      },
      TEST_TIMEOUT_MS,
    )

    it(
      'names a slot in two groups',
      async () => {
        const { text, file } = await faultOf({
          limits: {
            ...base,
            groups: { 'enemy-a': ['enemy-a', 'enemy-a-2'], frames: ['enemy-a-2'] },
            groupUsd: 3,
          },
        })

        expect(text).toBe(`init: ${file}: limits.groups puts the slot enemy-a-2 in two groups\n`)
      },
      TEST_TIMEOUT_MS,
    )

    it.each([[[]], [['enemy-a', '']], ['enemy-a']])(
      'names a group that is not a list of one or more slot names (%j)',
      async (list) => {
        const { text, file } = await faultOf({ limits: { ...base, groups: { floor: list }, groupUsd: 3 } })

        expect(text).toBe(`init: ${file}: limits.groups.floor is not a list of one or more slot names\n`)
      },
      TEST_TIMEOUT_MS,
    )

    it(
      'names groups that is not an object',
      async () => {
        const { text, file } = await faultOf({ limits: { ...base, groups: ['enemy-a'], groupUsd: 3 } })

        expect(text).toBe(`init: ${file}: limits.groups is not an object\n`)
      },
      TEST_TIMEOUT_MS,
    )

    it(
      'makes a run of trial 1 with no groups and no groupUsd in run.json',
      async () => {
        const made = await setup()

        const result = await cli(cliArgs(made))

        expect(result.code).toBe(0)
        const { limits } = await saved(made)
        expect(limits).toEqual({ runUsd: 10, slotUsd: 2, minutes: 90, modelCalls: 200 })
        expect(Object.keys(limits)).not.toContain('groups')
        expect(Object.keys(limits)).not.toContain('groupUsd')
      },
      TEST_TIMEOUT_MS,
    )
  })

  it(
    'names a file that is not JSON',
    async () => {
      const made = await setup()
      await writeFile(made.configFile, 'not json')

      const result = await cli(cliArgs(made))

      expect(result).toEqual({ code: 1, out: '', err: `init: ${made.configFile}: the text is not valid JSON\n` })
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'accepts a list of slots of the manifest and numbers for the thresholds',
    async () => {
      const made = await setup({
        slots: ['floor-base'],
        thresholds: { picture: 60, animation: 60, screenshot: 60, set: 70 },
      })

      const facts = await init(made)

      expect(facts.slots).toEqual(['floor-base'])
      expect(facts.thresholds).toEqual({ picture: 60, animation: 60, screenshot: 60, set: 70 })
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'prints the fault lines of the pin check, ends with exit code 1, and makes no folder',
    async () => {
      const broken = await createPinFixture()
      try {
        await rm(join(broken.folder, 'node_modules'), { recursive: true })
        const made = await setup({ pin: broken.folder })

        const result = await cli(cliArgs(made), broken.repo)

        expect(result.code).toBe(1)
        expect(result.err).toContain('trial-pin: the installed workbench has version none')
        expect(result.err).not.toContain('init: ')
        expect(await exists(made.run)).toBe(false)
      } finally {
        await broken.cleanup()
      }
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'writes no text of the brief or of the criteria to run.json',
    async () => {
      const made = await setup()
      await init(made)

      const text = await readFile(join(made.run, 'private', 'run.json'), 'utf8')
      expect(text).not.toContain(BRIEF_TEXT)
      expect(text).not.toContain(CRITERIA_TEXT)
    },
    TEST_TIMEOUT_MS,
  )
})

describe('the secret store of the run', () => {
  it(
    'holds only pixellab with a token of 32 hexadecimal characters, and makes the criteria one line',
    async () => {
      const made = await setup()
      await init(made)

      const store = createSecretStore({ file: join(made.run, 'private', 'secrets.json') })
      expect(await store.names()).toEqual(['pixellab'])
      expect((await store.get(['pixellab'])).pixellab).toMatch(/^[0-9a-f]{32}$/)
      expect(await modeOf(join(made.run, 'private', 'secrets.json'))).toBe(0o600)
      const criteria = join(made.run, 'private', 'criteria.txt')
      expect(await modeOf(criteria)).toBe(0o600)
      expect(await readFile(criteria, 'utf8')).toBe(`${CRITERIA_TEXT} line three line four`)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'gives a new token to each run',
    async () => {
      const first = await setup()
      const second = await setup()
      await init(first)
      await init(second)

      const token = async (made: Setup) =>
        (await createSecretStore({ file: join(made.run, 'private', 'secrets.json') }).get(['pixellab'])).pixellab
      expect(await token(first)).not.toBe(await token(second))
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'writes the text of the criteria to no other file of the run folder or of the copy',
    async () => {
      const made = await setup()
      await init(made)

      const holding: string[] = []
      for (const folder of [made.run, made.project]) {
        for (const path of Object.keys(await filesOf(folder))) {
          if ((await readFile(join(folder, path), 'utf8').catch(() => '')).includes(CRITERIA_TEXT)) {
            holding.push(join(folder, path))
          }
        }
      }
      expect(holding).toEqual([join(made.run, 'private', 'criteria.txt')])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'prints none of the values',
    async () => {
      const made = await setup()
      const result = await cli(cliArgs(made))

      const token = (await createSecretStore({ file: join(made.run, 'private', 'secrets.json') }).get(['pixellab']))
        .pixellab
      expect(result.out + result.err).not.toContain(token)
      expect(result.out + result.err).not.toContain(CRITERIA_TEXT)
    },
    TEST_TIMEOUT_MS,
  )
})

describe('init points the copy at the gateway', () => {
  const stateFile = (project: string) => join(project, 'workbench', 'model', 'state.json')
  const servicesOf = async (project: string) => {
    const state = JSON.parse(await readFile(stateFile(project), 'utf8')) as {
      entities: { components: { type: string; enabled: boolean; fields: Record<string, unknown> }[] }[]
    }
    return state.entities.flatMap(({ components }) => components).filter(({ type }) => type === SERVICES_TYPE)
  }

  it(
    'adds one Services component with the URL of the gateway and the definition file, and changes no other file',
    async () => {
      const made = await setup()
      const before = await filesOf(made.project)

      await init(made)

      expect(await servicesOf(made.project)).toEqual([
        {
          id: expect.stringMatching(/^c_/) as string,
          type: SERVICES_TYPE,
          enabled: true,
          fields: { [SERVICES_FIELDS.image]: 'http://127.0.0.1:40213/v2' },
        },
      ])
      const after = await filesOf(made.project)
      const changed = Object.keys(after).filter((path) => after[path] !== before[path])
      expect(changed.sort()).toEqual([
        `/workbench/model/definitions/${SERVICES_TYPE}.json`,
        '/workbench/model/state.json',
      ])
      expect(Object.keys(before).every((path) => path in after)).toBe(true)
      const definition = JSON.parse(
        await readFile(join(made.project, 'workbench', 'model', 'definitions', `${SERVICES_TYPE}.json`), 'utf8'),
      ) as unknown
      expect(definition).toEqual({
        id: SERVICES_TYPE,
        label: 'Services',
        fields: [{ id: SERVICES_FIELDS.image, label: 'image', type: 'string' }],
      })
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'keeps the definition file that the copy has',
    async () => {
      const made = await setup()
      const file = join(made.project, 'workbench', 'model', 'definitions', `${SERVICES_TYPE}.json`)
      await writeFile(file, '{"kept":true}\n')

      await init(made)

      expect(await readFile(file, 'utf8')).toBe('{"kept":true}\n')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'ends with a fault when the copy has a Services component, and changes no file',
    async () => {
      const made = await setup()
      await init(made)
      const second = { ...made, run: join(made.base, 'run-2') }
      const before = await filesOf(made.project)

      const result = await cli(cliArgs(second))

      expect(result).toEqual({ code: 1, out: '', err: 'init: the project has a Services component\n' })
      expect(await filesOf(made.project)).toEqual(before)
      expect(await exists(second.run)).toBe(false)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'sends the requests of a Generate stage with no service to the gateway of the run',
    async () => {
      const made = await setup()
      await init(made)
      const [component] = await servicesOf(made.project)
      const scripts = await loadScripts(stagesFolder)
      const script = scripts.find(({ name }) => name === 'Generate')
      const services = scripts.find(({ name }) => name === 'Services')
      if (script === undefined || services === undefined) {
        throw new Error('the stage scripts are missing')
      }
      const props = Object.fromEntries(
        Object.entries(services.props).map(([name, field]) => [name, component.fields[field]]),
      )
      const urls: string[] = []
      const handler = script.handlers.run as unknown as (props: unknown, context: unknown) => Promise<unknown>
      const stop = new Error('stop')

      await expect(
        handler(
          { name: 'Generate', prompt: 'a red ship' },
          {
            sidecar: { props: Object.keys(script.props), stage: script.stage, code: script.code },
            event: { type: 'run', values: {} },
            self: { component: 'c_1', entity: 'e_1', componentType: script.componentType },
            bytes: { put: () => Promise.resolve('h'), get: () => Promise.resolve(undefined) },
            secrets: { pixellab: 'fake-token-0123456789' },
            signal: new AbortController().signal,
            progress: () => undefined,
            fetch: (url: string) => {
              urls.push(url)
              return Promise.reject(stop)
            },
            ref: () => undefined,
            entitiesWith: () => [
              {
                id: 'e_s',
                enabled: true,
                components: [{ id: 'c_s', entity: 'e_s', componentType: SERVICES_TYPE, enabled: true, props }],
              },
            ],
          },
        ),
      ).rejects.toThrow('stop')

      expect(urls).toEqual(['http://127.0.0.1:40213/v2/create-image-pixen'])
    },
    TEST_TIMEOUT_MS,
  )
})

describe('start begins the time of the run', () => {
  const clockAt = (iso: string) => () => Date.parse(iso)

  it(
    'writes startedAt, prints the run and the time, and keeps the first time on a second start',
    async () => {
      const made = await setup()
      await init(made)
      const state = join(made.run, 'private', 'state.json')

      const first = await startRun(made.run, { clock: clockAt('2026-12-20T10:00:00.000Z') })

      expect(first).toBe('2026-12-20T10:00:00.000Z')
      expect(JSON.parse(await readFile(state, 'utf8'))).toEqual({ startedAt: '2026-12-20T10:00:00.000Z' })
      const before = await readFile(state, 'utf8')
      await expect(startRun(made.run, { clock: clockAt('2026-12-20T11:00:00.000Z') })).rejects.toThrow(
        'the run started at 2026-12-20T10:00:00.000Z.',
      )
      expect(await readFile(state, 'utf8')).toBe(before)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'prints start: <run> at <time> and ends the second start with exit code 1',
    async () => {
      const made = await setup()
      await init(made)

      const first = await cli(['start', made.run])
      const second = await cli(['start', made.run])

      expect(first.code).toBe(0)
      expect(first.out).toMatch(new RegExp(`^start: ${made.run} at \\d{4}-\\d\\d-\\d\\dT[\\d:.]+Z\\n$`))
      const startedAt = (
        JSON.parse(await readFile(join(made.run, 'private', 'state.json'), 'utf8')) as {
          startedAt: string
        }
      ).startedAt
      expect(first.out).toBe(`start: ${made.run} at ${startedAt}\n`)
      expect(second).toEqual({ code: 1, out: '', err: `start: the run started at ${startedAt}.\n` })
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'ends with a fault for a folder that is no run',
    async () => {
      const made = await setup()

      const result = await cli(['start', made.base])

      expect(result.code).toBe(1)
      expect(result.err).toBe(`start: ${made.base} is not a run folder\n`)
    },
    TEST_TIMEOUT_MS,
  )
})

describe('the usage', () => {
  it(
    'gives exit code 2 for a command that does not exist',
    async () => {
      const result = await cli(['frobnicate'])

      expect(result.code).toBe(2)
      expect(result.err).toContain('usage:')
    },
    TEST_TIMEOUT_MS,
  )
})

describe('init makes the work folder and the designer settings', () => {
  const saved = { xdg: process.env.XDG_CONFIG_HOME, secrets: process.env.WISHEM_SECRETS_FILE }
  afterEach(() => {
    for (const [key, value] of [
      ['XDG_CONFIG_HOME', saved.xdg],
      ['WISHEM_SECRETS_FILE', saved.secrets],
    ] as const) {
      if (value === undefined) {
        // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
  })

  const settingsOf = async (run: string): Promise<{ permissions: Record<string, unknown> }> =>
    JSON.parse(await readFile(join(run, 'private', 'designer-settings.json'), 'utf8')) as {
      permissions: Record<string, unknown>
    }

  const expected = (made: Setup, stores: string[]) => {
    const work = join(made.run, 'work')
    const kit = join(made.base, 'kit')
    return {
      permissions: {
        defaultMode: 'dontAsk',
        additionalDirectories: [made.project, work],
        allow: [
          `Read(/${made.project}/**)`,
          `Read(/${work}/**)`,
          'Bash(wishem-driver *)',
          `Bash(wishem-image-trial submit ${made.run})`,
          `Bash(wishem-image-trial status ${made.run})`,
          `Bash(wishem-image-trial pictures ${made.run})`,
          'Bash(ls)',
          `Bash(ls ${work})`,
          `Bash(ls ${work}/*)`,
        ],
        deny: [
          `Read(/${join(made.run, 'private')}/**)`,
          `Read(/${kit}/**)`,
          `Read(/${pin.folder}/**)`,
          ...stores.map((file) => `Read(/${file})`),
          ...[join(made.run, 'private'), kit, pin.folder].flatMap((folder) => [
            `Bash(*${folder}/*)`,
            `Bash(*${folder})`,
            `Bash(*${folder} *)`,
          ]),
          ...stores.flatMap((file) => [`Bash(*${file})`, `Bash(*${file} *)`]),
          'Bash(ls * *)',
          'Bash(ls *..*)',
          'Bash(ls *~*)',
          'Bash(ls *$*)',
          'Bash(ls *`*)',
        ],
      },
    }
  }

  const bashDenied = (settings: { permissions: Record<string, unknown> }, command: string): boolean =>
    (settings.permissions.deny as string[])
      .filter((rule) => rule.startsWith('Bash(') && rule.endsWith(')'))
      .some((rule) =>
        new RegExp(
          `^${rule
            .slice(5, -1)
            .split('*')
            .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
            .join('.*')}$`,
        ).test(command),
      )

  const ruleMatches = (rule: string, command: string): boolean =>
    new RegExp(
      `^${rule
        .slice(5, -1)
        .split('*')
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('.*')}$`,
    ).test(command)

  // A deny rule wins over an allow rule.
  const bashAllowed = (settings: { permissions: Record<string, unknown> }, command: string): boolean =>
    (settings.permissions.allow as string[]).some((rule) => rule.startsWith('Bash(') && ruleMatches(rule, command)) &&
    !bashDenied(settings, command)

  it(
    'allows ls of the work folder and refuses ls of a private place',
    async () => {
      delete process.env.WISHEM_SECRETS_FILE
      const made = await setup()
      const run = join(made.base, 'kit-run')
      await init(made, { run })
      const settings = await settingsOf(run)

      const work = join(run, 'work')
      for (const command of ['ls', `ls ${work}`, `ls ${work}/pictures`, `ls ${work}/`]) {
        expect(bashAllowed(settings, command), command).toBe(true)
      }
      for (const command of [
        'ls ..',
        'ls ../private',
        'ls ../../kit',
        `ls ${work}/../private`,
        `ls ${join(run, 'private')}/`,
        `ls ${run}/priv*`,
        'ls ~',
        'ls $HOME',
        `ls -la ${join(run, 'private')}`,
        `ls ${work} ${join(run, 'private')}`,
        `ls ${work}/a ${join(run, 'private')}`,
        `ls ${work}/$X`,
        `ls ${work}/\`x\``,
        `ls ${join(made.base, 'kit')}/`,
        `ls ${pin.folder}`,
      ]) {
        expect(bashAllowed(settings, command), command).toBe(false)
      }
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'denies a shell command that names a private place, and none that only shares its start',
    async () => {
      delete process.env.WISHEM_SECRETS_FILE
      const made = await setup()
      const kit = join(made.base, 'kit')
      const run = join(made.base, 'kit-run')
      await init(made, { run })
      const settings = await settingsOf(run)
      const store = join(homedir(), '.config', 'wishem', 'secrets.json')

      for (const command of [
        `wishem-image-trial submit ${run}`,
        `wishem-image-trial status ${run}`,
        `wishem-image-trial pictures ${run}`,
        'wishem-driver shot a.png',
      ]) {
        expect(bashDenied(settings, command), command).toBe(false)
      }
      for (const command of [
        `cat ${kit}/x`,
        `cat ${kit}`,
        `ls ${kit}`,
        `cat ${kit}/brief.md`,
        `cat ${join(run, 'private')}/state.json`,
        `cat ${pin.folder}/a`,
        `cat ${store}`,
        `cat ${store} | x`,
      ]) {
        expect(bashDenied(settings, command), command).toBe(true)
      }
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'makes work/ (mode 0700), writes work to run.json, and writes the settings (mode 0600) with the user store',
    async () => {
      delete process.env.WISHEM_SECRETS_FILE
      delete process.env.XDG_CONFIG_HOME
      const made = await setup()
      const facts = await init(made)

      const work = join(made.run, 'work')
      expect(facts.work).toBe(work)
      expect((await readRun(made.run)).work).toBe(work)
      expect(await readdir(work)).toEqual([])
      expect(await modeOf(work)).toBe(0o700)
      expect(await modeOf(join(made.run, 'private', 'designer-settings.json'))).toBe(0o600)
      expect(await settingsOf(made.run)).toEqual(expected(made, [join(homedir(), '.config', 'wishem', 'secrets.json')]))
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'names the store of WISHEM_SECRETS_FILE after the user store, and the XDG store as the user store',
    async () => {
      process.env.XDG_CONFIG_HOME = '/xdg/home'
      process.env.WISHEM_SECRETS_FILE = '/given/store/secrets.json'
      const made = await setup()
      await init(made)

      expect(await settingsOf(made.run)).toEqual(
        expected(made, ['/xdg/home/wishem/secrets.json', '/given/store/secrets.json']),
      )
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'refuses a run folder inside the trial kit, and makes no folder',
    async () => {
      const made = await setup()
      const run = join(made.base, 'kit', 'runs', '1')
      const before = await filesOf(made.base)

      await expect(init(made, { run })).rejects.toThrow(`the run folder must be outside ${join(made.base, 'kit')}`)
      const result = await cli(cliArgs({ ...made, run }))

      expect(result).toEqual({
        code: 1,
        out: '',
        err: `init: the run folder must be outside ${join(made.base, 'kit')}\n`,
      })
      expect(await filesOf(made.base)).toEqual(before)
      expect(await exists(join(made.base, 'kit', 'runs'))).toBe(false)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'refuses a copy inside the trial kit, and a run folder or a copy inside the pin',
    async () => {
      const made = await setup()
      const kit = join(made.base, 'kit')
      const before = await filesOf(made.base)

      await expect(init(made, { project: join(kit, 'copy') })).rejects.toThrow(`the project must be outside ${kit}`)
      await expect(init(made, { run: join(pin.folder, 'run') })).rejects.toThrow(
        `the run folder must be outside ${pin.folder}`,
      )
      await expect(init(made, { project: join(pin.folder, 'copy') })).rejects.toThrow(
        `the project must be outside ${pin.folder}`,
      )
      expect(await filesOf(made.base)).toEqual(before)
      expect(await exists(made.run)).toBe(false)
      expect(await exists(join(pin.folder, 'run'))).toBe(false)
    },
    TEST_TIMEOUT_MS,
  )
})

describe('an open vision', () => {
  const VISION_TEXT = 'fake-vision-5e2a'

  const withVision = async (overrides: Record<string, unknown> = { leakCheck: 'off' }) => {
    const made = await setup(overrides)
    const vision = join(made.base, 'kit', 'vision.md')
    await writeFile(vision, `${VISION_TEXT}\nline two\n\n`)
    return { made, vision }
  }

  it(
    'copies the vision file and records its sha256 and no text',
    async () => {
      const { made, vision } = await withVision()
      const result = await cli([...cliArgs(made), '--vision', vision])

      expect(result).toEqual({ code: 0, out: `init: ${made.run}\n`, err: '' })
      const bytes = await readFile(vision)
      const copy = join(made.run, 'private', 'vision.md')
      expect(await readFile(copy)).toEqual(bytes)
      expect(await modeOf(copy)).toBe(0o600)
      const facts = await readRun(made.run)
      expect(facts.visionSha256).toBe(createHash('sha256').update(bytes).digest('hex'))
      expect(await readFile(join(made.run, 'private', 'run.json'), 'utf8')).not.toContain(VISION_TEXT)
      expect((await readVision(made.run, facts))?.startsWith(VISION_TEXT)).toBe(true)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'makes a hidden vision with no vision file',
    async () => {
      const made = await setup()
      await init(made)
      const facts = await readRun(made.run)
      expect(facts.visionSha256).toBeUndefined()
      expect(await exists(join(made.run, 'private', 'vision.md'))).toBe(false)
      expect(await readVision(made.run, facts)).toBeUndefined()
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'refuses an open vision when the leak check is on, and makes no folder',
    async () => {
      const { made, vision } = await withVision({})
      const result = await cli([...cliArgs(made), '--vision', vision])

      expect(result).toEqual({ code: 1, out: '', err: 'init: an open vision needs leakCheck off\n' })
      expect(await exists(made.run)).toBe(false)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'refuses a vision file inside the copy',
    async () => {
      const made = await setup({ leakCheck: 'off' })
      const vision = join(made.project, 'vision.md')
      await writeFile(vision, VISION_TEXT)
      const result = await cli([...cliArgs(made), '--vision', vision])

      expect(result).toEqual({
        code: 1,
        out: '',
        err: 'init: the vision must be outside the run folder and the project\n',
      })
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'refuses a read of the folder of the vision file in the designer settings',
    async () => {
      const made = await setup({ leakCheck: 'off' })
      const other = join(made.base, 'visions')
      await mkdir(other)
      const vision = join(other, 'vision.md')
      await writeFile(vision, VISION_TEXT)
      await init(made, { vision })
      const settings = JSON.parse(await readFile(join(made.run, 'private', 'designer-settings.json'), 'utf8')) as {
        permissions: { deny: string[] }
      }
      expect(settings.permissions.deny).toContain(`Read(/${other}/**)`)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'refuses a run folder inside the folder of the vision file',
    async () => {
      const made = await setup({ leakCheck: 'off' })
      const other = join(made.base, 'visions')
      await mkdir(other)
      const vision = join(other, 'vision.md')
      await writeFile(vision, VISION_TEXT)
      await expect(init(made, { vision, run: join(other, 'run') })).rejects.toThrow(
        `the run folder must be outside ${other}`,
      )
    },
    TEST_TIMEOUT_MS,
  )
})
