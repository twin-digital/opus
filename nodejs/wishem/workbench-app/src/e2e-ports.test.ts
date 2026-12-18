// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')
const LOAD_MS = 30_000
// Loads the config as a test run does, and stays until the test ends it.
const LOAD = `
const { default: config } = await import('./playwright.config.ts')
const servers = config.webServer.map(({ command, url }) => ({ command, url }))
const ports = Object.values(JSON.parse(process.env.WISHEM_E2E_PORTS))
console.log(JSON.stringify({ servers, ports, bases: config.projects.map((project) => project.use.baseURL) }))
process.stdin.resume()
`

interface Loaded {
  servers: { command: string; url: string }[]
  bases: (string | null)[]
  ports: number[]
}

const children: ChildProcess[] = []

const startRun = () =>
  new Promise<Loaded>((done, fail) => {
    const env: NodeJS.ProcessEnv = { ...process.env, WISHEM_BROWSER_WS_ENDPOINT: 'ws://127.0.0.1:1/none' }
    delete env.WISHEM_E2E_PORTS
    delete env.WISHEM_E2E_SERVERS
    const child = spawn(process.execPath, ['--conditions=source', '--input-type=module', '-e', LOAD], {
      cwd: root,
      env,
    })
    children.push(child)
    let output = ''
    let errors = ''
    const timer = setTimeout(() => {
      fail(new Error(`no config in ${String(LOAD_MS)} ms: ${errors}`))
    }, LOAD_MS)
    child.stderr.on('data', (chunk: Buffer) => (errors += chunk.toString()))
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString()
      if (output.endsWith('\n')) {
        clearTimeout(timer)
        done(JSON.parse(output) as Loaded)
      }
    })
    child.once('exit', (code) => {
      clearTimeout(timer)
      fail(new Error(`the load stopped with ${String(code)}: ${errors}`))
    })
  })

afterEach(() => {
  for (const child of children.splice(0)) {
    child.kill('SIGKILL')
  }
})

describe('the ports of the browser tests', () => {
  it('are different for two runs at the same time', { timeout: 90_000 }, async () => {
    const [first, second] = await Promise.all([startRun(), startRun()])
    const urls = [first, second].flatMap((run) => run.servers.map((server) => server.url))
    expect(first.servers.length).toBeGreaterThan(20)
    expect(new Set(urls).size).toBe(urls.length)
  })

  it('are the same in the command of a server, its URL, and its projects', { timeout: 90_000 }, async () => {
    const { servers, bases, ports } = await startRun()
    for (const { command, url } of servers) {
      expect(command).toMatch(new RegExp(` --port ${new URL(url).port}( |$)`))
    }
    // The static server of the style guide runs in the browser container.
    const known = ['http://127.0.0.1:4173', ...ports.map((port) => `http://127.0.0.1:${String(port)}`)]
    // A project with no `baseURL` has a test that starts its own server on a port of the test.
    expect(bases.filter((base) => base !== null && !known.includes(base))).toEqual([])
  })
})
