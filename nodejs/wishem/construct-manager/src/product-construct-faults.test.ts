import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { timeInputs } from '@thrashplay/wishem-clock'
import { COUNT_FIELD, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import type { FieldValue, Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { childProcessLauncher } from './node.js'
import type { ChildProcessLauncherOptions, LaunchedConstruct } from './node.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Waits until the process is gone. The test gets no exit event of a process that is not its child, so the wait polls.
 * Rejects after `ms`.
 */
const untilGone = async (pid: number, ms = 4000): Promise<void> => {
  await vi.waitFor(
    () => {
      if (alive(pid)) {
        throw new Error(`The process ${String(pid)} was not gone in ${String(ms)} ms.`)
      }
    },
    { timeout: ms, interval: 20 },
  )
}

/**
 * The text of a script file whose handler of `time/advance` runs `body`.
 */
// Each wait on the child process ends in less than 1 s; the test timeout is 5000 ms.
const WAIT_LIMIT_MS = 4000

const handlerCode = (body: string): string => `export default { 'time/advance': () => { ${body} } }\n`

const countOf = (state: Readonly<Record<string, unknown>>): FieldValue | undefined =>
  (state.store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

describe('untilGone', () => {
  it('rejects when the process stays', async () => {
    await expect(untilGone(process.pid, 100)).rejects.toThrow('was not gone in 100 ms')
  })
})

describe('the faults of a product construct process', () => {
  const launched: LaunchedConstruct[] = []
  const pids: number[] = []
  let folder = ''

  /**
   * Writes the script `Counter` of the type Counter into a folder of its own. `code` is the text of `Counter.ts`.
   */
  const writeScripts = async (name: string, code: string) => {
    const scripts = join(folder, name)
    await mkdir(scripts, { recursive: true })
    await writeFile(
      join(scripts, 'Counter.script.json'),
      JSON.stringify({ componentType: COUNTER_TYPE, props: { count: COUNT_FIELD } }),
    )
    await writeFile(join(scripts, 'Counter.ts'), code)
    return scripts
  }

  const launch = async (options: ChildProcessLauncherOptions, running = true, onLine?: (line: string) => void) => {
    const construct = await childProcessLauncher(options)(
      { id: 'play', model, running },
      { onProcess: (pid) => pids.push(pid), ...(onLine === undefined ? {} : { onLine }) },
    )
    launched.push(construct)
    return construct
  }

  const expectLaunchError = async (options: ChildProcessLauncherOptions, message: string | RegExp) => {
    await expect(
      childProcessLauncher(options)({ id: 'play', model, running: true }, { onProcess: (pid) => pids.push(pid) }),
    ).rejects.toThrow(message)
    expect(pids.length).toBeGreaterThan(0)
    await untilGone(pids[pids.length - 1])
  }

  afterEach(async () => {
    for (const pid of pids.splice(0)) {
      if (alive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    for (const construct of launched.splice(0)) {
      await construct.close()
    }
    if (folder !== '') {
      await rm(folder, { recursive: true, force: true })
    }
  })

  const setup = async () => {
    folder = await mkdtemp(join(tmpdir(), 'wishem-product-construct-faults-'))
  }

  it('resolves ended with the exit code of a handler that calls process.exit(3)', async () => {
    await setup()
    const productScripts = await writeScripts('exit', handlerCode('process.exit(3)'))
    const construct = await launch({ productScripts, stepMs: 10 })
    expect(await construct.ended).toBe('The process of the construct ended with the exit code 3.')
    await untilGone(construct.pid)
  })

  it('gives stepMs to the hub and to the clock', async () => {
    await setup()
    const construct = await launch({ productScripts: SAMPLE_SCRIPTS, stepMs: 400 })
    await vi.waitFor(
      () => {
        expect(countOf(construct.reader.read())).toBeGreaterThan(0)
      },
      { timeout: WAIT_LIMIT_MS },
    )
    // eslint-disable-next-line wishem/no-fixed-wait -- a window of time in which the test counts the faults
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(Number(countOf(construct.reader.read()))).toBeLessThanOrEqual(6)
  }, 10000)

  it('resolves ended with the signal when the test sends SIGTERM to the child', async () => {
    await setup()
    const construct = await launch({})
    process.kill(construct.pid, 'SIGTERM')
    expect(await construct.ended).toBe('The process of the construct ended with the signal SIGTERM.')
  })

  it(
    'kills a child whose handler does not end, and resolves ended in less than 4 seconds',
    { timeout: 10000 },
    async () => {
      await setup()
      const productScripts = await writeScripts('loop', handlerCode('for (;;) {}'))
      const construct = await launch({ productScripts, stepMs: 10, pingMs: 200, answerMs: 1000 })
      const begin = Date.now()
      expect(await construct.ended).toBe('The construct did not answer in 1 second.')
      // The ping kill takes about 1.2 s after the launch. The default answer limit is 5 s.
      expect(Date.now() - begin).toBeLessThan(4000)
      await untilGone(construct.pid)
    },
  )

  it(
    'rejects a submit of a paused construct whose handler does not end, and the process ends',
    { timeout: 10000 },
    async () => {
      await setup()
      const productScripts = await writeScripts('loop-paused', handlerCode('for (;;) {}'))
      const construct = await launch({ productScripts, pingMs: 60000, answerMs: 1000 }, false)
      await expect(construct.input.submit(timeInputs.advance(50))).rejects.toThrow(
        'The construct did not answer in 1 second.',
      )
      await construct.ended
      await untilGone(construct.pid)
    },
  )

  it('rejects the launch of a module that does not end at its top level, and the process ends', async () => {
    await setup()
    const productScripts = await writeScripts('top-loop', `for (;;) {}\n${handlerCode('return undefined')}`)
    await expectLaunchError({ productScripts, startMs: 1000 }, 'The construct did not start in 1 second.')
  })

  it('rejects the launch of a file that is not correct JavaScript, and the process ends', async () => {
    await setup()
    const productScripts = await writeScripts('broken', 'export default {\n')
    await expectLaunchError({ productScripts }, /Counter\.ts/)
  })

  it('waits the stopMs after close() before it kills a handler that does not end', { timeout: 20000 }, async () => {
    await setup()
    const productScripts = await writeScripts('loop-stop', handlerCode("console.log('looping'); for (;;) {}"))
    const lines: string[] = []
    const construct = await launch({ productScripts, stepMs: 10, pingMs: 60000, stopMs: 4000 }, true, (line) =>
      lines.push(line),
    )
    await vi.waitFor(
      () => {
        expect(lines).toContain('looping')
      },
      { timeout: 10000 },
    )
    const begin = Date.now()
    await construct.close()
    const elapsed = Date.now() - begin
    // The default stopMs is 2 s, so a wait of at least 3.5 s shows that the option applies.
    expect(elapsed).toBeGreaterThanOrEqual(3500)
    expect(elapsed).toBeLessThan(12000)
    await untilGone(construct.pid)
  })

  it('never resolves ended after close()', async () => {
    await setup()
    const construct = await launch({})
    let resolved = false
    void construct.ended.then(() => {
      resolved = true
    })
    await construct.close()
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(resolved).toBe(false)
  })

  it('gives the new handler to the running construct after its reload, and to the next launch at its start', async () => {
    await setup()
    const code = (value: number) => `export default { 'time/advance': () => ({ count: ${String(value)} }) }\n`
    const productScripts = await writeScripts('changing', code(1))
    const first = await launch({ productScripts, stepMs: 5 })
    await vi.waitFor(
      () => {
        expect(countOf(first.reader.read())).toBe(1)
      },
      { timeout: 10000 },
    )
    // One step: a temporary file outside the folder, and a rename.
    await writeFile(join(folder, 'Counter.ts.tmp'), code(2))
    await rename(join(folder, 'Counter.ts.tmp'), join(productScripts, 'Counter.ts'))
    await vi.waitFor(
      () => {
        expect((first.reader.read().update as { version: number }).version).toBe(2)
        expect(countOf(first.reader.read())).toBe(2)
      },
      { timeout: 10000 },
    )
    const second = await launch({ productScripts, stepMs: 5 })
    await vi.waitFor(
      () => {
        expect(countOf(second.reader.read())).toBe(2)
      },
      { timeout: 10000 },
    )
  }, 40000)
})
