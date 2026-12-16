import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runFakeClaude } from './fake-claude.js'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const bin = path.join(packageRoot, 'bin', 'wishem-fake-claude.js')

const TEST_TIMEOUT = 20_000
// The expected time of one run of the bin is 0.2 s; the limit is more than 3 times that.
const BIN_MS = 8000

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

describe('the fake model command', { timeout: TEST_TIMEOUT }, () => {
  let root: string
  let work: string
  let queue: string
  let log: string

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'fake-claude-'))
    work = path.join(root, 'work')
    queue = path.join(root, 'queue.txt')
    log = path.join(root, 'log.jsonl')
    await mkdir(work)
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  const images = async (count: number) => {
    for (let i = 0; i < count; i++) {
      await writeFile(path.join(work, `${String.fromCharCode(97 + i)}.png`), 'x')
    }
  }

  const args = (system = 'a system text', model = 'fake-model') => [
    '-p',
    'The pictures are the files a.png in this order. Read each one.',
    '--model',
    model,
    '--system-prompt',
    system,
    '--output-format',
    'json',
    '--safe-mode',
  ]

  const run = (argv: string[], env: Record<string, string> = {}) =>
    runFakeClaude(argv, { cwd: work, env: { WISHEM_FAKE_CLAUDE_QUEUE: queue, ...env } })

  const answerOf = (stdout: string) => JSON.parse(stdout) as Record<string, unknown>

  it('takes the texts from the queue, then the default', async () => {
    await images(1)
    await writeFile(queue, [JSON.stringify('not json'), JSON.stringify('{"score": 80, "notes": []}')].join('\n') + '\n')
    const texts = [run(args()), run(args()), run(args())].map((r) => answerOf(r.stdout).result)
    expect(texts).toEqual(['not json', '{"score": 80, "notes": []}', '{"score": 50, "notes": ["fake note"]}'])
    expect(await readFile(queue, 'utf8')).toBe('')
  })

  it('prints the result with the tokens of the images', async () => {
    await images(3)
    const { code, stdout } = run(args())
    expect(code).toBe(0)
    expect(answerOf(stdout)).toEqual({
      type: 'result',
      is_error: false,
      result: '{"score": 70, "notes": ["fake note"]}',
      usage: { input_tokens: 3100, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    })
  })

  it('caps the default score at 100', async () => {
    await images(7)
    expect(answerOf(run(args()).stdout).result).toBe('{"score": 100, "notes": ["fake note"]}')
  })

  it('gives the leak answer for the answer form leak', async () => {
    await images(1)
    const { stdout } = run(args('Check the text.\nanswer form: leak\nEnd.'))
    expect(answerOf(stdout).result).toBe('{"leak": false, "reason": ""}')
  })

  it('writes the text of an exit entry to stderr and ends with the code', async () => {
    await images(1)
    await writeFile(queue, JSON.stringify({ exit: 3, stderr: 'The time of the run ended.' }) + '\n')
    const result = run(args())
    expect(result).toEqual({ code: 3, stdout: '', stderr: 'The time of the run ended.\n' })
    expect(await readFile(queue, 'utf8')).toBe('')
  })

  it('works with no queue file and with an empty queue', async () => {
    await images(2)
    expect(answerOf(run(args()).stdout).result).toBe('{"score": 60, "notes": ["fake note"]}')
    await writeFile(queue, '')
    expect(answerOf(run(args()).stdout).result).toBe('{"score": 60, "notes": ["fake note"]}')
  })

  it('logs the model, the count, and the hash of the system text, with no text and no image data', async () => {
    await images(2)
    const system = 'fake criteria: a red square scores high'
    run(args(system, 'sonnet'), { WISHEM_FAKE_CLAUDE_LOG: log })
    run(args('other'), { WISHEM_FAKE_CLAUDE_LOG: log })
    const text = await readFile(log, 'utf8')
    const lines = text.trim().split('\n')
    expect(lines.map((l) => JSON.parse(l) as unknown)).toEqual([
      { model: 'sonnet', images: 2, system: sha256(system) },
      { model: 'fake-model', images: 2, system: sha256('other') },
    ])
    expect(text).not.toContain('fake criteria')
  })

  it('appends to an existing log and writes no log when the variable is not set', async () => {
    await images(1)
    await appendFile(log, 'before\n')
    run(args(), { WISHEM_FAKE_CLAUDE_LOG: log })
    expect((await readFile(log, 'utf8')).split('\n')).toHaveLength(3)
    const other = path.join(root, 'none.jsonl')
    run(args())
    await expect(readFile(other)).rejects.toThrow()
  })

  it('logs an exit entry too', async () => {
    await writeFile(queue, JSON.stringify({ exit: 2, stderr: 'x' }) + '\n')
    run(args(), { WISHEM_FAKE_CLAUDE_LOG: log })
    expect(JSON.parse(await readFile(log, 'utf8')) as unknown).toMatchObject({ images: 0 })
  })

  it('runs as the bin in the working folder', async () => {
    await images(2)
    await writeFile(queue, JSON.stringify('from the bin') + '\n')
    const result = await new Promise<{ code: number | null; stdout: string }>((resolve, reject) => {
      const child = execFile(
        process.execPath,
        [bin, ...args()],
        {
          cwd: work,
          timeout: BIN_MS,
          killSignal: 'SIGKILL',
          env: { ...process.env, WISHEM_FAKE_CLAUDE_QUEUE: queue, WISHEM_FAKE_CLAUDE_LOG: log },
        },
        (error, stdout) => {
          if (error?.killed === true) {
            reject(new Error('the bin ran too long'))
            return
          }
          resolve({ code: child.exitCode, stdout })
        },
      )
    })
    expect(result.code).toBe(0)
    expect(answerOf(result.stdout).result).toBe('from the bin')
    expect(await readFile(log, 'utf8')).toContain('"images":2')
  })
})
