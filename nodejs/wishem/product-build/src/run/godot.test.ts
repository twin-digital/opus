// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { writeFakeGodot } from './fixture-build.js'
import { GodotStartError, startGodot } from './godot.js'
import type { GodotRun } from './godot.js'

const TEST_MS = 30_000
const WAIT_MS = 10_000
// The fake program that ignores SIGTERM ends by itself after 60 s. A stop must end well before.
const BEFORE_SELF_END_MS = 20_000
const LINK = 'ws://127.0.0.1:1/link'

const runs: GodotRun[] = []
const folders: string[] = []

afterEach(async () => {
  await Promise.all(runs.splice(0).map((run) => run.stop()))
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

const until = async (check: () => boolean, describeState: () => string, ms = WAIT_MS) => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error(`timeout: ${describeState()}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

const start = async (
  behavior: Parameters<typeof writeFakeGodot>[1],
  options: { exitCode?: number; args?: string[]; killAfterMs?: number } = {},
) => {
  const root = await mkdtemp(join(tmpdir(), 'wishem-godot-'))
  folders.push(root)
  const command = await writeFakeGodot(root, behavior, options.exitCode)
  const lines: string[] = []
  const run = await startGodot({
    command,
    args: options.args ?? [],
    root,
    linkUrl: LINK,
    log: (line) => lines.push(line),
    ...(options.killAfterMs === undefined ? {} : { killAfterMs: options.killAfterMs }),
  })
  runs.push(run)
  return { run, lines, root }
}

describe('startGodot', () => {
  it('starts the program with the pack, the arguments, and the link', { timeout: TEST_MS }, async () => {
    const { run, lines, root } = await start('exit', { args: ['--rendering-driver', 'opengl3'] })

    await run.ended
    const args = lines.find((line) => line.startsWith('args '))
    expect(JSON.parse(args?.slice(5) ?? 'null')).toEqual([
      '--main-pack',
      join(root, 'godot', 'product.pck'),
      '--rendering-driver',
      'opengl3',
      '--',
      '--link',
      LINK,
    ])
  })

  it(
    'shows each line of the program and the line of the end, and ended gives the exit code',
    { timeout: TEST_MS },
    async () => {
      const { run, lines } = await start('exit', { exitCode: 3 })

      expect(await run.ended).toBe(3)
      expect(lines).toContain('wishem-godot: hello')
      expect(lines.at(-1)).toBe('wishem: the Godot application ended (exit code 3)')
      expect(lines.some((line) => /^wishem: Godot runs in the process \d+$/.test(line))).toBe(true)
    },
  )

  it('rejects with the reason when the program cannot start', { timeout: TEST_MS }, async () => {
    const error: unknown = await startGodot({
      command: '/missing/fake-godot',
      args: [],
      root: '/missing',
      linkUrl: LINK,
      log: () => undefined,
    }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(GodotStartError)
    expect((error as Error).message).toMatch(/^cannot start Godot: .*ENOENT/)
  })

  it('sends SIGTERM to the program on stop', { timeout: TEST_MS }, async () => {
    const { run, lines } = await start('wait')
    await until(
      () => lines.includes('ready'),
      () => lines.join('\n'),
    )

    await run.stop()

    expect(lines).toContain('got SIGTERM')
    expect(await run.ended).toBe(0)
  })

  it('sends SIGKILL when the program ignores SIGTERM', { timeout: TEST_MS }, async () => {
    const { run, lines } = await start('ignore-term', { killAfterMs: 300 })
    await until(
      () => lines.includes('ready'),
      () => lines.join('\n'),
    )
    const began = Date.now()

    await run.stop()

    expect(lines).toContain('got SIGTERM')
    expect(Date.now() - began).toBeGreaterThanOrEqual(250)
    expect(Date.now() - began).toBeLessThan(BEFORE_SELF_END_MS)
    expect(await run.ended).toBe(1)
  })

  it('shows the lines of the standard error of the program', { timeout: TEST_MS }, async () => {
    const { lines } = await start('stderr', { killAfterMs: 300 })

    await until(
      () => lines.includes('wishem-godot: on stderr'),
      () => lines.join('\n'),
    )
  })

  it('gives exit code 1 and a line with it for a program that a signal ends', { timeout: TEST_MS }, async () => {
    const { run, lines } = await start('signal')

    expect(await run.ended).toBe(1)
    expect(lines.at(-1)).toBe('wishem: the Godot application ended (exit code 1)')
  })

  it('prints no end line for a program that it stops itself', { timeout: TEST_MS }, async () => {
    const { run, lines } = await start('wait')
    await until(
      () => lines.includes('ready'),
      () => lines.join('\n'),
    )

    await run.stop()
    await run.ended

    expect(lines.some((line) => line.includes('the Godot application ended'))).toBe(false)
  })

  it('waits 5 seconds by default before it sends SIGKILL', { timeout: TEST_MS }, async () => {
    const { run, lines } = await start('ignore-term')
    await until(
      () => lines.includes('ready'),
      () => lines.join('\n'),
    )
    const began = Date.now()

    await run.stop()

    expect(Date.now() - began).toBeGreaterThanOrEqual(4500)
    expect(Date.now() - began).toBeLessThan(BEFORE_SELF_END_MS)
    expect(await run.ended).toBe(1)
  })

  it('keeps no timer after it stopped a program that ended at once', { timeout: TEST_MS }, async () => {
    const before = process.getActiveResourcesInfo().filter((name) => name === 'Timeout').length
    const { run, lines } = await start('wait', { killAfterMs: 60_000 })
    await until(
      () => lines.includes('ready'),
      () => lines.join('\n'),
    )

    await run.stop()

    expect(process.getActiveResourcesInfo().filter((name) => name === 'Timeout').length).toBeLessThanOrEqual(before)
  })
})
