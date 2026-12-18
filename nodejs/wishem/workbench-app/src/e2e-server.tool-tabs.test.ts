// @vitest-environment node
/**
 * The server `--tool-tabs` as a process: its model, its views, and the wish of its scripted agent.
 * Expected times: the start 2 s, the link and each request under 1 s, the wish 3 s, the write of the view file 1 s, the stop 1 s. Each limit is at least
 * 10 times its expected time, and the sum of the limits is less than the timeout of the test.
 */
import { CHECK_RUNS_TEXT } from '../scripts/code-check-problems.ts'
import { spawn } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { agentInputs, newWishId, type AgentPart } from '@thrashplay/wishem-agent'
import { nameOf, type Model } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel, type RemoteLink } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { endServer, FOLDER_LINE, runEach } from '../tests/server-cleanup.js'

const START_MS = 30_000
const LINK_MS = 10_000
const REQUEST_MS = 10_000
const WISH_MS = 30_000
const CLOSE_MS = 15_000
// The storage writes the file of a view after the wish is done.
const FILE_MS = 10_000
const HOOK_MS = 30_000
const TEST_MS = 200_000

const root = resolve(import.meta.dirname, '..')

const within = <T>(what: string, promise: Promise<T>, ms: number) =>
  new Promise<T>((done, fail) => {
    const timer = setTimeout(() => {
      fail(new Error(`no ${what} in ${String(ms)} ms`))
    }, ms)
    promise.then(done, fail).finally(() => {
      clearTimeout(timer)
    })
  })

const cleanups: (() => unknown)[] = []

afterEach(async () => {
  await runEach(cleanups.splice(0))
}, HOOK_MS)

const startServer = () => {
  const child = spawn(process.execPath, ['scripts/e2e-server.ts', '--tool-tabs', '--port', '0'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  })
  let output = ''
  cleanups.push(() => endServer(child, () => output, CLOSE_MS))
  const exit = new Promise<number | null>((done) => child.once('close', done))
  const ready = new Promise<string>((done, fail) => {
    const onData = (chunk: Buffer) => {
      output += chunk.toString()
      const url = /^wishem: workbench at (\S+)$/m.exec(output)?.[1]
      if (url !== undefined) {
        done(url)
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    void exit.then(() => {
      fail(new Error(`the server stopped: ${output}`))
    })
  })
  ready.catch(() => undefined)
  const folders = () =>
    output
      .split('\n')
      .filter((line) => line.startsWith(FOLDER_LINE))
      .map((line) => line.slice(FOLDER_LINE.length))
  return { child, exit, ready, folders }
}

interface ViewEntry {
  sidecar: string
  view: string | null
  problem?: string
}

const get = async (url: URL) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_MS) })
  expect(response.status, url.pathname).toBe(200)
  return response
}

/**
 * The names of the sidecars of the workbench views. Each one has no problem, and its view file compiles.
 */
const workbenchViews = async (url: string) => {
  const { views } = (await (await get(new URL('@wishem/workbench-views.json', url))).json()) as { views: ViewEntry[] }
  expect(views.filter((entry) => entry.problem !== undefined)).toEqual([])
  await Promise.all(views.map((entry) => get(new URL(entry.view ?? 'none', url))))
  return views.map((entry) => entry.sidecar.slice(entry.sidecar.lastIndexOf('/') + 1))
}

const TOOL_VIEWS = ['Broken', 'Float', 'Generator', 'Mirror', 'Preview', 'Tall', 'Tool'].map(
  (name) => `${name}.view.json`,
)

// The row of the first pass of the code check is progress, not a problem.
const problemsOf = (part: unknown) =>
  Object.values((part ?? {}) as Record<string, { message?: string }[]>)
    .flat()
    .filter((row) => row.message !== CHECK_RUNS_TEXT)

describe('e2e-server --tool-tabs as a process', () => {
  it('builds its model with no problem, and runs the wish that makes the tool Lens', { timeout: TEST_MS }, async () => {
    const server = startServer()
    const url = await within('start', server.ready, START_MS)
    expect((await workbenchViews(url)).sort()).toEqual(TOOL_VIEWS)

    const channel = await within(
      'channel',
      webSocketChannel(new WebSocket(new URL('link', url.replace(/^http/, 'ws')))),
      LINK_MS,
    )
    const link: RemoteLink = await within(
      'link',
      openLink(channel, [
        { id: 'modes', kind: 'input' },
        { id: 'modes-watch', kind: 'output' },
      ]),
      LINK_MS,
    )
    cleanups.unshift(() => {
      link.close()
    })
    const { modes: input, 'modes-watch': output } = link.ports
    expect(problemsOf(output.read().problems)).toEqual([])
    const before = (output.read().store as Model).entities.length

    const wish = newWishId()
    const entry = () => (output.read().agent as AgentPart).wishes.find((item) => item.wish === wish)
    const done = new Promise<void>((resolveDone) => {
      output.subscribe(() => {
        if (entry()?.status === 'done') {
          resolveDone()
        }
      })
    })
    const sent = await within(
      'submit',
      input.submit(agentInputs.wish({ wish, text: 'make a lens', place: { kind: 'wish-box' } })),
      LINK_MS,
    )
    expect(sent).toMatchObject({ ok: true })
    await within('end of the wish', done, WISH_MS)

    expect(entry()).toMatchObject({ reply: 'The tool Lens is ready.' })
    expect(entry()?.problem).toBeUndefined()
    const model = output.read().store as Model
    expect(model.entities).toHaveLength(before + 1)
    expect(nameOf(model.entities[before], model.definitions)).toBe('Lens')
    const viewsFolder = resolve(root, '.e2e-tool-tabs-wb-views')
    await expect
      .poll(() => readdirSync(viewsFolder), { timeout: FILE_MS })
      .toEqual(expect.arrayContaining(['Lens.tsx', 'Lens.view.json']))
    expect((await workbenchViews(url)).sort()).toEqual([...TOOL_VIEWS, 'Lens.view.json'].sort())
    expect(problemsOf(output.read().problems)).toEqual([])

    const folders = server.folders()
    expect(folders.some((folder) => folder.includes('.e2e-tool-tabs-model-'))).toBe(true)
    process.kill(-(server.child.pid ?? 0), 'SIGTERM')
    expect(await within('close', server.exit, CLOSE_MS)).toBe(0)
    expect(folders.filter((folder) => existsSync(folder))).toEqual([])
  })
})
