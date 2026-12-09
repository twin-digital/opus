import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { COLOR_COMPONENT, COLOR_FIELD, COLOR_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { childProcessLauncher } from './node.js'
import type { ChildProcessLauncherOptions, LaunchedConstruct } from './node.js'
import { untilNone } from './script-host/host-test-support.js'
import { NOISE, PNG, makeLayout } from './script-packages-support.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

/**
 * The limit of a wait: at least 3 times the expected time of less than 5 seconds.
 */
const WAIT_MS = 15000
const TEST_MS = 40000

const PREFIX = '--allow-fs-read='

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const within = async <T>(promise: Promise<T>, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`timeout: ${what}`))
        }, WAIT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The script `Probe`: `start` and the task `dump` give `process.execArgv` of their process.
 */
const FLAGS_PROBE = `const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 30 } })
export default {
  start: () => ({ color: JSON.stringify(process.execArgv) }),
  dump: task(async () => ({ color: JSON.stringify([...process.execArgv, 'task']) })),
}
`

const readProbe = (path: string) => `import { readFileSync } from 'node:fs'
export default { start: () => ({ color: readFileSync(${JSON.stringify(path)}, 'utf8') }) }
`

describe('the read paths of play', () => {
  let model: Model
  let root = ''
  let scripts = ''
  const pids: number[] = []
  const launched: LaunchedConstruct[] = []

  beforeAll(async () => {
    model = (await readModelFolder(MODEL_FOLDER)).data as Model
  })

  afterEach(async () => {
    for (const construct of launched.splice(0)) {
      await construct.close()
    }
    for (const pid of pids.splice(0)) {
      if (alive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    if (root !== '') {
      expect(await untilNone(root, 9000)).toEqual([])
      await rm(root, { recursive: true, force: true })
      root = ''
    }
  })

  const makeProject = async (code: string) => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-play-read-paths-')))
    await makeLayout(root, [{ ...NOISE, imports: ['grain'] }, { name: 'grain', code: '' }, PNG])
    scripts = join(root, 'product', 'scripts')
    await writeFile(
      join(scripts, 'Probe.script.json'),
      JSON.stringify({ componentType: COLOR_TYPE, props: { color: COLOR_FIELD } }),
    )
    await writeFile(join(scripts, 'Probe.ts'), code)
  }

  const launcher = (options: ChildProcessLauncherOptions = {}) =>
    childProcessLauncher({ productScripts: scripts, ...options })

  const open = async (launch = launcher(), playTest = false) => {
    const lines: string[] = []
    const construct = await within(
      launch(
        {
          id: playTest ? 'play-test-1' : 'play',
          model,
          running: false,
          ...(playTest ? { playTest: { input: 'wish-1' } } : {}),
        },
        { onProcess: (pid) => pids.push(pid), onLine: (line) => lines.push(line) },
      ),
      'the start',
    )
    launched.push(construct)
    return { construct, lines }
  }

  const colorOf = (construct: LaunchedConstruct): string =>
    (construct.reader.read().store as Model).entities
      .find((entity) => entity.id === SAMPLE_ENTITY)
      ?.components.find((component) => component.type === COLOR_TYPE)?.fields[COLOR_FIELD] as string

  const pathsOf = (construct: LaunchedConstruct): string[] =>
    (JSON.parse(colorOf(construct)) as string[])
      .filter((flag) => flag.startsWith(`${PREFIX}${root}`))
      .map((flag) => flag.slice(PREFIX.length))
      .sort()

  const slotOf = (name: string) => join(root, 'node_modules', '.pnpm', `${name}@1.0.0`, 'node_modules')

  const slotPaths = () => [scripts, join(root, 'product', 'node_modules'), slotOf('noise'), slotOf('grain')].sort()

  it('gives play the slot folders of the product closure', { timeout: TEST_MS }, async () => {
    await makeProject(FLAGS_PROBE)
    const { construct, lines } = await open()
    expect(pathsOf(construct)).toEqual(slotPaths())
    expect(lines.filter((line) => line.includes('read paths'))).toEqual([])
  })

  it('gives the task process of play the same read paths', { timeout: TEST_MS }, async () => {
    await makeProject(FLAGS_PROBE)
    const { construct } = await open()
    const sent = await construct.input.submit({
      type: 'update/send',
      payload: { component: COLOR_COMPONENT, name: 'dump' },
    })
    expect(sent.ok).toBe(true)
    await vi.waitFor(
      () => {
        expect(colorOf(construct)).toContain('"task"')
      },
      { timeout: WAIT_MS, interval: 10 },
    )
    expect(pathsOf(construct)).toEqual(slotPaths())
  })

  it('gives a play-test launch the same read paths', { timeout: TEST_MS }, async () => {
    await makeProject(FLAGS_PROBE)
    const { construct } = await open(launcher(), true)
    expect(pathsOf(construct)).toEqual(slotPaths())
  })

  it.each([
    ['a package of the workbench', ['png@1.0.0', 'node_modules', 'png', 'package.json']],
    ['node_modules/.pnpm/lock.yaml', ['lock.yaml']],
  ])('denies a product script the read of %s', { timeout: TEST_MS }, async (_name, parts) => {
    await makeProject('export default {}\n')
    const path = join(root, 'node_modules', '.pnpm', ...parts)
    if (parts.length === 1) {
      await writeFile(path, 'lockfileVersion: 9\n')
    }
    await writeFile(join(scripts, 'Probe.ts'), readProbe(path))
    const { construct } = await open()
    const state = construct.reader.read()
    expect((state.update as { fault: { message: string } | null }).fault?.message).toContain('ERR_ACCESS_DENIED')
    expect(JSON.stringify(state.store)).not.toContain('lockfileVersion')
  })

  it('prints the warning of too many read paths at each start', { timeout: TEST_MS }, async () => {
    await makeProject(FLAGS_PROBE)
    const launch = launcher({ readPathsLimit: 1 })
    const warning =
      'wishem: warning: the scripts of product/ use 2 packages, which are too many read paths for the command line. ' +
      'They read each package of node_modules/.pnpm.'
    for (const playTest of [false, true]) {
      const { construct, lines } = await open(launch, playTest)
      expect(lines.filter((line) => line.includes('read paths'))).toEqual([warning])
      expect(pathsOf(construct)).toEqual(
        [scripts, join(root, 'product', 'node_modules'), join(root, 'node_modules', '.pnpm')].sort(),
      )
    }
  })
})
