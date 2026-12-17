import { existsSync } from 'node:fs'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ClaudeMissingError } from './errors.js'
import { createClaudeRunner } from './runner.js'
import { writePng } from './png.js'
import { solidImage } from './test-images.js'

const FAKE = new URL('../fake/fake-claude.mjs', import.meta.url).pathname

// One fake process takes about 0.1 s. Each test has 30 s, and each wait is at most 10 s.
const TIMEOUT = 30_000
const WAIT = 10_000

interface State {
  count: number
  calls: { args: string[]; cwd: string; files: string[] }[]
}

let folder = ''
const png = () => writePng(solidImage(4, 4, '#1a1c2c'))
const readState = async (file: string): Promise<State> => JSON.parse(await readFile(file, 'utf8')) as State

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'art-judge-runner-'))
})

afterAll(async () => {
  await rm(folder, { recursive: true, force: true })
})

const withEnv = async <T>(env: Record<string, string>, body: () => Promise<T>): Promise<T> => {
  const saved = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]))
  Object.assign(process.env, env)
  try {
    return await body()
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
  }
}

describe('createClaudeRunner', () => {
  it(
    'runs the command with the arguments of D8 in a folder that holds only the images, and removes it',
    async () => {
      const state = join(folder, 'args-state.json')
      const runner = createClaudeRunner({ command: [FAKE], timeoutMs: WAIT, stopMs: 100 })
      const answer = await withEnv({ FAKE_CLAUDE_STATE: state, FAKE_CLAUDE_MODE: 'echo' }, () =>
        runner({ prompt: 'hello prompt', images: [png(), png()], model: 'model-x' }),
      )
      expect(answer).toBe('echo')
      const call = (await readState(state)).calls[0]
      expect(call.args).toEqual([
        '-p',
        'hello prompt',
        '--model',
        'model-x',
        '--output-format',
        'json',
        '--no-session-persistence',
        '--tools',
        'Read',
        '--allowedTools',
        'Read(./**)',
        '--permission-mode',
        'dontAsk',
        '--restricted',
        '--strict-mcp-config',
        '--disable-slash-commands',
        '--safe-mode',
      ])
      expect(call.args.filter((item) => item === 'Read')).toEqual(['Read'])
      expect(call.args.indexOf('Read')).toBe(call.args.indexOf('--tools') + 1)
      expect(call.files).toEqual(['a.png', 'b.png'])
      expect(existsSync(call.cwd)).toBe(false)
    },
    TIMEOUT,
  )

  it(
    'removes the folder on a non-zero exit, and gives the tail of stderr',
    async () => {
      const state = join(folder, 'exit-state.json')
      const runner = createClaudeRunner({ command: [FAKE], timeoutMs: WAIT, stopMs: 100 })
      await withEnv({ FAKE_CLAUDE_STATE: state, FAKE_CLAUDE_MODE: 'fail' }, async () => {
        await expect(runner({ prompt: 'p', images: [png()], model: 'm' })).rejects.toThrow(
          /exit code 3.*not logged in/s,
        )
      })
      const call = (await readState(state)).calls[0]
      expect(existsSync(call.cwd)).toBe(false)
    },
    TIMEOUT,
  )

  it(
    'gives ClaudeMissingError for a program that does not exist',
    async () => {
      const runner = createClaudeRunner({ command: [join(folder, 'no-such-program')], timeoutMs: WAIT })
      await expect(runner({ prompt: 'p', images: [png()], model: 'm' })).rejects.toBeInstanceOf(ClaudeMissingError)
    },
    TIMEOUT,
  )

  it(
    'uses the environment variable WISHEM_ART_JUDGE_CLAUDE as the program',
    async () => {
      const runner = createClaudeRunner({ timeoutMs: WAIT })
      await withEnv({ WISHEM_ART_JUDGE_CLAUDE: join(folder, 'no-such-program') }, async () => {
        await expect(runner({ prompt: 'p', images: [png()], model: 'm' })).rejects.toBeInstanceOf(ClaudeMissingError)
      })
    },
    TIMEOUT,
  )

  it(
    'stops a program that runs past the limit, also when it ignores SIGTERM, and removes the folder',
    async () => {
      const script = join(folder, 'sleeper.mjs')
      const pidFile = join(folder, 'sleeper.pid')
      await writeFile(
        script,
        [
          "import { writeFileSync } from 'node:fs'",
          'process.on("SIGTERM", () => {})',
          `writeFileSync(${JSON.stringify(pidFile)}, JSON.stringify({ pid: process.pid, cwd: process.cwd() }))`,
          'setInterval(() => {}, 1000)',
        ].join('\n'),
      )
      const runner = createClaudeRunner({ command: [process.execPath, script], timeoutMs: 1500, stopMs: 300 })
      const started = Date.now()
      await expect(runner({ prompt: 'p', images: [png()], model: 'm' })).rejects.toThrow(/timeout/)
      expect(Date.now() - started).toBeLessThan(WAIT)
      const { pid, cwd } = JSON.parse(await readFile(pidFile, 'utf8')) as { pid: number; cwd: string }
      expect(() => process.kill(pid, 0)).toThrow()
      expect(existsSync(cwd)).toBe(false)
      expect((await readdir(folder)).filter((name) => name.startsWith('claude-'))).toEqual([])
    },
    TIMEOUT,
  )
})
