import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { runCli } from './cli.js'
import { RunError } from './config.js'
import { scanTranscript } from './scan.js'

const folders: string[] = []

afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

const PRIVATE_PATH = '/made/up/run/private'
const KIT_PATH = '/made/up/kit'

const makeRun = async (lines: readonly string[]) => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-scan-'))
  folders.push(base)
  const run = join(base, 'run')
  await mkdir(join(run, 'private'), { recursive: true, mode: 0o700 })
  await writeFile(join(run, 'private', 'run.json'), '{}')
  const transcript = join(base, 'transcript.jsonl')
  await writeFile(transcript, lines.join('\n'))
  return { run, transcript }
}

const LINES = [
  '{"text":"start"}',
  `{"text":"read ${PRIVATE_PATH}/run.json"}`,
  '{"text":"plain line"}',
  `{"text":"ls ${KIT_PATH}"}`,
  `{"text":"again ${PRIVATE_PATH}/x and ${KIT_PATH}"}`,
]

describe('scanTranscript', () => {
  it('counts each line that names a path and gives the line numbers', async () => {
    const { run, transcript } = await makeRun(LINES)

    const found = await scanTranscript({ run, transcript, paths: [PRIVATE_PATH, KIT_PATH] })

    expect(found).toEqual({ count: 3, lines: [2, 4, 5] })
  })

  it('counts a line one time when it names two paths', async () => {
    const { run, transcript } = await makeRun(LINES)

    expect(await scanTranscript({ run, transcript, paths: [PRIVATE_PATH, KIT_PATH, '/made/up/kit'] })).toMatchObject({
      count: 3,
    })
  })

  it('gives 0 for a clean transcript', async () => {
    const { run, transcript } = await makeRun(['a', 'b'])

    expect(await scanTranscript({ run, transcript, paths: [PRIVATE_PATH] })).toEqual({ count: 0, lines: [] })
  })

  it('writes the count and the line numbers, and no text, to private/scan.json with mode 0600', async () => {
    const { run, transcript } = await makeRun(LINES)

    await scanTranscript({ run, transcript, paths: [PRIVATE_PATH] })

    const file = join(run, 'private', 'scan.json')
    const text = await readFile(file, 'utf8')
    expect(JSON.parse(text)).toEqual({ count: 2, lines: [2, 5] })
    expect(text).not.toContain(PRIVATE_PATH)
    expect((await stat(file)).mode & 0o777).toBe(0o600)
  })

  it('rejects with a RunError for a missing transcript or a folder that is no run', async () => {
    const { run, transcript } = await makeRun(LINES)

    await expect(scanTranscript({ run, transcript: `${transcript}.none`, paths: ['/p'] })).rejects.toBeInstanceOf(
      RunError,
    )
    await expect(scanTranscript({ run: join(run, 'none'), transcript, paths: ['/p'] })).rejects.toBeInstanceOf(RunError)
  })

  it('rejects when no path is given or a path is empty', async () => {
    const { run, transcript } = await makeRun(LINES)

    await expect(scanTranscript({ run, transcript, paths: [] })).rejects.toBeInstanceOf(RunError)
    await expect(scanTranscript({ run, transcript, paths: [''] })).rejects.toBeInstanceOf(RunError)
  })
})

describe('the command scan', () => {
  const cli = async (argv: string[]) => {
    let out = ''
    let err = ''
    const code = await runCli(argv, { io: { out: (t) => (out += t), err: (t) => (err += t) } })
    return { code, out, err }
  }

  it('prints scan: <count> tries', async () => {
    const { run, transcript } = await makeRun(LINES)

    const done = await cli(['scan', run, '--transcript', transcript, '--path', PRIVATE_PATH, '--path', KIT_PATH])

    expect(done).toEqual({ code: 0, out: 'scan: 3 tries\n', err: '' })
  })

  it('prints scan: 0 tries for a clean transcript', async () => {
    const { run, transcript } = await makeRun(['a'])

    expect((await cli(['scan', run, '--transcript', transcript, '--path', PRIVATE_PATH])).out).toBe('scan: 0 tries\n')
  })

  it('gives exit code 2 and the usage when the transcript or a path is missing', async () => {
    const { run, transcript } = await makeRun(LINES)

    for (const argv of [
      ['scan', run, '--path', PRIVATE_PATH],
      ['scan', run, '--transcript', transcript],
    ]) {
      const done = await cli(argv)
      expect(done.code).toBe(2)
      expect(done.err).toContain('wishem-image-trial scan <run> --transcript <file> --path <path>')
    }
  })

  it('gives exit code 1 for a fault of the run', async () => {
    const { run } = await makeRun(LINES)

    const done = await cli(['scan', run, '--transcript', join(run, 'none'), '--path', '/p'])

    expect(done.code).toBe(1)
    expect(done.err).toMatch(/^scan: /)
  })
})
