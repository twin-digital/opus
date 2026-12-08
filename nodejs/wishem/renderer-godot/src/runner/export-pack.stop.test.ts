// @vitest-environment node
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const FIXTURE = join(import.meta.dirname, '..', '..', 'scripts', 'stop-during-export.ts')
// The fixture reaches its hold point in less than 1 s.
const HOLD_MS = 4_000
const EXIT_MS = 4_000
const TEST_MS = 40_000

describe('exportGodotPack after a stop signal', () => {
  let work: string
  let child: ChildProcess | undefined
  let stageDir: string | undefined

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
    if (stageDir !== undefined) {
      rmSync(stageDir, { recursive: true, force: true })
      stageDir = undefined
    }
  })

  /**
   * Waits until the output matches the pattern.
   */
  const until = async (state: { text: string }, pattern: RegExp) => {
    for (let i = 0; i < 100 && !pattern.test(state.text); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    expect(state.text).toMatch(pattern)
  }

  /**
   * Starts the fixture and waits for its hold point.
   */
  const startExport = async (mode?: string) => {
    const args = [FIXTURE, join(work, 'views'), join(work, 'out', 'product.pck'), ...(mode === undefined ? [] : [mode])]
    const started = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] })
    child = started
    const state = { text: '' }
    const stage = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`no hold point within ${String(HOLD_MS)} ms:\n${state.text}`))
      }, HOLD_MS)
      started.stdout.on('data', (chunk: Buffer) => {
        state.text += chunk.toString()
        const found = /^stage (.+)$/m.exec(state.text)?.[1]
        if (found !== undefined) {
          clearTimeout(timer)
          resolve(found)
        }
      })
    })
    stageDir = stage
    const ended = new Promise<{ code: number | null; by: string | null }>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`no exit within ${String(EXIT_MS)} ms:\n${state.text}`))
      }, EXIT_MS)
      started.once('close', (code, by) => {
        clearTimeout(timer)
        resolve({ code, by })
      })
    })
    return { started, stage, state, ended }
  }

  it.each(['SIGINT', 'SIGTERM'] as const)(
    'removes the stage folder and the container on %s',
    { timeout: TEST_MS },
    async (signal) => {
      const { started, stage, state, ended } = await startExport()
      expect(existsSync(stage)).toBe(true)

      started.kill(signal)

      expect((await ended).by).toBe(signal)
      expect(existsSync(stage)).toBe(false)
      expect(state.text).toMatch(/^docker rm --force wishem-godot-pack-[0-9a-f]{8}$/m)
      expect(state.text.match(/^docker rm /gm)).toHaveLength(1)
    },
  )

  it.each(['SIGINT', 'SIGTERM'] as const)(
    'leaves the stop to a caller listener of %s, and does not raise the signal again',
    { timeout: TEST_MS },
    async (signal) => {
      const { started, stage, state, ended } = await startExport('caller')

      started.kill(signal)
      const result = await ended

      expect(result).toEqual({ code: 7, by: null })
      expect(state.text.match(new RegExp(`^caller ${signal}$`, 'gm'))).toHaveLength(1)
      expect(existsSync(stage)).toBe(false)
      expect(state.text).toMatch(/^docker rm --force wishem-godot-pack-[0-9a-f]{8}$/m)
    },
  )

  it(
    'removes the container one time when a caller listener keeps the process alive for two signals',
    { timeout: TEST_MS },
    async () => {
      const { started, state, ended } = await startExport('caller')

      started.kill('SIGINT')
      await until(state, /^caller SIGINT$/m)
      started.kill('SIGTERM')
      await until(state, /^caller SIGTERM$/m)

      expect(await ended).toEqual({ code: 7, by: null })
      expect(state.text.match(/^docker rm /gm)).toHaveLength(1)
    },
  )

  it('logs the container that a stop does not remove', { timeout: TEST_MS }, async () => {
    const { started, state, ended } = await startExport('rm-fails')

    started.kill('SIGTERM')
    await ended

    expect(state.text).toMatch(/^log wishem-godot: the container wishem-godot-pack-[0-9a-f]{8} was not removed\./m)
  })
})
