// @vitest-environment node
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { HubEvent, RemoteLink } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { makeFixtureBuild, writeFakeGodot } from './fixture-build.js'
import { reapWhenParentDies } from './reap.js'

const TEST_MS = 40_000
const WAIT_MS = 15_000

const main = join(import.meta.dirname, 'main.ts')
const register = join(import.meta.dirname, 'ts-register.ts')
const holdListen = join(import.meta.dirname, 'hold-listen.ts')

const children: ChildProcess[] = []
const folders: string[] = []
const links: RemoteLink[] = []

afterEach(async () => {
  for (const link of links.splice(0)) {
    link.close()
  }
  for (const child of children.splice(0)) {
    if (child.pid !== undefined && child.exitCode === null && child.signalCode === null) {
      const closed = new Promise((resolve) => child.once('close', resolve))
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {
        // The group ended.
      }
      await closed
    }
  }
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

const build = async (options: Parameters<typeof makeFixtureBuild>[0] = {}) => {
  const root = await makeFixtureBuild(options)
  folders.push(root)
  return root
}

/** Runs `node main.ts` in its own process group; `hold` keeps the listen call until a signal arrives. */
const run = (args: string[], hold = false, imports: string[] = []) => {
  const child = spawn(
    'node',
    [
      '--conditions=source',
      '--import',
      register,
      ...(hold ? ['--import', holdListen] : []),
      ...imports.flatMap((item) => ['--import', item]),
      main,
      ...args,
    ],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    },
  )
  children.push(child)
  if (child.pid !== undefined) {
    reapWhenParentDies(child.pid)
  }
  let text = ''
  child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
  child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
  const exit = new Promise<number | null>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`no exit within ${String(WAIT_MS)} ms:\n${text}`))
    }, WAIT_MS)
    child.once('close', (code) => {
      clearTimeout(timer)
      resolve(code)
    })
  })
  return { child, output: () => text, exit }
}

const until = async (check: () => boolean, describeState: () => string, ms = WAIT_MS) => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error(`timeout: ${describeState()}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

const freePort = async () => {
  const probe = createServer()
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const port = (probe.address() as { port: number }).port
  await new Promise((resolve) => probe.close(resolve))
  return port
}

const isFree = (port: number) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
    probe.once('error', () => {
      resolve(false)
    })
    probe.listen(port, '127.0.0.1', () => {
      probe.close(() => {
        resolve(true)
      })
    })
  })

const linkOf = (output: string) => /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(output)?.[1]

describe('run.mjs as a process', () => {
  it('stops on SIGINT with an open link: stopping, exit code 0, and a free port', { timeout: TEST_MS }, async () => {
    const port = await freePort()
    const started = run(['--root', await build(), '--port', String(port)])
    await until(
      () => linkOf(started.output()) !== undefined,
      () => started.output(),
    )
    const link = await openLink(await webSocketChannel(new WebSocket(linkOf(started.output()) ?? '')), [
      { id: 'viewer', kind: 'output' },
    ])
    links.push(link)
    const events: HubEvent[] = []
    link.ports.viewer.subscribe((event) => events.push(event))

    started.child.kill('SIGINT')

    expect(await started.exit).toBe(0)
    await link.closed
    expect(events.some((event) => event.type === 'stopping')).toBe(true)
    expect(await isFree(port)).toBe(true)
  })

  it('ends with exit code 0 and a free port for SIGTERM before the link line', { timeout: TEST_MS }, async () => {
    const port = await freePort()
    const started = run(['--root', await build(), '--port', String(port)], true)
    await until(
      () => started.output().includes('wishem: product fixture'),
      () => started.output(),
    )

    expect(linkOf(started.output())).toBeUndefined()
    const signalled = Date.now()
    started.child.kill('SIGTERM')

    expect(await started.exit).toBe(0)
    expect(Date.now() - signalled).toBeLessThan(5000)
    expect(await isFree(port)).toBe(true)
    expect(() => process.kill(-(started.child.pid ?? 0), 0)).toThrow()
  })

  it('ends with exit code 0 when the start fails after a SIGTERM', { timeout: TEST_MS }, async () => {
    const blocker = createServer()
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    const port = (blocker.address() as { port: number }).port
    try {
      const started = run(['--root', await build(), '--port', String(port)], true)
      await until(
        () => started.output().includes('wishem: product fixture'),
        () => started.output(),
      )

      started.child.kill('SIGTERM')

      expect(await started.exit).toBe(0)
      expect(started.output()).not.toContain('is in use')
    } finally {
      await new Promise((resolve) => blocker.close(resolve))
    }
  })

  it('names the port and ends with exit code 1 when the port is in use', { timeout: TEST_MS }, async () => {
    const blocker = createServer()
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    const port = (blocker.address() as { port: number }).port
    try {
      const started = run(['--root', await build(), '--port', String(port)])

      expect(await started.exit).toBe(1)
      expect(started.output()).toContain(`wishem: port ${String(port)} is in use`)
    } finally {
      await new Promise((resolve) => blocker.close(resolve))
    }
  })

  it('prints the problem of a model that is not correct and ends with exit code 1', { timeout: TEST_MS }, async () => {
    const root = await build()
    await writeFile(join(root, 'model', 'state.json'), '{')
    const started = run(['--root', root, '--port', '0'])

    expect(await started.exit).toBe(1)
    expect(started.output()).toContain('wishem: problem in state.json: the text is not valid JSON')
    expect(started.output()).toContain('wishem: the model is not correct, so the product did not start')
    expect(linkOf(started.output())).toBeUndefined()
  })

  it(
    'ends with exit code 0 for SIGINT before the link line, with no wait for the hold',
    { timeout: TEST_MS },
    async () => {
      const started = run(['--root', await build(), '--port', '0'], true)
      await until(
        () => started.output().includes('wishem: product fixture'),
        () => started.output(),
      )
      const signalled = Date.now()
      started.child.kill('SIGINT')

      expect(await started.exit).toBe(0)
      expect(Date.now() - signalled).toBeLessThan(5000)
    },
  )

  it('starts the time of the product paused with --paused', { timeout: TEST_MS }, async () => {
    const started = run(['--root', await build(), '--port', '0', '--paused'])
    await until(
      () => linkOf(started.output()) !== undefined,
      () => started.output(),
    )

    expect(started.output()).toContain('wishem: the time of the product starts paused')
    started.child.kill('SIGINT')
    expect(await started.exit).toBe(0)
  })

  it.each([
    ['an empty port', ['--port', '']],
    ['a port of 65536', ['--port', '65536']],
    ['a port with a sign', ['--port', '-1']],
    ['an empty path of Godot', ['--godot', '']],
    ['arguments for Godot with no --godot', ['--', '--x']],
    ['an option that does not exist', ['--bogus']],
  ])('ends with exit code 2 and the usage line for %s', { timeout: TEST_MS }, async (_name, args) => {
    const started = run(['--root', await build(), ...args])

    expect(await started.exit).toBe(2)
    expect(started.output()).toContain('usage: node run.mjs')
    expect(started.output()).toMatch(/^wishem: \S/m)
    expect(linkOf(started.output())).toBeUndefined()
  })

  it('accepts the port 65535', { timeout: TEST_MS }, async () => {
    const started = run(['--root', await build(), '--port', '65535'])
    await until(
      () => linkOf(started.output()) !== undefined,
      () => started.output(),
    )

    expect(linkOf(started.output())).toBe('ws://127.0.0.1:65535/link')
    started.child.kill('SIGINT')
    expect(await started.exit).toBe(0)
  })

  it(
    'names the port 4770 and ends with exit code 1 when it gets no port and 4770 is in use',
    { timeout: TEST_MS },
    async () => {
      const blocker = createServer()
      const held = await new Promise<boolean>((resolve) => {
        blocker.once('error', () => {
          resolve(false)
        })
        blocker.listen(4770, '127.0.0.1', () => {
          resolve(true)
        })
      })
      try {
        const started = run(['--root', await build()])

        expect(await started.exit).toBe(1)
        expect(started.output()).toContain('wishem: port 4770 is in use')
      } finally {
        if (held) {
          await new Promise((resolve) => blocker.close(resolve))
        }
      }
    },
  )

  it('refuses a Node.js older than 24 with exit code 1', { timeout: TEST_MS }, async () => {
    const fake = "data:text/javascript,Object.defineProperty(process.versions,'node',{value:'20.1.0'})"
    const started = run(['--root', await build(), '--port', '0'], false, [fake])

    expect(await started.exit).toBe(1)
    expect(started.output()).toContain('wishem: this product needs Node.js 24 or later')
    expect(linkOf(started.output())).toBeUndefined()
  })

  it('ends with exit code 2 and the usage line for a port that is not a number', { timeout: TEST_MS }, async () => {
    const started = run(['--root', await build(), '--port', 'many'])

    expect(await started.exit).toBe(2)
    expect(started.output()).toContain('usage: node run.mjs')
  })

  it(
    'runs Godot with the arguments after --, shows its lines, and ends with exit code 0 when Godot ends',
    { timeout: TEST_MS },
    async () => {
      const root = await build({ godot: true })
      const program = await writeFakeGodot(root, 'exit', 4)
      const started = run(['--root', root, '--port', '0', '--godot', program, '--', '--rendering-driver', 'opengl3'])

      expect(await started.exit).toBe(0)
      expect(started.output()).toContain('wishem-godot: hello')
      expect(started.output()).toContain('wishem: the Godot application ended (exit code 4)')
      const line = /^args (.*)$/m.exec(started.output())?.[1] ?? 'null'
      expect(JSON.parse(line)).toEqual([
        '--main-pack',
        join(root, 'godot', 'product.pck'),
        '--rendering-driver',
        'opengl3',
        '--',
        '--link',
        expect.stringMatching(/^ws:\/\/127\.0\.0\.1:\d+\/link$/),
      ])
    },
  )

  it('sends SIGTERM to Godot when it stops', { timeout: TEST_MS }, async () => {
    const root = await build({ godot: true })
    const program = await writeFakeGodot(root, 'wait')
    const started = run(['--root', root, '--port', '0', '--godot', program])
    await until(
      () => started.output().includes('ready'),
      () => started.output(),
    )

    started.child.kill('SIGTERM')

    expect(await started.exit).toBe(0)
    expect(started.output()).toContain('got SIGTERM')
  })

  it('names the reason and ends with exit code 1 when Godot cannot start', { timeout: TEST_MS }, async () => {
    const root = await build({ godot: true })
    const started = run(['--root', root, '--port', '0', '--godot', join(root, 'missing-godot')])

    expect(await started.exit).toBe(1)
    expect(started.output()).toMatch(/wishem: cannot start Godot: .*ENOENT/)
  })

  it('refuses --godot for a build with no Godot application with exit code 2', { timeout: TEST_MS }, async () => {
    const started = run(['--root', await build({ godot: false }), '--port', '0', '--godot', 'godot'])

    expect(await started.exit).toBe(2)
    expect(started.output()).toContain('wishem: this build has no Godot application')
    expect(linkOf(started.output())).toBeUndefined()
  })
})
