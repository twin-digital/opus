// @vitest-environment node
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const FIXTURE = join(import.meta.dirname, '..', '..', 'scripts', 'stop-during-export.ts')
// The fixture reaches its hold point in less than 1 s.
const HOLD_MS = 15_000
const EXIT_MS = 15_000
const TEST_MS = 40_000

describe('exportGodotPack after a stop signal', () => {
  let work: string
  let child: ChildProcess | undefined

  beforeEach(() => {
    work = mkdtempSync(join(tmpdir(), 'wishem-stop-test-'))
    mkdirSync(join(work, 'views'))
    writeFileSync(join(work, 'views', 'Box.gd'), 'extends Node')
  })

  afterEach(() => {
    if (child?.pid !== undefined && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL')
    }
    rmSync(work, { recursive: true, force: true })
  })

  it.each(['SIGINT', 'SIGTERM'] as const)(
    'removes the stage folder and the container on %s',
    { timeout: TEST_MS },
    async (signal) => {
      const started = spawn(process.execPath, [FIXTURE, join(work, 'views'), join(work, 'out', 'product.pck')], {
        stdio: ['ignore', 'pipe', 'inherit'],
      })
      child = started
      let text = ''
      const hold = new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`no hold point within ${String(HOLD_MS)} ms:\n${text}`))
        }, HOLD_MS)
        started.stdout.on('data', (chunk: Buffer) => {
          text += chunk.toString()
          const stage = /^stage (.+)$/m.exec(text)?.[1]
          if (stage !== undefined) {
            clearTimeout(timer)
            resolve(stage)
          }
        })
      })
      const stage = await hold
      expect(existsSync(stage)).toBe(true)

      const ended = new Promise<string | null>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`no exit within ${String(EXIT_MS)} ms:\n${text}`))
        }, EXIT_MS)
        started.once('close', (_code, by) => {
          clearTimeout(timer)
          resolve(by)
        })
      })
      started.kill(signal)

      expect(await ended).toBe(signal)
      expect(existsSync(stage)).toBe(false)
      expect(text).toMatch(/^docker rm --force wishem-godot-pack-[0-9a-f]{8}$/m)
    },
  )
})
