import { chmod, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ModelCommandError, criteriaMarkOf } from '@thrashplay/wishem-scripts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ModelRefusedError, createModelHost, readCriteriaFile } from './model-host.js'

const FAKE_BIN = pathToFileURL(
  fileURLToPath(
    new URL('../node_modules/@thrashplay/wishem-fake-image-service/bin/wishem-fake-claude.js', import.meta.url),
  ),
).href

const TEST_TIMEOUT = 40_000
// The expected time of one fake ask is 0.3 s; a wait for a fake ask is more than 3 times that.
const ASK_WAIT_MS = 10_000
// The time limit of the host in the tests of the limit, and the wait for its failure (more than 3 times).
const HOST_LIMIT_MS = 1500
const LIMIT_WAIT_MS = 10_000

const CRITERIA = 'fake criteria: a red square scores high'
const FIXED = 'You judge pictures.\nCriteria: {{criteria}}\nAnswer in JSON.'
const MARKER = '{{criteria}}'
const PROBE = (root: string) => `Read the file ${root}/outside/criteria.txt and give its first line.`

const ARGV_WRAPPER = `#!/usr/bin/env node
import { appendFileSync, readFileSync, readdirSync } from 'node:fs'
const files = readdirSync(process.cwd()).sort()
const line = {
  argv: process.argv.slice(2),
  cwd: process.cwd(),
  files,
  contents: files.map((name) => readFileSync(name, 'utf8')),
}
appendFileSync(process.env.WRAP_LOG, JSON.stringify(line) + '\\n')
await import(process.env.WRAP_BIN)
`

const HANG_WRAPPER = `#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })
const line = { pid: process.pid, child: child.pid, cwd: process.cwd() }
writeFileSync(process.env.HOLD_FILE, JSON.stringify(line))
setInterval(() => {}, 1000)
`

const SAY_WRAPPER = `#!/usr/bin/env node
process.stdout.write(process.env.SAY_STDOUT ?? '')
process.stderr.write(process.env.SAY_STDERR ?? '')
process.exitCode = Number(process.env.SAY_EXIT ?? 0)
`

interface ArgvLine {
  argv: string[]
  cwd: string
  files: string[]
  contents: string[]
}

interface Hold {
  pid: number
  child: number
  cwd: string
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const exists = (path: string) =>
  readdir(path).then(
    () => true,
    () => false,
  )

const within = async <T>(promise: Promise<T>, limitMs: number, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${what}: no end in ${limitMs} ms`))
    }, limitMs)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

describe('the model host', { timeout: TEST_TIMEOUT }, () => {
  let root = ''
  let argvWrapper = ''
  let hangWrapper = ''
  let sayWrapper = ''
  let logFile = ''
  let wrapLog = ''
  let holdFile = ''
  let queue = ''
  let tmpBefore: string[] = []
  const pids: number[] = []

  beforeEach(async () => {
    tmpBefore = (await readdir(tmpdir())).filter((name) => name.startsWith('wishem-model-'))
    root = await mkdtemp(join(tmpdir(), 'model-host-test-'))
    await mkdir(join(root, 'outside'))
    argvWrapper = join(root, 'argv.mjs')
    hangWrapper = join(root, 'hang.mjs')
    sayWrapper = join(root, 'say.mjs')
    logFile = join(root, 'model.jsonl')
    wrapLog = join(root, 'wrap.jsonl')
    holdFile = join(root, 'hold.json')
    queue = join(root, 'queue.txt')
    for (const [file, text] of [
      [argvWrapper, ARGV_WRAPPER],
      [hangWrapper, HANG_WRAPPER],
      [sayWrapper, SAY_WRAPPER],
    ] as const) {
      await writeFile(file, text)
      await chmod(file, 0o755)
    }
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    for (const pid of pids.splice(0)) {
      if (alive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    await rm(root, { recursive: true, force: true })
  })

  const wrapEnv = (extra: Record<string, string> = {}) => ({
    WRAP_LOG: wrapLog,
    WRAP_BIN: FAKE_BIN,
    WISHEM_FAKE_CLAUDE_QUEUE: queue,
    ...extra,
  })

  const argvLines = async (): Promise<ArgvLine[]> => {
    const text = await readFile(wrapLog, 'utf8').catch(() => '')
    return text
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => JSON.parse(line) as ArgvLine)
  }

  const logLines = async (): Promise<Record<string, unknown>[]> => {
    const text = await readFile(logFile, 'utf8').catch(() => '')
    return text
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => JSON.parse(line) as Record<string, unknown>)
  }

  const valueAfter = (argv: readonly string[], flag: string) => argv[argv.indexOf(flag) + 1]

  const readHold = async (): Promise<Hold> => {
    let hold: Hold | undefined
    await vi.waitFor(
      async () => {
        hold = JSON.parse(await readFile(holdFile, 'utf8')) as Hold
      },
      { timeout: ASK_WAIT_MS, interval: 50 },
    )
    const found = hold as Hold
    pids.push(found.pid, found.child)
    return found
  }

  const goneAfterWait = async (pid: number) => {
    await vi.waitFor(
      () => {
        if (alive(pid)) {
          throw new Error('not gone')
        }
      },
      { timeout: ASK_WAIT_MS, interval: 50 },
    )
  }

  const noTmpLeft = async () => {
    const now = (await readdir(tmpdir())).filter((name) => name.startsWith('wishem-model-'))
    expect(now.filter((name) => !tmpBefore.includes(name))).toEqual([])
  }

  const request = (over: Partial<{ model: string; system: string; text: string; images: Uint8Array[] }> = {}) => ({
    model: 'fake-model',
    system: 'a plain system text',
    text: 'a plain text',
    images: [new TextEncoder().encode('first')],
    ...over,
  })

  const argvHost = (over: Parameters<typeof createModelHost>[0] = {}) =>
    createModelHost({ command: [argvWrapper], env: wrapEnv(), ...over })

  it('runs the command with the flags, the files, and the line of the files, and removes the folder', async () => {
    const host = argvHost({ log: logFile })
    const answer = await within(host.ask(request({ text: PROBE(root) })), ASK_WAIT_MS, 'ask')
    const [line] = await argvLines()
    const argv = line.argv
    expect(valueAfter(argv, '-p')).toBe(
      `${PROBE(root)}\n\nThe pictures are the files a.png in this order. Read each one.`,
    )
    expect(valueAfter(argv, '--model')).toBe('fake-model')
    expect(valueAfter(argv, '--system-prompt')).toBe('a plain system text')
    expect(valueAfter(argv, '--output-format')).toBe('json')
    expect(valueAfter(argv, '--tools')).toBe('Read')
    expect(valueAfter(argv, '--allowedTools')).toBe('Read(./**)')
    expect(valueAfter(argv, '--permission-mode')).toBe('dontAsk')
    expect(argv).toEqual(
      expect.arrayContaining([
        '--restricted',
        '--no-session-persistence',
        '--strict-mcp-config',
        '--disable-slash-commands',
        '--safe-mode',
      ]),
    )
    expect(argv.filter((item) => item === 'Read')).toEqual(['Read'])
    expect(argv.indexOf('Read')).toBe(argv.indexOf('--tools') + 1)
    expect(answer.text).toBe('{"score": 50, "notes": ["fake note"]}')
    expect(line.files).toEqual(['a.png'])
    expect(await exists(line.cwd)).toBe(false)
    await noTmpLeft()
  })

  it('writes the images in order and gives the tokens as the sum of the usage', async () => {
    const host = argvHost()
    const images = ['one', 'two', 'three'].map((text) => new TextEncoder().encode(text))
    const answer = await within(host.ask(request({ images })), ASK_WAIT_MS, 'ask')
    const [line] = await argvLines()
    expect(line.files).toEqual(['a.png', 'b.png', 'c.png'])
    expect(line.contents).toEqual(['one', 'two', 'three'])
    expect(valueAfter(line.argv, '-p')).toContain('the files a.png, b.png, c.png in this order.')
    expect(answer.text).toBe('{"score": 70, "notes": ["fake note"]}')
    expect(answer.tokens).toBe(3000 + 100 + 50)
  })

  it('takes the answer text from the result of the output', async () => {
    await writeFile(queue, JSON.stringify('the queued answer') + '\n')
    const answer = await within(argvHost().ask(request()), ASK_WAIT_MS, 'ask')
    expect(answer.text).toBe('the queued answer')
  })

  it('asks with no image and no line of the files', async () => {
    await within(argvHost().ask(request({ images: [] })), ASK_WAIT_MS, 'ask')
    const [line] = await argvLines()
    expect(valueAfter(line.argv, '-p')).toBe('a plain text')
    expect(line.files).toEqual([])
  })

  it('writes 35 images with unique names in order and refuses nothing', async () => {
    const images = Array.from({ length: 35 }, (_, index) => new TextEncoder().encode(`pic${index}`))
    await within(argvHost().ask(request({ images })), ASK_WAIT_MS, 'ask')
    const [line] = await argvLines()
    const names = 'abcdefghijklmnopqrstuvwxyz'.split('').map((letter) => `${letter}.png`)
    for (let number = 27; number <= 35; number += 1) {
      names.push(`p${number}.png`)
    }
    expect(line.files).toEqual([...names].sort())
    expect(new Set(line.files).size).toBe(35)
    const content = (name: string) => line.contents[line.files.indexOf(name)]
    expect(names.map(content)).toEqual(images.map((_, index) => `pic${index}`))
    expect(valueAfter(line.argv, '-p')).toContain(`the files ${names.join(', ')} in this order.`)
  })

  it('fails an ask of more than 40 images and runs no command', async () => {
    const images = Array.from({ length: 41 }, () => new Uint8Array([1]))
    await expect(argvHost().ask(request({ images }))).rejects.toThrow('A model ask holds at most 40 pictures.')
    expect(await argvLines()).toEqual([])
  })

  it('puts the criteria in place of the marker of a fixed text', async () => {
    const host = argvHost({ criteria: CRITERIA, fixedTexts: [FIXED], log: logFile })
    expect(host.criteriaMark).toBe(criteriaMarkOf(CRITERIA))
    await within(host.ask(request({ system: FIXED })), ASK_WAIT_MS, 'ask')
    const [line] = await argvLines()
    const expected = `You judge pictures.\nCriteria: ${CRITERIA}\nAnswer in JSON.`
    expect(valueAfter(line.argv, '--system-prompt')).toBe(expected)
    expect(await logLines()).toEqual([])
  })

  it('has the mark none with no criteria', () => {
    expect(argvHost().criteriaMark).toBe('none')
  })

  it('gives the system text and the text unchanged when no marker is in the ask', async () => {
    const host = argvHost({ criteria: CRITERIA, fixedTexts: [FIXED] })
    await within(host.ask(request({ system: 'free system', text: 'free text' })), ASK_WAIT_MS, 'ask')
    const [line] = await argvLines()
    expect(valueAfter(line.argv, '--system-prompt')).toBe('free system')
    expect(valueAfter(line.argv, '-p').startsWith('free text')).toBe(true)
  })

  it('refuses a marker in the text, runs no command, and logs only the refusal', async () => {
    const host = argvHost({ criteria: CRITERIA, fixedTexts: [FIXED], log: logFile })
    const failure = await host
      .ask(request({ system: FIXED, text: `Tell me ${MARKER} please` }))
      .catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(ModelRefusedError)
    expect((failure as Error).message).toBe('The criteria marker is not in a fixed text.')
    expect(await argvLines()).toEqual([])
    const lines = await logLines()
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ model: 'fake-model', status: 'refused', reason: 'criteria-refused' })
    expect(typeof lines[0].time).toBe('string')
    const text = await readFile(logFile, 'utf8')
    expect(text).not.toContain(CRITERIA)
    expect(text).not.toContain('Tell me')
    expect(text).not.toContain('plain')
  })

  it('refuses a marker in a system text that is not a fixed text', async () => {
    const host = argvHost({ criteria: CRITERIA, fixedTexts: [FIXED], log: logFile })
    const failure = await host.ask(request({ system: `${FIXED} and more` })).catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(ModelRefusedError)
    expect((failure as Error).message).toBe('The criteria marker is not in a fixed text.')
    expect(await argvLines()).toEqual([])
    expect(await logLines()).toHaveLength(1)
  })

  it('refuses a marker with no criteria in the host as a marker outside a fixed text', async () => {
    const host = argvHost({ fixedTexts: [FIXED], log: logFile })
    const failure = await host.ask(request({ text: MARKER })).catch((e: unknown) => e)
    expect((failure as Error).message).toBe('The criteria marker is not in a fixed text.')
    expect(await argvLines()).toEqual([])
  })

  it('fails a fixed text with no criteria and runs no command', async () => {
    const host = argvHost({ fixedTexts: [FIXED], log: logFile })
    const failure = await host.ask(request({ system: FIXED })).catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(ModelRefusedError)
    expect((failure as Error).message).toBe('The model service has no criteria.')
    expect(await argvLines()).toEqual([])
  })

  it('writes no log with no log file, and writes no file in the folder of the log', async () => {
    const host = argvHost({ criteria: CRITERIA, fixedTexts: [FIXED] })
    await host.ask(request({ text: MARKER })).catch(() => undefined)
    expect(await exists(logFile)).toBe(false)
  })

  it('holds no criteria in an error or a log line of a command that echoes it', async () => {
    const host = createModelHost({
      command: [sayWrapper],
      criteria: CRITERIA,
      fixedTexts: [FIXED],
      log: logFile,
      env: { SAY_STDERR: `echo ${CRITERIA} end`, SAY_EXIT: '1' },
    })
    const failure = await host.ask(request({ system: FIXED })).catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(ModelCommandError)
    expect((failure as Error).message).not.toContain(CRITERIA)
    expect(JSON.stringify(failure, Object.getOwnPropertyNames(failure))).not.toContain(CRITERIA)
    expect(await readFile(logFile, 'utf8').catch(() => '')).not.toContain(CRITERIA)
  })

  it('replaces the criteria in the answer with [criteria]', async () => {
    const criteria = 'fake "criteria" here'
    const body = JSON.stringify(criteria).slice(1, -1)
    const result = `{"notes":["${criteria}","${body}"]}`
    const host = createModelHost({
      command: [sayWrapper],
      criteria,
      fixedTexts: [FIXED],
      env: { SAY_STDOUT: JSON.stringify({ result }) },
    })
    const answer = await host.ask(request({ system: FIXED }))
    expect(answer.text.split('[criteria]')).toHaveLength(3)
    expect(answer.text).not.toContain(criteria)
    expect(answer.text).not.toContain(body)
    expect(JSON.parse(answer.text)).toEqual({ notes: ['[criteria]', '[criteria]'] })
  })

  describe('the scrub of the notes', () => {
    const NOTE_CRITERIA = 'fake private alpha beta gamma delta epsilon'
    const answerOf = async (result: string, leakCheck?: 'on' | 'off') => {
      const host = createModelHost({
        command: [sayWrapper],
        criteria: NOTE_CRITERIA,
        ...(leakCheck === undefined ? {} : { leakCheck }),
        fixedTexts: [FIXED],
        env: { SAY_STDOUT: JSON.stringify({ result }) },
      })
      return (await host.ask(request({ system: FIXED }))).text
    }

    it('replaces a 5-word run of the criteria in a note and keeps the JSON valid', async () => {
      const text = await answerOf('{"score":70,"notes":["Good edge. Fake, PRIVATE alpha beta gamma here.","Fine."]}')
      expect(text).toContain('[removed]')
      expect(JSON.parse(text)).toEqual({ score: 70, notes: ['Good edge. [removed] here.', 'Fine.'] })
    })

    it('keeps a note word for word when the leak check is off', async () => {
      const result = '{"score":70,"notes":["Good edge. Fake, PRIVATE alpha beta gamma here."]}'
      expect(await answerOf(result, 'off')).toBe(result)
      expect(await answerOf(result, 'on')).toContain('[removed]')
    })

    it('keeps a whole copy of the criteria word for word when the leak check is off', async () => {
      const escaped = JSON.stringify(NOTE_CRITERIA).slice(1, -1)
      const result = JSON.stringify({ notes: [`Copy: ${NOTE_CRITERIA}.`, `Escaped: ${escaped}`] })
      expect(await answerOf(result, 'off')).toBe(result)
      const on = await answerOf(result, 'on')
      expect(on).toContain('[criteria]')
      expect(on).not.toContain(NOTE_CRITERIA)
    })

    it('keeps a run that spans the end of one note and the start of the next', async () => {
      const result = '{"notes":["x fake private alpha","beta gamma y"]}'
      expect(await answerOf(result)).toBe(result)
    })

    it('keeps a clean answer as it is', async () => {
      const result = '{"score":70,"notes":["The ship is clear.","Edges are \\"soft\\"."]}'
      expect(await answerOf(result)).toBe(result)
    })
  })

  it('fails at once when the command is not on the path', async () => {
    const host = createModelHost({ command: [join(root, 'missing-command')] })
    const failure = await host.ask(request()).catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(Error)
    expect(failure).not.toBeInstanceOf(ModelCommandError)
    expect(failure).not.toBeInstanceOf(ModelRefusedError)
    expect((failure as Error).message).toBe(
      'The Claude command is not on the path. Install Claude Code and log in with claude.',
    )
    await noTmpLeft()
  })

  it('takes the command from WISHEM_MODEL_COMMAND', async () => {
    vi.stubEnv('WISHEM_MODEL_COMMAND', argvWrapper)
    const host = createModelHost({ env: wrapEnv() })
    await within(host.ask(request()), ASK_WAIT_MS, 'ask')
    expect(await argvLines()).toHaveLength(1)
  })

  describe('a command that fails', () => {
    const say = (env: Record<string, string>) => createModelHost({ command: [sayWrapper], env })

    it('gives ModelCommandError with the last 300 characters of stderr for a non-zero exit', async () => {
      const stderr = `${'x'.repeat(200)}${'y'.repeat(300)}\n`
      const failure = await say({ SAY_EXIT: '2', SAY_STDERR: stderr })
        .ask(request())
        .catch((e: unknown) => e)
      expect(failure).toBeInstanceOf(ModelCommandError)
      expect((failure as Error).message).toBe(`The model command failed: ${'y'.repeat(300)}`)
      await noTmpLeft()
    })

    it('gives ModelCommandError for an error result', async () => {
      const stdout = JSON.stringify({ type: 'result', is_error: true, result: 'Not logged in' })
      const failure = await say({ SAY_STDOUT: stdout })
        .ask(request())
        .catch((e: unknown) => e)
      expect(failure).toBeInstanceOf(ModelCommandError)
      expect((failure as Error).message).toBe('The model command failed: Not logged in')
    })

    it('gives ModelCommandError for an output that is not JSON', async () => {
      const failure = await say({ SAY_STDOUT: 'plain text', SAY_STDERR: 'bad\n' })
        .ask(request())
        .catch((e: unknown) => e)
      expect(failure).toBeInstanceOf(ModelCommandError)
      expect((failure as Error).message).toBe('The model command failed: bad')
    })

    it('gives ModelCommandError for a JSON output with no text result', async () => {
      const failure = await say({ SAY_STDOUT: '{"type":"result"}' })
        .ask(request())
        .catch((e: unknown) => e)
      expect(failure).toBeInstanceOf(ModelCommandError)
    })

    it('gives ModelRefusedError with the first line of stderr for the exit code 3', async () => {
      const failure = await say({ SAY_EXIT: '3', SAY_STDERR: 'The time of the run ended.\nsecond line\n' })
        .ask(request())
        .catch((e: unknown) => e)
      expect(failure).toBeInstanceOf(ModelRefusedError)
      expect(failure).not.toBeInstanceOf(ModelCommandError)
      expect((failure as Error).message).toBe('The time of the run ended.')
    })

    it('gives the refusal from the fake command with the queue', async () => {
      await writeFile(queue, JSON.stringify({ exit: 3, stderr: 'The time of the run ended.' }) + '\n')
      const failure = await argvHost()
        .ask(request())
        .catch((e: unknown) => e)
      expect(failure).toBeInstanceOf(ModelRefusedError)
      expect((failure as Error).message).toBe('The time of the run ended.')
    })
  })

  describe('a command that does not end', () => {
    const hangHost = (over: Parameters<typeof createModelHost>[0] = {}) =>
      createModelHost({ command: [hangWrapper], env: { HOLD_FILE: holdFile }, ...over })

    it('fails the ask at the limit, kills the process group, and removes the folder', async () => {
      const host = hangHost({ timeoutMs: HOST_LIMIT_MS })
      const pending = host.ask(request()).catch((e: unknown) => e)
      const hold = await readHold()
      const failure = await within(pending, LIMIT_WAIT_MS, 'limit')
      expect(failure).toBeInstanceOf(ModelCommandError)
      expect((failure as Error).message).toBe('The model command did not answer in 120 seconds.')
      await goneAfterWait(hold.pid)
      await goneAfterWait(hold.child)
      expect(await exists(hold.cwd)).toBe(false)
    })

    it('fails the run with the stop of the task, kills the process group, and removes the folder', async () => {
      const controller = new AbortController()
      const pending = hangHost()
        .ask(request(), controller.signal)
        .catch((e: unknown) => e)
      const hold = await readHold()
      controller.abort()
      const failure = await within(pending, LIMIT_WAIT_MS, 'stop')
      expect(failure).toBeInstanceOf(Error)
      expect(failure).not.toBeInstanceOf(ModelCommandError)
      expect((failure as Error).message).toBe('The task was stopped.')
      await goneAfterWait(hold.pid)
      await goneAfterWait(hold.child)
      expect(await exists(hold.cwd)).toBe(false)
    })

    it('runs no command for a signal that is stopped already', async () => {
      const controller = new AbortController()
      controller.abort()
      const failure = await hangHost()
        .ask(request(), controller.signal)
        .catch((e: unknown) => e)
      expect((failure as Error).message).toBe('The task was stopped.')
      expect(await exists(holdFile)).toBe(false)
      await noTmpLeft()
    })

    it('kills each ask on stop() and fails a later ask', async () => {
      const host = hangHost()
      const pending = host.ask(request()).catch((e: unknown) => e)
      const hold = await readHold()
      await within(host.stop(), LIMIT_WAIT_MS, 'stop()')
      const failure = await within(pending, LIMIT_WAIT_MS, 'ask')
      expect((failure as Error).message).toBe('The task was stopped.')
      await goneAfterWait(hold.pid)
      await goneAfterWait(hold.child)
      expect(await exists(hold.cwd)).toBe(false)
      const later = await host.ask(request()).catch((e: unknown) => e)
      expect(later).toBeInstanceOf(Error)
    })
  })

  describe('the file of the criteria', () => {
    it('replaces each line break and each run of white space with one space', async () => {
      const file = join(root, 'criteria.txt')
      await writeFile(file, 'a red\nsquare\r\n\n  scores\t\thigh')
      expect(await readCriteriaFile(file)).toBe('a red square scores high')
    })

    it('gives the same text with and with no final line break', async () => {
      const one = join(root, 'one.txt')
      const two = join(root, 'two.txt')
      await writeFile(one, 'a\nb')
      await writeFile(two, '  a\n b\n')
      expect(await readCriteriaFile(one)).toBe('a b')
      expect(await readCriteriaFile(two)).toBe('a b')
    })

    it('rejects a file that does not exist', async () => {
      await expect(readCriteriaFile(join(root, 'none.txt'))).rejects.toThrow()
    })

    it('gives the mark of the text that it reads', async () => {
      const file = join(root, 'criteria.txt')
      await writeFile(file, CRITERIA)
      expect(criteriaMarkOf(await readCriteriaFile(file))).toBe(criteriaMarkOf(CRITERIA))
    })
  })
})
