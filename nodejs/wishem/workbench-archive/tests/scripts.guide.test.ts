// The workbench scripts of a project, with the installed workbench: `wishem new`, `wishem workbench`, and the permission model.
import assert from 'node:assert/strict'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { cleanup, installWorkbench, launcherEnv, run, start, waitFor, within } from './support.ts'
import type { Proc } from './support.ts'

// Measured: the writer 0.65 s locally and 4.5 s with a CPU load of 5 times, the install 40 s in CI, `wishem new` 0.3 s, the start of the workbench 3 s, the fault 0.1 s.
// The sum of the limits is 250 s. The test timeout is 270 s.
const WRITE_MS = 60_000
const INSTALL_MS = 120_000
const NEW_MS = 10_000
const START_MS = 15_000
const FAULT_MS = 10_000
const STOP_MS = 10_000

const APP_BAR_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'
const TITLE_FIELD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const FILES = ['AppBar.script.gen.ts', 'AppBar.script.json', 'AppBar.ts']

interface Port {
  read(): Record<string, unknown>
  submit(input: unknown): Promise<{ ok: boolean }>
}
interface Link {
  ports: Record<string, Port>
  close(): void
}
interface Hub {
  openLink(channel: unknown, ports: { id: string; kind: string }[]): Promise<Link>
  webSocketChannel(socket: WebSocket): Promise<unknown>
}

const sockets: WebSocket[] = []

after(async () => {
  for (const socket of sockets) {
    socket.close()
  }
  await cleanup()
})

const groupGone = (pid: number) => () => {
  try {
    process.kill(-pid, 0)
    return undefined
  } catch {
    return true
  }
}

const stop = async (proc: Proc) => {
  const pid = proc.child.pid
  assert.ok(pid !== undefined)
  proc.kill('SIGTERM')
  assert.equal(await within('the stop', proc.exit, STOP_MS), 0, proc.lines.join('\n'))
  await waitFor('no process left', groupGone(pid), STOP_MS)
}

await test(
  'wishem new and wishem workbench give the scripts to the workbench of an installed layout',
  {
    timeout: 270_000,
  },
  async (t) => {
    const { root, wishem, work } = await installWorkbench(t, WRITE_MS, INSTALL_MS)
    const packages = join(root, 'node_modules', '@thrashplay')
    const project = join(work, 'my-game')
    const scripts = join(project, 'workbench', 'scripts')

    // `wishem new` writes the three files, each equal to the file of the installed base workbench.
    const created = await run('wishem new', wishem, ['new', project], NEW_MS, work, launcherEnv(), false)
    assert.equal(created.code, 0, created.lines.join('\n'))
    assert.deepEqual((await readdir(scripts)).sort(), FILES)
    const base = join(packages, 'wishem-workbench', 'scripts')
    for (const name of FILES) {
      assert.equal(await readFile(join(scripts, name), 'utf8'), await readFile(join(base, name), 'utf8'), name)
    }

    // A script of the project that reads the model of the project.
    const modelFile = join(project, 'workbench', 'model', 'state.json')
    await writeFile(
      join(scripts, 'AppBar.ts'),
      `import { readFileSync } from 'node:fs'\n\nexport default {\n  changed: () => {\n    readFileSync(${JSON.stringify(modelFile)}, 'utf8')\n    return undefined\n  },\n}\n`,
    )

    const workbench = start(wishem, ['workbench', '--port', '0', '--hub-port', '0'], project, launcherEnv(), false)
    try {
      const page = await waitFor(
        'the page line',
        () => workbench.lines.find((line) => line.startsWith('wishem: workbench at ')),
        START_MS,
      ).catch((error: unknown) => {
        throw new Error(`${String(error)}\n${workbench.lines.join('\n')}`)
      })
      assert.ok(workbench.lines.includes(`wishem: scripts ${scripts}`), workbench.lines.join('\n'))
      const address = page.slice('wishem: workbench at '.length).replace('http:', 'ws:')

      const load = (name: string) =>
        import(pathToFileURL(join(packages, name, 'dist', 'index.js')).href) as Promise<unknown>
      const hub = (await load('wishem-hub')) as Hub
      const { storeInputs } = (await load('wishem-core')) as {
        storeInputs: () => { setField(input: object): unknown }
      }
      const socket = new WebSocket(`${address}link`)
      sockets.push(socket)
      const link = await within(
        'the link',
        hub.openLink(await hub.webSocketChannel(socket), [{ id: 'guide', kind: 'input' }]),
        START_MS,
      )
      const port = link.ports.guide
      assert.ok('update' in port.read(), 'the link has no part update')

      await port.submit(storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE_FIELD, value: 'A' }))
      const fault = await waitFor(
        'the fault of the script',
        () => (port.read().update as { fault: { message: string } | null }).fault?.message,
        FAULT_MS,
      )
      assert.match(fault, /ERR_ACCESS_DENIED/)
      link.close()
    } finally {
      await stop(workbench)
    }
  },
)
