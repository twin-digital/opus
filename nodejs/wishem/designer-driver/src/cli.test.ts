import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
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

const tempFolder = () => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'driver-cli-')))
  folders.push(folder)
  return folder
}

afterEach(() => {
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
