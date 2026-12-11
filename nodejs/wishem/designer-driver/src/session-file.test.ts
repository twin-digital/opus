import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { findProject, isLive, readSession, sessionFolder, writeSession } from './session-file.js'
import type { SessionFile } from './index.js'

let root: string

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'driver-session-')))
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

const session = (project: string): SessionFile => ({
  version: 1,
  state: 'starting',
  project,
  token: 'abc',
  sessionPid: process.pid,
  container: 'wishem-playwright-00000000',
  startedAt: '2026-12-11T10:00:00.000Z',
})

describe('sessionFolder', () => {
  it('is .wishem/driver of the project', () => {
    expect(sessionFolder('/p')).toBe(join('/p', '.wishem', 'driver'))
  })
})

describe('writeSession and readSession', () => {
  it('writes the folder with mode 0700 and the file with mode 0600', () => {
    writeSession(session(root))
    expect(statSync(sessionFolder(root)).mode & 0o777).toBe(0o700)
    expect(statSync(join(sessionFolder(root), 'session.json')).mode & 0o777).toBe(0o600)
  })

  it('reads back what it wrote, also after a second write', () => {
    writeSession(session(root))
    writeSession({ ...session(root), state: 'open', url: 'http://127.0.0.1:1' })
    expect(readSession(root)).toEqual({ ...session(root), state: 'open', url: 'http://127.0.0.1:1' })
  })

  it('narrows a file with a wide mode', () => {
    writeSession(session(root))
    const file = join(sessionFolder(root), 'session.json')
    spawnSync('chmod', ['0644', file])
    writeSession(session(root))
    expect(statSync(file).mode & 0o777).toBe(0o600)
  })

  it('gives undefined for a missing file', () => {
    expect(readSession(root)).toBeUndefined()
  })
})

describe('isLive', () => {
  it('is true for this process', () => {
    expect(isLive(process.pid)).toBe(true)
  })

  it('is false for a process that ended', () => {
    const child = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'])
    expect(isLive(Number(child.stdout.toString()))).toBe(false)
  })

  it('is false for no pid', () => {
    expect(isLive(undefined)).toBe(false)
  })
})

describe('findProject', () => {
  it('takes --project first', () => {
    const a = join(root, 'a')
    const b = join(root, 'b')
    mkdirSync(a)
    mkdirSync(b)
    expect(findProject({ project: a, env: { WISHEM_DRIVER_PROJECT: b }, cwd: root })).toBe(a)
  })

  it('takes WISHEM_DRIVER_PROJECT second', () => {
    const b = join(root, 'b')
    mkdirSync(b)
    expect(findProject({ env: { WISHEM_DRIVER_PROJECT: b }, cwd: root })).toBe(b)
  })

  it('takes the working folder last', () => {
    expect(findProject({ env: {}, cwd: root })).toBe(root)
  })

  it('makes the path absolute with realpath', () => {
    const real = join(root, 'real')
    mkdirSync(real)
    symlinkSync(real, join(root, 'link'))
    expect(findProject({ project: 'link', env: {}, cwd: root })).toBe(real)
  })
})
