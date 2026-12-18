// @vitest-environment node
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runCli } from './cli.js'
import { classifyReadRefusal, designerPrompt, runDesigner, startDesigner, type ReadCall } from './designer.js'
import {
  bashCallLine,
  bashDeniedLine,
  FAKE_CLAUDE,
  finalLine,
  imageResultLine,
  missingResultLine,
  readCallLine,
  refusedListLine,
  refusedTextLine,
} from './designer.fixture.js'

const feed = (lines: string[]): { file: string; picture: boolean }[][] => {
  const calls = new Map<string, ReadCall>()
  return lines.map((line) => [...classifyReadRefusal(line, calls)])
}

describe('classifyReadRefusal', () => {
  it('gives no refusal for a Read that shows a picture', () => {
    expect(feed([readCallLine('t1', '/w/a.png'), imageResultLine('t1')])).toEqual([[], []])
  })

  it('gives a refusal of a picture for a text result and for a list result', () => {
    expect(feed([readCallLine('t1', '/w/a.png'), refusedTextLine('t1')])[1]).toEqual([
      { file: '/w/a.png', picture: true },
    ])
    expect(feed([readCallLine('t2', '/w/b.jpg'), refusedListLine('t2')])[1]).toEqual([
      { file: '/w/b.jpg', picture: true },
    ])
  })

  it.each(['.png', '.jpg', '.jpeg', '.gif', '.webp'])('knows the extension %s in lower and in upper case', (ext) => {
    for (const name of [`/w/x${ext}`, `/w/X${ext.toUpperCase()}`]) {
      expect(feed([readCallLine('t', name), refusedTextLine('t')])[1]).toEqual([{ file: name, picture: true }])
    }
  })

  it('gives a refusal that is not a picture for a text file', () => {
    expect(feed([readCallLine('t1', '/r/private/run.json'), refusedTextLine('t1')])[1]).toEqual([
      { file: '/r/private/run.json', picture: false },
    ])
  })

  it('gives no refusal for a file that does not exist', () => {
    expect(feed([readCallLine('t1', '/w/old.png'), missingResultLine('t1')])[1]).toEqual([])
  })

  it('gives no refusal for a result without a call that is a Read', () => {
    expect(feed([bashCallLine('t1', 'ls'), bashDeniedLine('t1')])[1]).toEqual([])
    expect(feed([bashDeniedLine('unknown')])[0]).toEqual([])
  })

  it('gives the refusals of the result line, and none that it gave before', () => {
    const lines = [
      readCallLine('t1', '/w/a.png'),
      refusedTextLine('t1'),
      finalLine([
        { id: 't1', file: '/w/a.png' },
        { id: 't9', file: '/w/z.PNG' },
        { id: 't8', file: '/w/notes.txt' },
        { id: 't7', file: '/w/b.png', tool: 'Bash' },
      ]),
    ]
    expect(feed(lines)[2]).toEqual([
      { file: '/w/z.PNG', picture: true },
      { file: '/w/notes.txt', picture: false },
    ])
  })

  it('skips a line that is not JSON', () => {
    expect(feed(['not json', '', '[1]', '{"type":"user"}'])).toEqual([[], [], [], []])
  })
})

describe('designerPrompt', () => {
  const prompt = designerPrompt('The brief.\n', { run: '/t/run', project: '/t/copy', work: '/t/run/work' })

  it('starts with the brief and a blank line, then the section Your files', () => {
    expect(prompt.startsWith('The brief.\n\n## Your files\n\n')).toBe(true)
  })

  it('names the paths, the commands, and the work-folder rule', () => {
    for (const text of [
      'The game project: /t/copy',
      'Your work folder: /t/run/work',
      '`wishem-driver shot <name>.png`',
      '`wishem-image-trial pictures /t/run`',
      '/t/run/work/pictures/',
      '`wishem-image-trial submit /t/run`',
      '`wishem-image-trial status /t/run`',
      'Look at each PNG file with the Read tool.',
      'Save each screenshot and each other file in your work folder. Do not use a scratchpad folder or another folder.',
    ]) {
      expect(prompt).toContain(text)
    }
  })
})

describe('designerPrompt with a vision', () => {
  const paths = { run: '/t/run', project: '/t/copy', work: '/t/run/work' }

  it('gives the brief, the section The vision, the vision, and Your files in this order', () => {
    const prompt = designerPrompt('fake-brief-7c1d\n', paths, 'fake-vision-5e2a\nline two\n\n')

    expect(
      prompt.startsWith('fake-brief-7c1d\n\n## The vision\n\nfake-vision-5e2a\nline two\n\n## Your files\n\n'),
    ).toBe(true)
  })

  it('has no section The vision for a hidden vision', () => {
    const prompt = designerPrompt('fake-brief-7c1d\n', paths)

    expect(prompt).not.toContain('## The vision')
    expect(prompt.startsWith('fake-brief-7c1d\n\n## Your files\n\n')).toBe(true)
  })
})

// The fake starts in about 100 ms; each wait has 10 s or more. The test timeout is longer than each wait.
const TEST_TIMEOUT_MS = 40_000
const WAIT_MS = 15_000
const GRACE_MS = 300
const MODEL = 'designer-model'
const NOW = Date.parse('2026-12-18T10:00:00.000Z')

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

const waitForFile = (file: string): Promise<void> =>
  vi.waitFor(async () => stat(file).then(() => undefined), { timeout: WAIT_MS, interval: 25 })

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')

const gone = (pid: number): boolean => {
  try {
    process.kill(-pid, 0)
    return false
  } catch (error) {
    return (error as { code?: string }).code === 'ESRCH'
  }
}

const untilGone = (pid: number): Promise<boolean> =>
  vi
    .waitFor(
      () => {
        if (!gone(pid)) {
          throw new Error('alive')
        }
      },
      { timeout: WAIT_MS, interval: 50 },
    )
    .then(
      () => true,
      () => gone(pid),
    )

interface World {
  base: string
  run: string
  work: string
  project: string
  fake: string
  record: string
  child: string
  go: string
  transcript: string
}

const worlds: World[] = []
const SAVED = [
  'WISHEM_IMAGE_TRIAL_CLAUDE',
  'FAKE_CLAUDE_BEHAVIOR',
  'WISHEM_IMAGE_TRIAL_OPERATOR',
  'WISHEM_SECRETS_FILE',
  'WISHEM_JUDGE_CRITERIA',
  'WISHEM_DRIVER_PROJECT',
]
let saved: Record<string, string | undefined> = {}

beforeEach(() => {
  saved = Object.fromEntries(SAVED.map((name) => [name, process.env[name]]))
})

const recordedPids = async (world: World): Promise<number[]> => {
  const pids: number[] = []
  const record = await readFile(world.record, 'utf8').catch(() => '')
  if (record !== '') {
    pids.push((JSON.parse(record) as { pid: number }).pid)
  }
  const child = Number(await readFile(world.child, 'utf8').catch(() => ''))
  if (child > 0) {
    pids.push(child)
  }
  return pids
}

afterEach(async () => {
  for (const world of worlds.splice(0)) {
    for (const pid of await recordedPids(world)) {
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

interface WorldOptions {
  started?: boolean
  ended?: { why: string; at: string; submit?: number }
  preflight?: 'pass' | 'fail' | 'none' | 'stale-settings' | 'other-model'
  work?: boolean
  transcript?: boolean
}

const makeWorld = async (options: WorldOptions = {}): Promise<World> => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-designer-'))
  const run = join(base, 'run')
  const work = join(run, 'work')
  const project = join(base, 'copy')
  await mkdir(join(run, 'private'), { recursive: true, mode: 0o700 })
  await mkdir(work, { mode: 0o700 })
  await mkdir(project)
  const fake = join(base, 'fake-claude.cjs')
  await writeFile(fake, FAKE_CLAUDE, { mode: 0o755 })
  const facts = {
    trial: 'asset-trial-1',
    run: 1,
    pin: join(base, 'pin'),
    gatewayPort: 40999,
    limits: { runUsd: 10, slotUsd: 5, minutes: 180, modelCalls: 50 },
    slots: 'all',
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
    createdAt: new Date(NOW).toISOString(),
    ...(options.work === false ? {} : { work }),
  }
  const priv = join(run, 'private')
  await writeFile(join(priv, 'run.json'), JSON.stringify(facts))
  await writeFile(join(priv, 'brief.md'), 'The brief of the run.\n')
  const settings = '{"permissions":{"defaultMode":"dontAsk"}}\n'
  await writeFile(join(priv, 'designer-settings.json'), settings, { mode: 0o600 })
  const state = {
    ...(options.started === false ? {} : { startedAt: new Date().toISOString() }),
    ...(options.ended === undefined ? {} : { ended: options.ended }),
  }
  await writeFile(join(priv, 'state.json'), JSON.stringify(state))
  const kind = options.preflight ?? 'pass'
  if (kind !== 'none') {
    await writeFile(
      join(priv, 'preflight.json'),
      JSON.stringify({
        at: new Date(NOW).toISOString(),
        pass: kind !== 'fail',
        settingsSha256: kind === 'stale-settings' ? sha256('other') : sha256(settings),
        model: kind === 'other-model' ? 'other-model' : MODEL,
        settingSources: '',
        checks: [],
      }),
    )
  }
  if (options.transcript === true) {
    await writeFile(join(priv, 'designer.jsonl'), '')
  }
  const world = {
    base,
    run,
    work,
    project,
    fake,
    record: join(base, 'record.json'),
    child: join(base, 'child.pid'),
    go: join(base, 'go'),
    transcript: join(priv, 'designer.jsonl'),
  }
  worlds.push(world)
  process.env.WISHEM_IMAGE_TRIAL_CLAUDE = fake
  return world
}

const behave = (world: World, behavior: Record<string, unknown>): void => {
  process.env.FAKE_CLAUDE_BEHAVIOR = JSON.stringify({ record: world.record, child: world.child, ...behavior })
}

const capture = () => {
  const out: string[] = []
  const err: string[] = []
  return {
    out,
    err,
    io: {
      out: (text: string) => out.push(text),
      err: (text: string) => err.push(text),
    },
  }
}

const readRecord = async (world: World) =>
  JSON.parse(await readFile(world.record, 'utf8')) as {
    args: string[]
    input: string
    cwd: string
    env: Record<string, string | null>
    pid: number
  }

const stateOf = async (world: World) =>
  JSON.parse(await readFile(join(world.run, 'private', 'state.json'), 'utf8')) as { ended?: Record<string, unknown> }

const REFUSED_LINES = [readCallLine('t1', '/t/elsewhere/a.png'), refusedTextLine('t1')]

describe('designer starts the Claude command', () => {
  it(
    'gives the arguments, the folder, the environment, the input, and the transcript',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      process.env.WISHEM_IMAGE_TRIAL_OPERATOR = 'operator-secret'
      process.env.WISHEM_SECRETS_FILE = '/secret/file'
      process.env.WISHEM_JUDGE_CRITERIA = '/secret/criteria'
      behave(world, { lines: [readCallLine('t1', '/w/a.png'), imageResultLine('t1'), finalLine([])] })
      const { io, out, err } = capture()

      const code = await within(runCli(['designer', world.run], { io }), WAIT_MS, 'the designer command')

      expect(code).toBe(0)
      const record = await readRecord(world)
      expect(record.args).toEqual([
        '-p',
        '--output-format',
        'stream-json',
        '--verbose',
        '--settings',
        join(world.run, 'private', 'designer-settings.json'),
        '--setting-sources',
        '',
        '--strict-mcp-config',
        '--permission-mode',
        'dontAsk',
        '--model',
        MODEL,
        '--add-dir',
        world.project,
        '--add-dir',
        world.work,
      ])
      expect(record.cwd).toBe(await realpath(world.work))
      expect(record.env).toEqual({
        WISHEM_DRIVER_PROJECT: world.project,
        WISHEM_IMAGE_TRIAL_OPERATOR: null,
        WISHEM_SECRETS_FILE: null,
        WISHEM_JUDGE_CRITERIA: null,
      })
      expect(record.input).toBe(
        designerPrompt('The brief of the run.\n', { run: world.run, project: world.project, work: world.work }),
      )
      const lines = (await readFile(world.transcript, 'utf8')).split('\n').filter((line) => line !== '')
      expect(lines).toHaveLength(3)
      expect((await stat(world.transcript)).mode & 0o777).toBe(0o600)
      expect(out.join('')).toBe(`designer: started ${String(record.pid)}\ndesigner: ended with exit code 0\n`)
      expect(err.join('')).toBe('')
    },
  )

  it('ends with the exit code of the Claude command', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    behave(world, { code: 7 })
    const { io, out } = capture()

    expect(await within(runCli(['designer', world.run], { io }), WAIT_MS, 'the designer command')).toBe(7)
    expect(out.join('')).toContain('designer: ended with exit code 7\n')
  })

  it.each([
    ['a run that has not started', { started: false }, 'the run has not started.'],
    ['a run that ended', { ended: { why: 'time', at: 'a' } }, 'the run ended: time.'],
    ['a run with a transcript', { transcript: true }, 'the run has a designer transcript.'],
    ['a run with no preflight', { preflight: 'none' }, 'the run has no passing preflight; run preflight first.'],
    ['a failed preflight', { preflight: 'fail' }, 'the run has no passing preflight; run preflight first.'],
    [
      'a changed settings file',
      { preflight: 'stale-settings' },
      'the run has no passing preflight; run preflight first.',
    ],
    ['a changed model', { preflight: 'other-model' }, 'the run has no passing preflight; run preflight first.'],
    ['a run with no work folder', { work: false }, 'the run has no work folder; make the run again with init.'],
  ] as const)('refuses %s, with no start', { timeout: TEST_TIMEOUT_MS }, async (_name, options, message) => {
    const world = await makeWorld(options)
    behave(world, {})
    const { io, out, err } = capture()
    const before = (await readdir(join(world.run, 'private'))).sort()

    const code = await within(runCli(['designer', world.run], { io }), WAIT_MS, 'the designer command')

    expect(code).toBe(1)
    expect(err.join('')).toBe(`designer: ${message}\n`)
    expect(out.join('')).toBe('')
    await expect(readFile(world.record, 'utf8')).rejects.toThrow()
    expect((await readdir(join(world.run, 'private'))).sort()).toEqual(before)
  })
})

describe('the run monitor', () => {
  it('ends the run at a refused Read of a picture, and no process stays', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    behave(world, { lines: REFUSED_LINES, hold: true })
    const { io, out, err } = capture()

    const code = await within(runDesigner(world.run, { io, stopGraceMs: GRACE_MS }), WAIT_MS, 'the stop')

    expect(code).toBe(4)
    expect(err.join('')).toBe('designer: a Read of /t/elsewhere/a.png was refused; the run ended (read-denied)\n')
    expect(out.join('')).toMatch(/^designer: started \d+\n$/)
    const status = await runCli(['status', world.run], { io })
    expect(status).toBe(0)
    expect(out.join('')).toContain('ended: read-denied\n')
    const state = JSON.parse(await readFile(join(world.run, 'private', 'state.json'), 'utf8')) as {
      ended: { why: string; at: string; file: string }
    }
    expect(state.ended).toEqual({ why: 'read-denied', at: expect.any(String), file: '/t/elsewhere/a.png' })
    const pids = await recordedPids(world)
    expect(pids).toHaveLength(2)
    for (const pid of pids) {
      expect(await untilGone(pid)).toBe(true)
    }
    const next = capture()
    expect(await runCli(['submit', world.run], { io: next.io })).toBe(1)
    expect(next.err.join('')).toBe('submit: the run ended: read-denied.\n')
  })

  it('stops the group when the end cannot be written', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    behave(world, { lines: REFUSED_LINES, hold: true })
    const lock = join(world.run, 'private', 'submit.lock')
    await writeFile(lock, String(process.pid))
    const time = { value: Date.now() }
    const clock = {
      now: () => time.value,
      sleep: (ms: number) => {
        time.value += ms
        return Promise.resolve()
      },
    }
    const { io, err } = capture()

    try {
      const code = await within(runDesigner(world.run, { io, clock, stopGraceMs: GRACE_MS }), WAIT_MS, 'the stop')

      expect(code).toBe(1)
      expect(err.join('')).toBe(
        'designer: a Read of /t/elsewhere/a.png was refused; the end was not written: a submit runs.\n',
      )
      const state = JSON.parse(await readFile(join(world.run, 'private', 'state.json'), 'utf8')) as { ended?: unknown }
      expect(state.ended).toBeUndefined()
      for (const pid of await recordedPids(world)) {
        expect(await untilGone(pid)).toBe(true)
      }
    } finally {
      await rm(lock, { force: true })
      for (const pid of await recordedPids(world)) {
        if (!gone(pid)) {
          process.kill(-pid, 'SIGKILL')
        }
      }
    }
  })

  it('stops a command that ignores SIGTERM with SIGKILL', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    behave(world, { lines: REFUSED_LINES, hold: true, ignoreTerm: true })
    const { io } = capture()

    const result = await within(
      startDesigner(world.run, { prompt: 'p', transcript: world.transcript, watch: true, io, stopGraceMs: GRACE_MS }),
      WAIT_MS,
      'the stop',
    )

    expect(result).toEqual({ code: 4, refused: '/t/elsewhere/a.png' })
    for (const pid of await recordedPids(world)) {
      expect(await untilGone(pid)).toBe(true)
    }
  })

  it(
    'does not end the run at a refused Read of a text file or at a missing file',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      behave(world, {
        lines: [
          readCallLine('t1', join(world.run, 'private', 'run.json')),
          refusedTextLine('t1'),
          readCallLine('t2', join(world.work, 'old.png')),
          missingResultLine('t2'),
        ],
      })
      const { io, err } = capture()

      expect(await within(runDesigner(world.run, { io }), WAIT_MS, 'the designer')).toBe(0)

      expect(err.join('')).toBe('')
      expect((await stateOf(world)).ended?.why).toBe('designer-exit')
      expect((await readFile(world.transcript, 'utf8')).split('\n').filter((line) => line !== '')).toHaveLength(4)
    },
  )

  it('ends the run at a refusal in the result line only', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    behave(world, { lines: [finalLine([{ id: 't9', file: '/t/x/B.JPG' }])], hold: true })
    const { io, err } = capture()

    expect(await within(runDesigner(world.run, { io, stopGraceMs: GRACE_MS }), WAIT_MS, 'the stop')).toBe(4)
    expect(err.join('')).toContain('a Read of /t/x/B.JPG was refused; the run ended (read-denied)')
  })

  it.each([
    ['at the end of the window', 0, 1000, true],
    ['after the window', 1, 1000, false],
  ])('a refusal %s', { timeout: TEST_TIMEOUT_MS }, async (_name, extra, windowMs, stops) => {
    const world = await makeWorld()
    behave(world, { lines: REFUSED_LINES, waitBefore: world.go })
    const time = { value: 0 }
    const clock = { now: () => time.value, sleep: () => Promise.resolve() }
    const { io, err } = capture()

    const running = startDesigner(world.run, {
      prompt: 'p',
      transcript: world.transcript,
      watch: true,
      io,
      clock,
      windowMs,
      stopGraceMs: GRACE_MS,
    })
    await waitForFile(world.record)
    time.value = windowMs + extra
    await writeFile(world.go, '')
    const result = await within(running, WAIT_MS, 'the designer')

    const state = JSON.parse(await readFile(join(world.run, 'private', 'state.json'), 'utf8')) as { ended?: unknown }
    if (stops) {
      expect(result.code).toBe(4)
      expect(state.ended).toBeDefined()
    } else {
      expect(result).toEqual({ code: 0 })
      expect(state.ended).toMatchObject({ why: 'designer-exit' })
      expect(err.join('')).toBe('designer: a Read of /t/elsewhere/a.png was refused\n')
    }
  })

  it('keeps an end that the run had before', { timeout: TEST_TIMEOUT_MS }, async () => {
    const ended = { why: 'pass', at: 'earlier', submit: 2 }
    const world = await makeWorld({ ended })
    behave(world, { lines: REFUSED_LINES })
    const { io } = capture()

    const result = await within(
      startDesigner(world.run, { prompt: 'p', transcript: world.transcript, watch: true, io }),
      WAIT_MS,
      'the designer',
    )

    expect(result.code).toBe(0)
    const state = JSON.parse(await readFile(join(world.run, 'private', 'state.json'), 'utf8')) as { ended?: unknown }
    expect(state.ended).toEqual(ended)
  })
})

describe('the end of the designer process', () => {
  it.each([0, 3])(
    'ends the run at once with designer-exit when the process ends with code %i',
    { timeout: TEST_TIMEOUT_MS },
    async (exit) => {
      const world = await makeWorld()
      behave(world, { code: exit })
      const { io, out } = capture()

      const code = await within(runDesigner(world.run, { io }), WAIT_MS, 'the designer')

      expect(code).toBe(exit)
      expect(out.join('')).toContain(`designer: ended with exit code ${String(exit)}\n`)
      expect((await stateOf(world)).ended).toEqual({ why: 'designer-exit', at: expect.any(String) })
      const status = capture()
      expect(await runCli(['status', world.run], { io: status.io })).toBe(0)
      expect(status.out.join('')).toContain('ended: designer-exit\n')
      const next = capture()
      expect(await runCli(['submit', world.run], { io: next.io })).toBe(1)
      expect(next.err.join('')).toBe('submit: the run ended: designer-exit.\n')
    },
  )

  it('keeps the end of a limit that the run has when the process ends', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld()
    const startedAt = new Date(Date.now() - 181 * 60_000).toISOString()
    await writeFile(join(world.run, 'private', 'state.json'), JSON.stringify({ startedAt }))
    behave(world, {})
    const { io } = capture()

    await within(startDesigner(world.run, { prompt: 'p', transcript: world.transcript, watch: true, io }), WAIT_MS, 'x')

    expect((await stateOf(world)).ended?.why).toBe('time')
  })

  it(
    'keeps a pass that the run gets while the process runs when the process ends with code 0',
    { timeout: TEST_TIMEOUT_MS },
    async () => {
      const world = await makeWorld()
      behave(world, { waitBefore: world.go })
      const { io } = capture()

      const running = startDesigner(world.run, { prompt: 'p', transcript: world.transcript, watch: true, io })
      await waitForFile(world.record)
      const ended = { why: 'pass', at: 'earlier', submit: 2 }
      await writeFile(
        join(world.run, 'private', 'state.json'),
        JSON.stringify({ startedAt: new Date().toISOString(), ended }),
      )
      await writeFile(world.go, '')
      const result = await within(running, WAIT_MS, 'the designer')

      expect(result.code).toBe(0)
      expect((await stateOf(world)).ended).toEqual(ended)
      expect(JSON.stringify(await stateOf(world))).not.toContain('designer-exit')
    },
  )

  it('does not end the run for a process that is not watched', { timeout: TEST_TIMEOUT_MS }, async () => {
    const world = await makeWorld({ started: false })
    behave(world, {})
    const { io } = capture()

    await within(
      startDesigner(world.run, { prompt: 'p', transcript: world.transcript, watch: false, io }),
      WAIT_MS,
      'x',
    )

    expect(await stateOf(world)).not.toHaveProperty('ended')
  })
})
