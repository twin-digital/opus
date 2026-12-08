// @vitest-environment node
// Real `run.mjs` of a build with a page, for each binary of `WISHEM_TEST_NODES`, on port 0.
// Limits: beforeAll 90 s (two builds with a page), each test 30 s (waits of 10 s, 5 s, and 1.5 s), afterEach 30 s.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TIME_ID, timeInputs } from '@thrashplay/wishem-clock'
import type { TimePart } from '@thrashplay/wishem-clock'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink } from '@thrashplay/wishem-hub'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { PAGE_INPUT_SUFFIX, PAGE_PREFIX, PAGE_VIEW_SUFFIX } from '../link-ids.js'
import { writeFakeGodot } from './fixture-build.js'
import { PLAYER_LINE } from './product-process.js'
import { makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import {
  argsOf,
  cleanupRuns,
  connectWithInput,
  constructPid,
  linkOf,
  runProduct,
  testNodes,
  until,
} from './run-process.js'
import type { RunningProduct } from './run-process.js'

const BUILD_MS = 90_000
const TEST_MS = 30_000
const HOOK_MS = 30_000
const START_MS = 10_000
const EVENT_MS = 5000
const NO_TICK_MS = 1500
const PAGE_HEX = '00000000000000a1'

let pageBuild: RunBuild
let godotBuild: RunBuild
let tools: string

beforeAll(async () => {
  pageBuild = await makeRunBuild({ page: true })
  godotBuild = await makeRunBuild({ page: true, godot: true })
  tools = await mkdtemp(join(tmpdir(), 'wishem-player-'))
}, BUILD_MS)

afterAll(async () => {
  await pageBuild.dispose()
  await godotBuild.dispose()
  await rm(tools, { recursive: true, force: true })
})

afterEach(cleanupRuns, HOOK_MS)

const links: RemoteLink[] = []

afterEach(() => {
  for (const link of links.splice(0)) {
    link.close()
  }
})

const timeOf = (link: RemoteLink) => link.ports.viewer.read()[TIME_ID] as TimePart

const started = async (run: RunningProduct): Promise<string> => {
  await until(
    () => linkOf(run.output()) !== undefined,
    () => run.output(),
    START_MS,
  )
  return linkOf(run.output()) ?? ''
}

const openPage = async (linkUrl: string): Promise<RemoteLink> => {
  const link = await openLink(await webSocketChannel(new WebSocket(linkUrl)), [
    { id: `${PAGE_PREFIX}-${PAGE_HEX}${PAGE_VIEW_SUFFIX}`, kind: 'output' },
    { id: `${PAGE_PREFIX}-${PAGE_HEX}${PAGE_INPUT_SUFFIX}`, kind: 'input' },
  ])
  links.push(link)
  return link
}

const pageInput = `${PAGE_PREFIX}-${PAGE_HEX}${PAGE_INPUT_SUFFIX}`

describe.each(testNodes())('run.mjs of a build with a page, with %s', (node) => {
  it('prints the start line and holds 0 ticks for 1500 milliseconds', { timeout: TEST_MS }, async () => {
    const run = runProduct(pageBuild.folder, ['--port', '0'], { node })
    const linkUrl = await started(run)
    const client = await connectWithInput(linkUrl)

    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, NO_TICK_MS))

    const lines = run.output().split('\n')
    expect(lines.indexOf(PLAYER_LINE)).toBeGreaterThan(1)
    expect(lines.findIndex((line) => line.startsWith('wishem: page at '))).toBe(lines.indexOf(PLAYER_LINE) + 1)
    expect(timeOf(client)).toMatchObject({ ticks: 0, running: false })
  })

  it('passes --godot to construct.mjs, so the time runs and no start line shows', { timeout: TEST_MS }, async () => {
    const program = await writeFakeGodot(tools, 'wait')
    const run = runProduct(godotBuild.folder, ['--port', '0', '--godot', program], { node })
    const linkUrl = await started(run)
    const client = await connectWithInput(linkUrl)

    await until(
      () => timeOf(client).ticks > 0,
      () => JSON.stringify(timeOf(client)),
      EVENT_MS,
    )

    expect(timeOf(client).running).toBe(true)
    expect(run.output()).not.toContain(PLAYER_LINE)
    expect(argsOf(constructPid(run) ?? 0)).toContain('--godot')
  })

  it('holds 0 ticks with --paused and --godot, and prints the paused line', { timeout: TEST_MS }, async () => {
    const program = await writeFakeGodot(tools, 'wait')
    const run = runProduct(godotBuild.folder, ['--port', '0', '--paused', '--godot', program], { node })
    const linkUrl = await started(run)
    const client = await connectWithInput(linkUrl)

    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, NO_TICK_MS))

    expect(run.output()).toContain('wishem: the time of the product starts paused')
    expect(run.output()).not.toContain(PLAYER_LINE)
    expect(timeOf(client)).toMatchObject({ ticks: 0, running: false })
  })

  it('starts the time from a page link and pauses it when that link closes', { timeout: TEST_MS }, async () => {
    const run = runProduct(pageBuild.folder, ['--port', '0'], { node })
    const linkUrl = await started(run)
    const watcher = await connectWithInput(linkUrl)
    const paused = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('no pause'))
      }, EVENT_MS)
      watcher.ports.viewer.subscribe((event) => {
        if (
          event.type === 'applied' &&
          event.input.type === 'time/set-running' &&
          !(event.input.payload as { running: boolean }).running
        ) {
          clearTimeout(timer)
          resolve(event.input.source)
        }
      })
    })
    const page = await openPage(linkUrl)

    await page.ports[pageInput].submit(timeInputs.setRunning(true))
    await until(
      () => timeOf(watcher).ticks > 0,
      () => JSON.stringify(timeOf(watcher)),
      EVENT_MS,
    )
    page.close()

    expect(await paused).toBe('product-process')
    expect(timeOf(watcher).running).toBe(false)
  })
})
