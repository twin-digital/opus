// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')
const LOAD_MS = 30_000
// Loads the config as a test run does, and stays until the test ends it.
const LOAD = `
const { default: config } = await import('./playwright.config.ts')
console.log(config.webServer.command)
process.stdin.resume()
`

const children: ChildProcess[] = []

const startRun = () =>
  new Promise<string>((done, fail) => {
    const env: NodeJS.ProcessEnv = { ...process.env, WISHEM_BROWSER_WS_ENDPOINT: 'ws://127.0.0.1:1/none' }
    delete env.WISHEM_E2E_PORTS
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
        done(output)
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
    const commands = await Promise.all([startRun(), startRun()])
    const ports = commands.flatMap((command) => command.match(/(?<=port )\d+/g) ?? [])
    expect(ports).toHaveLength(4)
    expect(new Set(ports).size).toBe(4)
  })
})
