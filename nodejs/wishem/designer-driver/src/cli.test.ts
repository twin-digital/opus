import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createEndpoint, type Endpoint, type PageActions } from './page-host.js'
import { writeSession } from './session-file.js'
import { runCli } from './cli.js'

const run = async (argv: string[]) => {
  let out = ''
  let err = ''
  const code = await runCli(argv, {
    out: (text) => {
      out += text
    },
    err: (text) => {
      err += text
    },
  })
  return { code, out, err }
}

const folders: string[] = []
let endpoint: Endpoint | undefined

const tempFolder = () => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'driver-cli-')))
  folders.push(folder)
  return folder
}

afterEach(async () => {
  await endpoint?.stop()
  endpoint = undefined
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true })
  }
})

describe('runCli', () => {
  it('prints the usage and exits with 1 for no command', async () => {
    const result = await run([])
    expect(result.code).toBe(1)
    expect(result.err).toContain('wishem-driver: no command')
    expect(result.err).toContain('wishem-driver open <project>')
  })

  it.each([['--help'], ['help']])('prints the usage on stdout and exits with 0 for %s', async (word) => {
    const result = await run([word])
    expect(result.code).toBe(0)
    expect(result.out).toContain('usage:')
    expect(result.out).toContain('wishem-driver open <project>')
    expect(result.err).toBe('')
  })

  it('prints the usage and exits with 1 for a bad option', async () => {
    const result = await run(['wait-reply', '--timeout', '0'])
    expect(result.code).toBe(1)
    expect(result.err).toContain('--timeout is not a positive number: 0')
    expect(result.err).toContain('wishem-driver wait-reply')
  })

  it('refuses a folder that is not there', async () => {
    const result = await run(['open', '/no/such/folder'])
    expect(result.code).toBe(1)
    expect(result.err).toBe('open: /no/such/folder is not a folder\n')
  })

  it.each(['wish hi', 'wait-reply', 'click Go', 'fill a b', 'controls', 'key a', 'shot a.png', 'state'])(
    'tells that %s has no open session',
    async (line) => {
      const folder = tempFolder()
      const result = await run([...line.split(' '), '--project', folder])
      expect(result.code).toBe(1)
      expect(result.err).toBe(`${line.split(' ')[0]}: no open session for ${folder}\n`)
    },
  )

  it('refuses an open of a project with a live session, and changes nothing', async () => {
    const folder = tempFolder()
    writeSession({
      version: 1,
      state: 'open',
      project: folder,
      token: 't',
      sessionPid: process.pid,
      container: 'c',
      startedAt: '2026-12-11T00:00:00.000Z',
    })
    const before = readFileSync(join(folder, '.wishem', 'driver', 'session.json'), 'utf8')
    const result = await run(['open', folder])
    expect(result.code).toBe(1)
    expect(result.err).toBe(`open: ${folder} has an open session; run close first\n`)
    expect(readFileSync(join(folder, '.wishem', 'driver', 'session.json'), 'utf8')).toBe(before)
  })

  it('tells that a failed session without an endpoint failed', async () => {
    const folder = tempFolder()
    writeSession({
      version: 1,
      state: 'failed',
      reason: 'the workbench ended with exit code 3',
      project: folder,
      token: 't',
      sessionPid: process.pid,
      container: 'c',
      startedAt: '2026-12-11T00:00:00.000Z',
    })
    const result = await run(['state', '--project', folder])
    expect(result.code).toBe(1)
    expect(result.err).toBe('state: the session failed: the workbench ended with exit code 3\n')
  })
})

describe('the command log', () => {
  const TOKEN = 'b'.repeat(64)

  const open = async (actions: PageActions) => {
    const folder = tempFolder()
    endpoint = await createEndpoint({
      token: TOKEN,
      page: {} as never,
      actions,
      failure: () => undefined,
      close: () => Promise.resolve(),
    })
    writeSession({
      version: 1,
      state: 'open',
      project: folder,
      endpoint: endpoint.url,
      token: TOKEN,
      sessionPid: process.pid,
      container: 'c',
      startedAt: '2026-12-11T00:00:00.000Z',
    })
    return folder
  }

  const logPath = (folder: string) => join(folder, '.wishem', 'driver', 'commands.jsonl')
  const lines = (folder: string) =>
    readFileSync(logPath(folder), 'utf8')
      .trimEnd()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>)

  it('adds a line for a click and a line for a wish, with no text of the wish', async () => {
    const folder = await open({
      click: () => Promise.resolve({ exitCode: 0, out: 'click: Run\n' }),
      wish: () => Promise.resolve({ exitCode: 0, out: 'wish: sent\n' }),
    })
    expect((await run(['click', 'Run', '--project', folder])).code).toBe(0)
    expect((await run(['wish', 'make the ship red', '--project', folder])).code).toBe(0)
    const [click, wish] = lines(folder)
    expect(click).toMatchObject({ command: 'click', label: 'Run', exitCode: 0 })
    expect(wish).toMatchObject({ command: 'wish', words: 4, exitCode: 0 })
    expect(typeof click.at).toBe('string')
    expect(readFileSync(logPath(folder), 'utf8')).not.toContain('make the ship red')
  })

  it('adds the key of a key command', async () => {
    const folder = await open({ key: () => Promise.resolve({ exitCode: 0, out: 'key: a\n' }) })
    await run(['key', 'ArrowLeft', '--project', folder])
    expect(lines(folder)[0]).toMatchObject({ command: 'key', key: 'ArrowLeft', exitCode: 0 })
  })

  it('adds the exit code of a failed command', async () => {
    const folder = await open({
      click: () => Promise.resolve({ exitCode: 1, out: '', err: 'click: no control has the name "X"' }),
      'wait-reply': () => Promise.resolve({ exitCode: 2, out: 'text\n' }),
    })
    expect((await run(['click', 'X', '--project', folder])).code).toBe(1)
    expect((await run(['wait-reply', '--project', folder])).code).toBe(2)
    expect(lines(folder).map((line) => [line.command, line.exitCode])).toEqual([
      ['click', 1],
      ['wait-reply', 2],
    ])
  })

  it('adds a line for a command with no open session', async () => {
    const folder = tempFolder()
    expect((await run(['state', '--project', folder])).code).toBe(1)
    expect(lines(folder)).toMatchObject([{ command: 'state', exitCode: 1 }])
  })

  it('prints one warning and keeps the exit code when the write fails', async () => {
    const folder = await open({ click: () => Promise.resolve({ exitCode: 0, out: 'click: Run\n' }) })
    mkdirSync(logPath(folder))
    const result = await run(['click', 'Run', '--project', folder])
    expect(result.code).toBe(0)
    expect(result.err.trimEnd().split('\n')).toHaveLength(1)
    expect(result.err).toContain('wishem-driver: cannot write the command log')
  })
})

describe('shot and the work folder', () => {
  const TOKEN = 'c'.repeat(64)

  const open = async (work: string | undefined) => {
    const folder = tempFolder()
    const files: string[] = []
    endpoint = await createEndpoint({
      token: TOKEN,
      page: {} as never,
      actions: {
        shot: (_page, body) => {
          const { file } = body as { file: string }
          files.push(file)
          return Promise.resolve({ exitCode: 0, out: `shot: ${file}\n` })
        },
      },
      failure: () => undefined,
      close: () => Promise.resolve(),
    })
    writeSession({
      version: 1,
      state: 'open',
      project: folder,
      endpoint: endpoint.url,
      token: TOKEN,
      sessionPid: process.pid,
      container: 'c',
      startedAt: '2026-12-11T00:00:00.000Z',
      ...(work === undefined ? {} : { work }),
    })
    return { folder, files }
  }

  it('resolves a relative path against the work folder of the session', async () => {
    const { folder, files } = await open('/t/run/work')
    const result = await run(['shot', 'shots/a.png', '--project', folder])
    expect(result.code).toBe(0)
    expect(files).toEqual(['/t/run/work/shots/a.png'])
    expect(result.out).toBe('shot: /t/run/work/shots/a.png\n')
  })

  it('keeps an absolute path', async () => {
    const { folder, files } = await open('/t/run/work')
    await run(['shot', '/t/other/b.png', '--project', folder])
    expect(files).toEqual(['/t/other/b.png'])
  })

  it('resolves a relative path against the working folder when the session has no work folder', async () => {
    const { folder, files } = await open(undefined)
    await run(['shot', 'run.png', '--project', folder])
    expect(files).toEqual([join(process.cwd(), 'run.png')])
  })
})
