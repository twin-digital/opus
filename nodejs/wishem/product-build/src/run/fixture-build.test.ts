// @vitest-environment node
import { spawn } from 'node:child_process'
import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { makeFixtureBuild, writeFakeGodot } from './fixture-build.js'

const TEST_MS = 15_000

const folders: string[] = []

afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

describe('makeFixtureBuild', () => {
  it('holds no hidden store in the model of an asset build, and gives bytes.json', { timeout: TEST_MS }, async () => {
    const folder = await makeFixtureBuild({ asset: true })
    folders.push(folder)

    await expect(access(join(folder, 'model', '.wishem'))).rejects.toThrow()
    expect(Object.keys(JSON.parse(await readFile(join(folder, 'bytes.json'), 'utf8')) as object)).toHaveLength(1)
  })
})

describe('writeFakeGodot', () => {
  it('ends by SIGKILL for the behavior signal', { timeout: TEST_MS }, async () => {
    const folder = await mkdtemp(join(tmpdir(), 'wishem-fixture-test-'))
    folders.push(folder)
    const child = spawn(await writeFakeGodot(folder, 'signal'), { stdio: 'ignore' })

    const [code, signal] = await new Promise<[number | null, string | null]>((resolve) => {
      child.once('close', (code, signal) => {
        resolve([code, signal])
      })
    })

    expect(code).toBeNull()
    expect(signal).toBe('SIGKILL')
  })
})
