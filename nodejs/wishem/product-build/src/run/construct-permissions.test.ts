// @vitest-environment node
// Four builds in beforeAll (measured: about 0.2 s each). The beforeAll limit and the limits of the 5 tests add up to
// 30 + 5 * 20 = 130 seconds.
import { execFileSync } from 'node:child_process'
import { access, chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { COLOR_FIELD, makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import { cleanupRuns, connect, linkOf, runProduct, until } from './run-process.js'
import type { RunningProduct } from './run-process.js'
import type { RemoteLink } from '@thrashplay/wishem-hub'

const BUILD_MS = 30_000
const TEST_MS = 20_000

const SECRET = 'wishem-secret-5f1c9d'

const builds: RunBuild[] = []
let tools: string
let marker: string
let fakeGodot: string
let reading: RunBuild
let writing: RunBuild
let spawning: RunBuild
let environment: RunBuild

interface Fault {
  script: string
  event: string
  message: string
}

/**
 * The fault in the part `update` that a client of the link reads.
 */
const faultOf = (link: RemoteLink): Fault | null => (link.ports.viewer.read().update as { fault: Fault | null }).fault

/**
 * Waits for the link line, opens the link, and waits for a fault of the part `update`.
 */
const faultOfRun = async (started: RunningProduct): Promise<Fault> => {
  await until(
    () => linkOf(started.output()) !== undefined,
    () => started.output(),
  )
  const link = await connect(linkOf(started.output()) ?? '')
  await until(
    () => faultOf(link) !== null,
    () => JSON.stringify(link.ports.viewer.read().update),
  )
  return faultOf(link) as Fault
}

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  )

beforeAll(async () => {
  tools = await mkdtemp(join(tmpdir(), 'wishem-permissions-'))
  const secretFile = join(tools, 'secret.txt')
  await writeFile(secretFile, SECRET)
  marker = join(tools, 'godot-starts.txt')
  fakeGodot = join(tools, 'fake-godot')
  await writeFile(
    fakeGodot,
    `#!/usr/bin/env node\nrequire('node:fs').appendFileSync(${JSON.stringify(marker)}, process.argv.slice(2).join(' ') + '\\n')\nconsole.log('godot ready')\nsetTimeout(() => process.exit(0), 60000)\n`,
  )
  await chmod(fakeGodot, 0o755)

  reading = await makeRunBuild({
    scripts: {
      Count: `import { readFileSync } from 'node:fs'\nexport default { start: () => ({ count: readFileSync(${JSON.stringify(secretFile)}, 'utf8').length }) }\n`,
    },
  })
  writing = await makeRunBuild({
    scripts: {
      Count: `import { writeFileSync } from 'node:fs'\nimport { join } from 'node:path'\nexport default { start: () => { writeFileSync(join(import.meta.dirname, 'written.txt'), 'x') } }\n`,
    },
  })
  spawning = await makeRunBuild({
    godot: true,
    scripts: {
      Count: `import { spawnSync } from 'node:child_process'\nexport default { start: () => { spawnSync(${JSON.stringify(fakeGodot)}, ['from-script']) } }\n`,
    },
  })
  environment = await makeRunBuild({
    scripts: {
      Color: "export default { start: () => ({ color: process.env.WISHEM_TEST_SECRET ?? 'none' }) }\n",
    },
  })
  builds.push(reading, writing, spawning, environment)
}, BUILD_MS)

afterAll(async () => {
  await Promise.all(builds.map((build) => build.dispose()))
  await rm(tools, { recursive: true, force: true })
})

afterEach(cleanupRuns)

describe('the construct process of a real build runs with the permission model', () => {
  it('denies the read of a file outside the build', { timeout: TEST_MS }, async () => {
    const started = runProduct(reading.folder, ['--port', '0'], { env: { WISHEM_TEST_SECRET: SECRET } })

    const fault = await faultOfRun(started)

    expect(fault).toMatchObject({ script: 'Count', event: 'start' })
    expect(fault.message).toContain('ERR_ACCESS_DENIED')
    expect(started.output()).toMatch(/wishem: the script Count failed at the event start: .*ERR_ACCESS_DENIED/)
    expect(started.output()).not.toContain(SECRET)
    started.signalGroup('SIGINT')
    expect(await started.exit).toBe(0)
  })

  it('denies the write of a file in the folder of the build', { timeout: TEST_MS }, async () => {
    const started = runProduct(writing.folder, ['--port', '0'])

    const fault = await faultOfRun(started)

    expect(fault).toMatchObject({ script: 'Count', event: 'start' })
    expect(fault.message).toContain('ERR_ACCESS_DENIED')
    expect(started.output()).toMatch(/wishem: the script Count failed at the event start: .*ERR_ACCESS_DENIED/)
    started.signalGroup('SIGINT')
    expect(await started.exit).toBe(0)
    expect(await exists(join(writing.folder, 'written.txt'))).toBe(false)
  })

  it('denies a child process of a script, and starts the Godot application', { timeout: TEST_MS }, async () => {
    const started = runProduct(spawning.folder, ['--port', '0', '--godot', fakeGodot])

    const fault = await faultOfRun(started)
    await until(
      () => started.output().includes('godot ready'),
      () => started.output(),
    )

    expect(fault).toMatchObject({ script: 'Count', event: 'start' })
    expect(fault.message).toContain('ERR_ACCESS_DENIED')
    started.signalGroup('SIGINT')
    expect(await started.exit).toBe(0)
    const starts = (await readFile(marker, 'utf8')).trim().split('\n')
    expect(starts).toHaveLength(1)
    expect(starts[0]).toContain('--main-pack')
    expect(starts[0]).not.toContain('from-script')
  })

  it('gives a script no variable of the shell', { timeout: TEST_MS }, async () => {
    const started = runProduct(environment.folder, ['--port', '0'], { env: { WISHEM_TEST_SECRET: SECRET } })
    await until(
      () => linkOf(started.output()) !== undefined,
      () => started.output(),
    )
    const link = await connect(linkOf(started.output()) ?? '')

    await until(
      () => JSON.stringify(link.ports.viewer.read().store).includes(`"${COLOR_FIELD}":"none"`),
      () => JSON.stringify(link.ports.viewer.read().store),
    )

    expect(JSON.stringify(link.ports.viewer.read().store)).not.toContain(SECRET)
    expect(started.output()).not.toContain(SECRET)
    started.signalGroup('SIGINT')
    expect(await started.exit).toBe(0)
  })

  it(
    'starts the construct process with the flags of the permission model and the build folder',
    { timeout: TEST_MS },
    async () => {
      const started = runProduct(reading.folder, ['--port', '0'])
      await until(
        () => linkOf(started.output()) !== undefined,
        () => started.output(),
      )
      const command = execFileSync('ps', ['-o', 'args=', '--ppid', String(started.child.pid ?? 0)], {
        encoding: 'utf8',
      })
        .trim()
        .split(' ')

      expect(command).toEqual(
        expect.arrayContaining([
          '--permission',
          `--allow-fs-read=${reading.folder}`,
          join(reading.folder, 'construct.mjs'),
        ]),
      )
      expect(
        command.filter((argument) => argument.startsWith('--allow-') && !argument.startsWith('--allow-fs-read')),
      ).toEqual(process.versions.node.startsWith('24.') ? [] : ['--allow-net'])
      started.signalGroup('SIGINT')
      expect(await started.exit).toBe(0)
    },
  )
})
