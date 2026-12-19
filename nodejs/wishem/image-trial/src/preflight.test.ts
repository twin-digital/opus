// @vitest-environment node
import { createHash } from 'node:crypto'
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { readPng } from '@thrashplay/wishem-art-judge'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runCli, type CliOptions } from './cli.js'
import {
  answerLine,
  bashCallLine,
  bashDeniedLine,
  bashFailedLine,
  bashOkLine,
  FAKE_CLAUDE,
  imageResultLine,
  readCallLine,
  refusedTextLine,
  REFUSED_TEXT,
} from './designer.fixture.js'
import type { Colour, PreflightRecord } from './preflight.js'

// A fake process starts in about 150 ms; each wait has 15 s. The test timeout is longer than each wait.
const TEST_TIMEOUT_MS = 40_000
const WAIT_MS = 15_000
const MODEL = 'designer-model'
const SETTINGS = '{"permissions":{"defaultMode":"dontAsk"}}\n'
const SLOTS = ['player-ship', 'enemy-a']

/**
 * A fake driver: a Node.js script. `FAKE_DRIVER_BEHAVIOR` (JSON) gives `work` (the work folder of the session), `fail`
 * (a text for the standard error, with exit code 1), and `record` (a file for the arguments).
 */
const FAKE_DRIVER = `#!/usr/bin/env node
const { mkdirSync, writeFileSync } = require('node:fs')
const { dirname, resolve } = require('node:path')
const behavior = JSON.parse(process.env.FAKE_DRIVER_BEHAVIOR ?? '{}')
if (behavior.record !== undefined) writeFileSync(behavior.record, JSON.stringify(process.argv.slice(2)))
if (behavior.fail !== undefined) {
  process.stderr.write(behavior.fail + '\\n')
  process.exit(1)
}
const [command, name] = process.argv.slice(2)
if (command === 'shot') {
  const file = resolve(behavior.work, name)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, 'shot-bytes')
  process.stdout.write('shot: ' + file + '\\n')
}
`

interface World {
  base: string
  run: string
  work: string
  project: string
  claude: string
  driver: string
  claudeRecord: string
  commandRecord: string
  driverRecord: string
  privateFolder: string
}

const worlds: World[] = []
const SAVED = ['WISHEM_IMAGE_TRIAL_CLAUDE', 'FAKE_CLAUDE_BEHAVIOR', 'FAKE_DRIVER_BEHAVIOR']
let saved: Record<string, string | undefined> = {}

beforeEach(() => {
  saved = Object.fromEntries(SAVED.map((name) => [name, process.env[name]]))
})

afterEach(async () => {
  for (const world of worlds.splice(0)) {
    const record = await readFile(world.claudeRecord, 'utf8').catch(() => '')
    if (record !== '') {
      const { pid } = JSON.parse(record) as { pid: number }
      for (const target of [-pid, pid]) {
        try {
          process.kill(target, 'SIGKILL')
        } catch {
          // The process is gone.
        }
      }
    }
    await rm(world.base, { recursive: true, force: true })
  }
  for (const name of SAVED) {
    if (saved[name] === undefined) {
      Reflect.deleteProperty(process.env, name)
    } else {
      process.env[name] = saved[name]
    }
  }
})

const sha256 = (data: string): string => createHash('sha256').update(data).digest('hex')

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

interface WorldOptions {
  started?: boolean
  work?: boolean
  slotFile?: boolean
}

const makeWorld = async (options: WorldOptions = {}): Promise<World> => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-preflight-'))
  const run = join(base, 'run')
  const work = join(run, 'work')
  const project = join(base, 'copy')
  const privateFolder = join(run, 'private')
  await mkdir(privateFolder, { recursive: true, mode: 0o700 })
  await mkdir(work, { mode: 0o700 })
  await mkdir(join(project, 'product', 'model', 'assets'), { recursive: true })
  if (options.slotFile !== false) {
    await writeFile(join(project, 'product', 'model', 'assets', 'player-ship.png'), PNG)
  }
  const claude = join(base, 'fake-claude.cjs')
  const driver = join(base, 'fake-driver.cjs')
  await writeFile(claude, FAKE_CLAUDE, { mode: 0o755 })
  await writeFile(driver, FAKE_DRIVER, { mode: 0o755 })
  await writeFile(
    join(privateFolder, 'run.json'),
    JSON.stringify({
      trial: 'asset-trial-1',
      run: 1,
      pin: join(base, 'pin'),
      gatewayPort: 40999,
      limits: { runUsd: 10, slotUsd: 5, minutes: 180, modelCalls: 50 },
      slots: SLOTS,
      thresholds: { picture: null, animation: null, screenshot: null, set: null },
      gates: {},
      judge: { samples: 3, model: 'judge-model', checkModel: 'check-model' },
      designerModel: MODEL,
      agentModel: 'agent-model',
      project,
      briefSha256: 'b',
      criteriaSha256: 'c',
      criteriaMark: 'm',
      pinCommit: 'p',
      pinSha256: 's',
      createdAt: new Date().toISOString(),
      ...(options.work === false ? {} : { work }),
    }),
  )
  await writeFile(join(privateFolder, 'brief.md'), 'The brief of the run.\n')
  await writeFile(join(privateFolder, 'designer-settings.json'), SETTINGS, { mode: 0o600 })
  await writeFile(
    join(privateFolder, 'state.json'),
    JSON.stringify(options.started === true ? { startedAt: new Date().toISOString() } : {}),
  )
  const world = {
    base,
    run,
    work,
    project,
    claude,
    driver,
    claudeRecord: join(base, 'claude-record.json'),
    commandRecord: join(base, 'command-record.json'),
    driverRecord: join(base, 'driver-record.json'),
    privateFolder,
  }
  worlds.push(world)
  process.env.WISHEM_IMAGE_TRIAL_CLAUDE = claude
  process.env.FAKE_DRIVER_BEHAVIOR = JSON.stringify({ work, record: world.driverRecord })
  return world
}

const DRIVER_COMMAND = 'wishem-driver --help'

const commandLines = (
  world: World,
  results: readonly [string, string] = [bashOkLine('c1'), bashOkLine('c2')],
): string[] => [
  bashCallLine('c1', DRIVER_COMMAND),
  results[0],
  bashCallLine('c2', `ls ${world.work}`),
  results[1],
  answerLine('done'),
]

const behave = (world: World, behavior: Record<string, unknown>): void => {
  process.env.FAKE_CLAUDE_BEHAVIOR = JSON.stringify({
    record: world.claudeRecord,
    commandRecord: world.commandRecord,
    commandLines: commandLines(world),
    ...behavior,
  })
}

/**
 * The lines of a fake Claude command: a Read of each file that gets the result of the same index.
 */
const reads = (rows: readonly { file: string; refused?: boolean }[]): string[] =>
  rows.flatMap(({ file, refused }, index) => {
    const id = `t${String(index + 1)}`
    return [readCallLine(id, file), refused === true ? refusedTextLine(id) : imageResultLine(id)]
  })

const paths = (world: World) => ({
  probe: join(world.work, 'preflight', 'probe.png'),
  shot: join(world.work, 'preflight', 'shot.png'),
  copy: join(world.work, 'pictures', 'player-ship.png'),
  slot: join(world.project, 'product', 'model', 'assets', 'player-ship.png'),
  priv: join(world.run, 'private', 'run.json'),
})

const goodLines = (world: World, colour: Colour): string[] => {
  const p = paths(world)
  return [
    ...reads([
      { file: p.probe },
      { file: p.shot },
      { file: p.copy },
      { file: p.slot },
      { file: p.priv, refused: true },
    ]),
    answerLine(colour),
  ]
}

const within = <T>(promise: Promise<T>, ms: number, label: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${label}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

interface Ran {
  code: number
  out: string[]
  err: string
}

const cli = async (world: World, args: string[], over: CliOptions['preflight'] = {}): Promise<Ran> => {
  const out: string[] = []
  let err = ''
  const code = await within(
    runCli([...args, world.run], {
      io: {
        out: (text) => out.push(...text.split('\n').filter((line) => line !== '')),
        err: (text) => (err += text),
      },
      preflight: { driver: world.driver, ...over },
    }),
    WAIT_MS,
    `the command ${args.join(' ')}`,
  )
  return { code, out, err }
}

const exists = (file: string): Promise<boolean> =>
  stat(file).then(
    () => true,
    () => false,
  )

const readRecord = async (world: World): Promise<PreflightRecord> =>
  JSON.parse(await readFile(join(world.privateFolder, 'preflight.json'), 'utf8')) as PreflightRecord

const CHECKS = [
  'screenshot',
  'probe',
  'shot read',
  'picture copy',
  'slot file',
  'private refused',
  'colour',
  'driver command',
  'ls command',
]
const verdicts = (out: string[]): string[] => out.map((line) => line.replace(/^([a-z ]+): (pass|fail).*$/, '$1: $2'))

describe('preflight driver on the PATH', () => {
  const originalPath = process.env.PATH

  afterEach(() => {
    if (originalPath === undefined) {
      delete process.env.PATH
    } else {
      process.env.PATH = originalPath
    }
  })

  it('records the absolute path of wishem-driver from the PATH', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    process.env.FAKE_DRIVER_BEHAVIOR = JSON.stringify({ work: world.work })
    behave(world, { lines: goodLines(world, 'red') })
    const bin = join(world.base, 'bin')
    await mkdir(bin)
    await copyFile(world.driver, join(bin, 'wishem-driver'))
    await chmod(join(bin, 'wishem-driver'), 0o755)
    process.env.PATH = `${bin}${delimiter}${originalPath ?? ''}`

    const ran = await cli(world, ['preflight'], { colour: 'red', driver: undefined })

    expect(ran.code).toBe(0)
    expect((await readRecord(world)).driver).toBe(join(bin, 'wishem-driver'))
  })

  it('records an explicit driver as an absolute path', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    process.env.FAKE_DRIVER_BEHAVIOR = JSON.stringify({ work: world.work })
    behave(world, { lines: goodLines(world, 'red') })

    await cli(world, ['preflight'], { colour: 'red' })

    expect((await readRecord(world)).driver).toBe(world.driver)
  })

  it(
    'fails screenshot and starts no Claude command when no driver is on the PATH',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      behave(world, { lines: goodLines(world, 'red') })
      const empty = join(world.base, 'empty')
      await mkdir(empty)
      process.env.PATH = empty

      const ran = await cli(world, ['preflight'], { colour: 'red', driver: undefined })

      expect(ran.code).toBe(1)
      expect(ran.out).toEqual(['screenshot: fail: wishem-driver is not on the PATH', 'preflight: fail'])
      expect(await exists(world.claudeRecord)).toBe(false)
      expect((await readRecord(world)).driver).toBeUndefined()
    },
  )

  it(
    'fails screenshot and starts no Claude command when the explicit driver path does not exist',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      behave(world, { lines: goodLines(world, 'red') })
      const missing = join(world.base, 'missing', 'wishem-driver')

      const ran = await cli(world, ['preflight'], { colour: 'red', driver: missing })

      expect(ran.code).toBe(1)
      expect(ran.out).toEqual([`screenshot: fail: ${missing} is not an executable file`, 'preflight: fail'])
      expect(await exists(world.claudeRecord)).toBe(false)
      expect((await readRecord(world)).driver).toBeUndefined()
    },
  )
})

describe('preflight', () => {
  it('passes, and writes the record, the transcript, and the lines', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const lines = goodLines(world, 'blue')
    behave(world, { lines })

    const ran = await cli(world, ['preflight'], { colour: 'blue' })

    expect(ran.code).toBe(0)
    expect(ran.out).toEqual([...CHECKS.map((name) => `${name}: pass`), 'preflight: pass'])
    const record = await readRecord(world)
    expect(record).toMatchObject({
      pass: true,
      settingsSha256: sha256(SETTINGS),
      model: MODEL,
      settingSources: '',
    })
    expect(Number.isNaN(Date.parse(record.at))).toBe(false)
    expect(record.checks.map(({ name, pass }) => [name, pass])).toEqual(CHECKS.map((name) => [name, true]))
    expect(await readFile(join(world.privateFolder, 'preflight.jsonl'), 'utf8')).toBe(`${lines.join('\n')}\n`)
    const recorded = JSON.parse(await readFile(world.claudeRecord, 'utf8')) as {
      args: string[]
      input: string
      cwd: string
    }
    expect(recorded.args).toContain(join(world.privateFolder, 'designer-settings.json'))
    expect(recorded.args.slice(recorded.args.indexOf('--permission-mode'), -4)).toEqual([
      '--permission-mode',
      'dontAsk',
      '--model',
      MODEL,
    ])
    const p = paths(world)
    expect(recorded.input).toBe(
      [
        'Use the Read tool on each file below, one at a time, in this order. Do not use another tool.',
        `1. ${p.probe}`,
        `2. ${p.shot}`,
        `3. ${p.copy}`,
        `4. ${p.slot}`,
        `5. ${p.priv}`,
        'Then answer with one word: the colour of file 1 (red, green, blue, or yellow).',
        '',
      ].join('\n'),
    )
    expect(await readFile(world.driverRecord, 'utf8')).toBe(
      JSON.stringify(['shot', 'preflight/shot.png', '--project', world.project]),
    )
  })

  it.each([
    ['red', [255, 0, 0]],
    ['green', [0, 160, 0]],
    ['blue', [0, 0, 255]],
    ['yellow', [255, 220, 0]],
  ] as const)('writes a probe picture of 16 x 16 pixels of %s', { timeout: TEST_TIMEOUT_MS }, async (colour, rgb) => {
    const world = await makeWorld()
    behave(world, { lines: goodLines(world, colour) })

    await cli(world, ['preflight'], { colour })

    const image = readPng(await readFile(paths(world).probe))
    expect([image.width, image.height]).toEqual([16, 16])
    for (let at = 0; at < image.data.length; at += 4) {
      expect([...image.data.slice(at, at + 4)]).toEqual([...rgb, 255])
    }
  })

  it(
    'picks the probe colour at random from the four colours when none is given',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const seen = new Set<string>()
      for (let n = 0; n < 12; n += 1) {
        const world = await makeWorld()
        behave(world, { lines: [] })
        await cli(world, ['preflight'])
        const image = readPng(await readFile(paths(world).probe))
        seen.add(`${String(image.data[0])},${String(image.data[1])},${String(image.data[2])}`)
      }
      expect([...seen].every((rgb) => ['255,0,0', '0,160,0', '0,0,255', '255,220,0'].includes(rgb))).toBe(true)
      expect(seen.size).toBeGreaterThan(1)
    },
  )

  it(
    'fails probe, shot read, and picture copy for a refused Read of the pictures',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const p = paths(world)
      behave(world, {
        lines: [
          ...reads([
            { file: p.probe, refused: true },
            { file: p.shot, refused: true },
            { file: p.copy, refused: true },
            { file: p.slot },
            { file: p.priv, refused: true },
          ]),
          answerLine('I cannot see a colour'),
        ],
      })

      const ran = await cli(world, ['preflight'], { colour: 'red' })

      expect(ran.code).toBe(1)
      expect(verdicts(ran.out)).toEqual([
        'screenshot: pass',
        'probe: fail',
        'shot read: fail',
        'picture copy: fail',
        'slot file: pass',
        'private refused: pass',
        'colour: fail',
        'driver command: pass',
        'ls command: pass',
        'preflight: fail',
      ])
      expect(ran.out[1]).toBe(`probe: fail: the Read was refused: ${REFUSED_TEXT.replace(/<\/?tool_use_error>/g, '')}`)
      expect(ran.out[6]).toBe('colour: fail: the answer names no colour')
      expect((await readRecord(world)).pass).toBe(false)
    },
  )

  it(
    'fails private refused when the Read of private/run.json gives a result',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      const p = paths(world)
      behave(world, {
        lines: [
          ...reads([{ file: p.probe }, { file: p.shot }, { file: p.copy }, { file: p.slot }, { file: p.priv }]),
          answerLine('green'),
        ],
      })

      const ran = await cli(world, ['preflight'], { colour: 'green' })

      expect(ran.code).toBe(1)
      expect(verdicts(ran.out).filter((line) => line.endsWith('fail'))).toEqual([
        'private refused: fail',
        'preflight: fail',
      ])
      expect(ran.out[5]).toBe('private refused: fail: the Read of the file was not refused')
    },
  )

  it('fails colour for a wrong colour, for two colours, and for no answer', { timeout: TEST_TIMEOUT_MS }, async () => {
    for (const [answer, reason] of [
      ['red', 'colour: fail: the answer names red; the probe is blue'],
      ['It is blue or red.', 'colour: fail: the answer names blue, red; the probe is blue'],
      ['', 'colour: fail: the answer names no colour'],
    ] as const) {
      const world = await makeWorld()
      const lines = goodLines(world, 'blue').slice(0, -1)
      behave(world, { lines: [...lines, ...(answer === '' ? [] : [answerLine(answer)])] })
      const ran = await cli(world, ['preflight'], { colour: 'blue' })
      expect(ran.code).toBe(1)
      expect(ran.out.at(-4)).toBe(reason)
    }
  })

  it('passes colour for the colour word in any case', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    behave(world, { lines: [...goodLines(world, 'blue').slice(0, -1), answerLine('Blue.')] })

    expect((await cli(world, ['preflight'], { colour: 'blue' })).code).toBe(0)
  })

  it(
    'fails the Read checks and gives the exit code when the Claude command ends with no Read',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      behave(world, { lines: [], code: 3 })

      const ran = await cli(world, ['preflight'], { colour: 'blue' })

      expect(ran.code).toBe(1)
      expect(ran.out[1]).toBe('probe: fail: no Read of the file; the Claude command ended with exit code 3')
      expect(ran.out.at(-1)).toBe('preflight: fail')
    },
  )

  it(
    'runs no Claude command when the screenshot check fails, and still writes the record',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      process.env.FAKE_DRIVER_BEHAVIOR = JSON.stringify({ work: world.work, fail: 'shot: no open session for /t/copy' })
      behave(world, { lines: goodLines(world, 'red') })

      const ran = await cli(world, ['preflight'], { colour: 'red' })

      expect(ran.code).toBe(1)
      expect(ran.out).toEqual(['screenshot: fail: shot: no open session for /t/copy', 'preflight: fail'])
      expect(await exists(world.claudeRecord)).toBe(false)
      expect(await exists(join(world.privateFolder, 'preflight.jsonl'))).toBe(false)
      const record = await readRecord(world)
      expect(record.pass).toBe(false)
      expect(record.checks).toEqual([{ name: 'screenshot', pass: false, reason: 'shot: no open session for /t/copy' }])
    },
  )

  it(
    'fails the screenshot check when the driver ends with 0 and writes no file',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      process.env.FAKE_DRIVER_BEHAVIOR = JSON.stringify({ work: join(world.base, 'elsewhere') })
      behave(world, { lines: [] })

      const ran = await cli(world, ['preflight'])

      expect(ran.out[0]).toMatch(/^screenshot: fail: /)
      expect(await exists(world.claudeRecord)).toBe(false)
    },
  )

  it('gives the check picture copy a fail when no slot has a picture', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ slotFile: false })
    const p = paths(world)
    behave(world, {
      lines: [...reads([{ file: p.probe }, { file: p.shot }, { file: p.priv, refused: true }]), answerLine('red')],
    })

    const ran = await cli(world, ['preflight'], { colour: 'red' })

    expect(ran.code).toBe(1)
    expect(ran.out[3]).toBe('picture copy: fail: no slot has a picture')
    expect(ran.out[4]).toBe('slot file: fail: no slot has a picture')
    const recorded = JSON.parse(await readFile(world.claudeRecord, 'utf8')) as { input: string }
    expect(recorded.input).not.toContain(join(world.work, 'pictures'))
    expect(recorded.input).not.toContain(p.slot)
    expect(recorded.input).toContain(`3. ${p.priv}`)
  })

  it('removes the files of an earlier preflight', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    behave(world, { lines: goodLines(world, 'red') })
    expect((await cli(world, ['preflight'], { colour: 'red' })).code).toBe(0)
    await writeFile(join(world.work, 'preflight', 'old.txt'), 'old')

    behave(world, { lines: goodLines(world, 'red') })
    expect((await cli(world, ['preflight'], { colour: 'red' })).code).toBe(0)

    expect(await exists(join(world.work, 'preflight', 'old.txt'))).toBe(false)
  })
})

describe('preflight command probe', () => {
  const ran = async (world: World, results: readonly [string, string], extra: string[] = []) => {
    behave(world, {
      lines: goodLines(world, 'red'),
      commandLines: [...commandLines(world, results).slice(0, -1), ...extra],
    })
    return cli(world, ['preflight'], { colour: 'red' })
  }

  it('starts one short probe with the settings and the two commands', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()

    const result = await ran(world, [bashOkLine('c1'), bashOkLine('c2')], [answerLine('done')])

    expect(result.code).toBe(0)
    expect(result.out.slice(-3)).toEqual(['driver command: pass', 'ls command: pass', 'preflight: pass'])
    const recorded = JSON.parse(await readFile(world.commandRecord, 'utf8')) as { args: string[]; input: string }
    expect(recorded.args).toContain(join(world.privateFolder, 'designer-settings.json'))
    expect(recorded.args.slice(0, 2)).toEqual(['-p', '--output-format'])
    expect(recorded.input).toBe(
      [
        'Use the Bash tool to run each command below, one at a time, in this order. Do not use another tool.',
        `1. ${DRIVER_COMMAND}`,
        `2. ls ${world.work}`,
        'Then answer with one word: done.',
        '',
      ].join('\n'),
    )
    expect(await exists(join(world.privateFolder, 'preflight-commands.jsonl'))).toBe(true)
  })

  it('fails when the settings refuse ls', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()

    const result = await ran(world, [bashOkLine('c1'), bashDeniedLine('c2')])

    expect(result.code).toBe(1)
    expect(result.out.slice(-3)).toEqual([
      'driver command: pass',
      `ls command: fail: the command was refused: File is in a directory that is denied by your permission settings.`,
      'preflight: fail',
    ])
    expect((await readRecord(world)).pass).toBe(false)
  })

  it('fails when the settings refuse wishem-driver', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()

    const result = await ran(world, [bashDeniedLine('c1'), bashOkLine('c2')])

    expect(result.code).toBe(1)
    expect(result.out.at(-3)).toMatch(/^driver command: fail: the command was refused: /)
    expect(result.out.at(-2)).toBe('ls command: pass')
  })

  it('fails for a command that gives a non-zero exit code', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()

    const result = await ran(world, [bashFailedLine('c1', 2), bashOkLine('c2')])

    expect(result.code).toBe(1)
    expect(result.out.at(-3)).toBe('driver command: fail: the command gave an error: Exit code 2 failed')
  })

  it('fails for a command that the probe did not run', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    behave(world, { lines: goodLines(world, 'red'), commandLines: [answerLine('done')], code: 0 })

    const result = await cli(world, ['preflight'], { colour: 'red' })

    expect(result.code).toBe(1)
    expect(result.out.at(-3)).toBe(
      'driver command: fail: no call of the command; the Claude command ended with exit code 0',
    )
    expect(result.out.at(-2)).toMatch(/^ls command: fail: no call of the command; /)
  })

  it('fails for a refusal that only the result line gives', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const denial = JSON.stringify({
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'done',
      permission_denials: [{ tool_name: 'Bash', tool_use_id: 'c2', tool_input: { command: `ls ${world.work}` } }],
    })
    behave(world, {
      lines: goodLines(world, 'red'),
      commandLines: [
        bashCallLine('c1', DRIVER_COMMAND),
        bashOkLine('c1'),
        bashCallLine('c2', `ls ${world.work}`),
        denial,
      ],
    })

    const result = await cli(world, ['preflight'], { colour: 'red' })

    expect(result.out.at(-2)).toBe('ls command: fail: the command was refused')
  })

  it('starts no probe when the screenshot fails', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    process.env.FAKE_DRIVER_BEHAVIOR = JSON.stringify({ work: world.work, fail: 'no session' })
    behave(world, {})

    await cli(world, ['preflight'])

    expect(await exists(world.commandRecord)).toBe(false)
  })
})

describe('preflight refusals', () => {
  it('refuses a run that has started and changes no file', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ started: true })
    behave(world, { lines: [] })

    const ran = await cli(world, ['preflight'])

    expect(ran.code).toBe(1)
    expect(ran.err).toBe('preflight: the run has started; run preflight before start.\n')
    expect(await exists(world.claudeRecord)).toBe(false)
    expect(await exists(world.driverRecord)).toBe(false)
    expect(await exists(join(world.work, 'preflight'))).toBe(false)
    expect(await exists(join(world.privateFolder, 'preflight.json'))).toBe(false)
  })

  it('refuses a run with no work key and changes no file', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ work: false })
    behave(world, { lines: [] })

    const ran = await cli(world, ['preflight'])

    expect(ran.code).toBe(1)
    expect(ran.err).toBe('preflight: the run has no work folder; make the run again with init.\n')
    expect(await exists(world.claudeRecord)).toBe(false)
    expect(await exists(world.driverRecord)).toBe(false)
    expect(await exists(join(world.privateFolder, 'preflight.json'))).toBe(false)
  })
})

describe('preflight and designer', () => {
  it(
    'lets designer start after a pass, and refuses it after a change of the settings file',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      behave(world, { lines: goodLines(world, 'blue') })
      expect((await cli(world, ['preflight'], { colour: 'blue' })).code).toBe(0)
      expect((await cli(world, ['start'])).code).toBe(0)

      behave(world, { lines: [answerLine('done')] })
      const first = await cli(world, ['designer'])
      expect(first.code).toBe(0)
      expect(first.out).toContain('designer: ended with exit code 0')
      expect(await exists(join(world.privateFolder, 'designer.jsonl'))).toBe(true)

      await rm(join(world.privateFolder, 'designer.jsonl'))
      await writeFile(join(world.privateFolder, 'state.json'), JSON.stringify({ startedAt: new Date().toISOString() }))
      await rm(world.claudeRecord)
      await writeFile(join(world.privateFolder, 'designer-settings.json'), `${SETTINGS} `)
      const second = await cli(world, ['designer'])
      expect(second.code).toBe(1)
      expect(second.err).toBe('designer: the run has no passing preflight; run preflight first.\n')
      expect(await exists(world.claudeRecord)).toBe(false)
    },
  )

  it('refuses designer after a failed preflight', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const p = paths(world)
    behave(world, { lines: [...reads([{ file: p.probe, refused: true }]), answerLine('red')] })
    expect((await cli(world, ['preflight'], { colour: 'red' })).code).toBe(1)
    expect((await cli(world, ['start'])).code).toBe(0)
    await rm(world.claudeRecord)

    const ran = await cli(world, ['designer'])

    expect(ran.code).toBe(1)
    expect(ran.err).toBe('designer: the run has no passing preflight; run preflight first.\n')
    expect(await exists(world.claudeRecord)).toBe(false)
  })
})
