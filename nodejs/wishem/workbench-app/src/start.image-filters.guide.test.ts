// @vitest-environment node
/**
 * Runs steps 3 to 9 of the test guide of the change 975-each-image-cache at the data level: real processes, through
 * the link. The clicks of the guide are link inputs. The key goes into the secret store file. The scripts `Snap`,
 * `Fill`, and `Best` are the `ts` blocks of the topic `image-filters`. The restart is a SIGINT to the process group.
 * Limits: the service start 5 s (expected under 1 s), the write of the key 3 s (under 1 s), 2 starts of 30 s (1 s),
 * 6 inputs of 3 s (under 1 s), 5 waits for the task lines of 15 s (1 s), 6 waits for the state of 3 s (under 1 s),
 * the client run 30 s (1 s), and 1 stop 15 s (1 s). The sum is 224 s; the test timeout is 260 s.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { GUIDE_FOLDER } from '@thrashplay/wishem-agent'
import { storeInputs, type Model } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, FAKE_PNG_HASHES, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { createSecretStore } from '@thrashplay/wishem-host-nodejs/secret-store'
import { connectLink, REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import type { Input, Port } from '@thrashplay/wishem-hub'
import type { ImageListItem } from '@thrashplay/wishem-scripts'
import type { TasksPart } from '@thrashplay/wishem-update'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'image-filters')
const start = join(import.meta.dirname, '..', 'scripts', 'start.ts')
const linkRewind = join(import.meta.dirname, '..', 'scripts', 'link-rewind.ts')

const KEY = 'fake-key-5f2c'
const componentOf = (n: number) => `c_97500000-0000-4000-8000-00000000000${String(n)}`
const fieldOf = (type: number, field: number) => `fld_975${String(type)}0000-0000-4000-8000-00000000000${String(field)}`
const SOURCE = componentOf(1)
const SNAP = componentOf(2)
const FILL = componentOf(3)
const BEST = componentOf(4)
const SPRITE = componentOf(5)
const SOURCE_SERVICE = fieldOf(1, 1)
const SNAP_PALETTE = fieldOf(2, 2)
const FILL_MIN = fieldOf(3, 2)
const BEST_IMAGES = fieldOf(4, 1)
const SPRITE_IMAGE = fieldOf(5, 1)
const [H0, H1] = FAKE_PNG_HASHES

const NO_IMAGE = 'No image to select: the list has no image that is not dropped.'
const DROPPED = 'fill 25 % is below 60 %'

const SERVICE_MS = 5000
const KEY_MS = 3000
const START_MS = 30_000
const INPUT_MS = 3000
const LINES_MS = 15_000
const STATE_MS = 3000
const CLIENT_MS = 30_000
const STOP_MS = 15_000
const TEST_MS = 260_000

const within = <T>(promise: Promise<T>, what: string, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/**
 * Resolves when `check` holds for the state of the port: now, and after each event.
 */
const stateWhen = (port: Port, check: () => boolean, what: string) => {
  let off: () => void = () => undefined
  return within(
    new Promise<void>((resolve) => {
      if (check()) {
        resolve()
        return
      }
      off = port.subscribe(() => {
        if (check()) {
          resolve()
        }
      })
    }),
    what,
    STATE_MS,
  ).finally(() => {
    off()
  })
}

const entryOf = (port: Port, component: string) => (port.read().tasks as Partial<TasksPart>)[component]
const fieldsOf = (port: Port, component: string) =>
  (port.read().store as Model).entities.flatMap((entity) => entity.components).find((item) => item.id === component)
    ?.fields ?? {}
const bestItems = (port: Port) => (fieldsOf(port, BEST)[BEST_IMAGES] ?? []) as readonly ImageListItem[]
const spriteImage = (port: Port) => fieldsOf(port, SPRITE)[SPRITE_IMAGE]

const submit = async (port: Port, input: Input) => {
  const result = await within(port.submit(input), `the input ${input.type}`, INPUT_MS)
  expect(result).toMatchObject({ ok: true })
}
const setField = (port: Port, component: string, field: string, value: string | number) =>
  submit(port, storeInputs().setField({ component, field, value }))
const generate = (port: Port) => submit(port, { type: 'update/send', payload: { component: SOURCE, name: 'generate' } })

const line = (event: string, component: string, end: string) => `wishem: the task ${event} of ${component} ${end}`
const ran = (component: string, run: number, cached: number) =>
  line('changed', component, `ended (eachImage: ${String(run)} run, ${String(cached)} from the cache)`)
const SOURCE_ENDED = line('generate', SOURCE, 'ended')
const BEST_ENDED = line('changed', BEST, 'ended')
const BEST_FAILED = line('changed', BEST, `failed: ${NO_IMAGE}`)

const linesOf = (text: string, pattern: RegExp) => text.split('\n').filter((item) => pattern.test(item))
const endedLines = (text: string) => linesOf(text, /^wishem: the task \S+ of \S+ (ended|failed)/)
const startedLines = (text: string) => linesOf(text, /^wishem: the task \S+ of \S+ started$/)

/**
 * Writes the project: the fixture, the `ts` blocks of the topic, and a copy of the real `fast-png`.
 */
const writeProject = (project: string) => {
  cpSync(fixture, project, { recursive: true })
  const guide = readFileSync(join(GUIDE_FOLDER, 'image-filters.md'), 'utf8')
  const blocks = [...guide.matchAll(/^```ts\n\/\/ fixture package\n([\s\S]*?)^```$/gm)].map((match) => match[1])
  expect(blocks).toHaveLength(4)
  ;['Snap', 'Fill', 'Best'].forEach((name, index) => {
    writeFileSync(join(project, 'workbench', 'scripts', `${name}.ts`), blocks[index])
  })
  // The package exports no `package.json`, so the folder comes from the entry `lib/index.js`.
  const real = dirname(dirname(createRequire(import.meta.url).resolve('fast-png')))
  const modules = (name: string) => join(project, 'node_modules', '.pnpm', `${name}@1.0.0`, 'node_modules')
  for (const name of ['fast-png', 'fflate', 'iobuffer']) {
    const copy = join(modules(name), name)
    cpSync(realpathSync(join(dirname(real), name)), copy, { recursive: true })
    const link =
      name === 'fast-png' ? join(project, 'workbench', 'node_modules', name) : join(modules('fast-png'), name)
    mkdirSync(dirname(link), { recursive: true })
    symlinkSync(copy, link, 'dir')
  }
}

interface Run {
  child: ChildProcess
  /**
   * The text of the output until now.
   */
  output: () => string
  exit: Promise<number | null>
  hub: Port
  linkUrl: string
}

describe('the test guide: a chain of image filters', () => {
  let folder = ''
  let service: FakeImageService | undefined
  const children: ChildProcess[] = []
  const closers: (() => void)[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-image-filters-'))
  })

  afterEach(async () => {
    closers.splice(0).forEach((close) => {
      close()
    })
    children.splice(0).forEach((child) => {
      try {
        process.kill(-(child.pid as number), 'SIGKILL')
      } catch {
        // The group is gone.
      }
    })
    try {
      await within(service?.close() ?? Promise.resolve(), 'the stop of the service', STOP_MS)
    } finally {
      service = undefined
      rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    }
  }, 30_000)

  const secretsFile = () => join(folder, 'store', 'secrets.json')
  const workbenchFolder = (name: string) => join(folder, 'project', 'workbench', name)

  const launch = async (): Promise<Run> => {
    const child = spawn(
      'node',
      [
        start,
        ...['--model', workbenchFolder('model'), '--scripts', workbenchFolder('scripts')],
        ...['--views', workbenchFolder('views'), '--port', '0', '--hub-port', '0'],
      ],
      {
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
        env: { ...process.env, WISHEM_SECRETS_FILE: secretsFile() },
      },
    )
    children.push(child)
    let text = ''
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    const linkUrl = await new Promise<string>((resolve, reject) => {
      const onData = (chunk: Buffer) => {
        text += chunk.toString()
        const link = /^wishem: link at (\S+)$/m.exec(text)
        if (link !== null && /^wishem: workbench at \S+$/m.test(text)) {
          resolve(link[1])
        }
      }
      child.stdout.on('data', onData)
      child.stderr.on('data', onData)
      void exit.then(() => {
        reject(new Error(`the workbench ended:\n${text}`))
      })
    })
    const hub = await new Promise<Port>((resolve) => {
      const client = connectLink({
        url: linkUrl,
        createSocket: (address) => new WebSocket(address),
        // The ID form of the page: a person, so the send starts a task of a script with a secret.
        subsystems: [{ prefix: 'page', suffix: '-input', kind: 'input' }],
        onLink: ([port]) => {
          resolve(port)
        },
      })
      closers.push(() => {
        client.close()
      })
    })
    return { child, output: () => text, exit, hub, linkUrl }
  }

  const launchWithin = () => within(launch(), 'the start of the workbench', START_MS)

  const stop = async (run: Run) => {
    closers.splice(0).forEach((close) => {
      close()
    })
    process.kill(-(run.child.pid as number), 'SIGINT')
    expect(await within(run.exit, 'the stop of the workbench', STOP_MS)).toBe(0)
  }

  /**
   * Waits for the line `last` after the position `from`, and gives the output after that position.
   */
  const outputUntil = (run: Run, from: number, last: string) => {
    let off: () => void = () => undefined
    return within(
      new Promise<string>((resolve) => {
        const check = () => {
          const text = run.output().slice(from)
          if (text.includes(`${last}\n`)) {
            resolve(text)
          }
        }
        run.child.stdout?.on('data', check)
        run.child.stderr?.on('data', check)
        off = () => {
          run.child.stdout?.off('data', check)
          run.child.stderr?.off('data', check)
        }
        check()
      }),
      `the line "${last}"`,
      LINES_MS,
    )
      .catch((error: unknown) => {
        throw new Error(`${String(error)}\n${run.output().slice(from)}`)
      })
      .finally(() => {
        off()
      })
  }

  /**
   * Runs the link client for `Snap` and gives its exit code and its lines.
   */
  const rewindClient = (linkUrl: string) => {
    const child = spawn('node', [linkRewind, '--url', linkUrl, '--component', SNAP], {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    })
    children.push(child)
    let text = ''
    const onData = (chunk: Buffer) => {
      text += chunk.toString()
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    const done = new Promise<{ code: number | null; lines: string[] }>((resolve) => {
      child.once('close', (code) => {
        resolve({ code, lines: text.split('\n').filter((item) => item !== '') })
      })
    })
    return within(done, 'the link client', CLIENT_MS)
  }

  it('does each step with its result', { timeout: TEST_MS }, async () => {
    writeProject(join(folder, 'project'))
    const fake = await within(
      startFakeImageService({ key: KEY, images: 'sequence' }),
      'the start of the service',
      SERVICE_MS,
    )
    service = fake
    await within(createSecretStore({ file: secretsFile() }).set('fake-image', KEY), 'the write of the key', KEY_MS)

    // Step 3: a start with no failed load.
    const first = await launchWithin()
    expect(first.output()).not.toMatch(/failed|cannot|refused|wishem: warning|wishem: error/)
    await setField(first.hub, SOURCE, SOURCE_SERVICE, `${fake.url}${FAKE_IMAGE_PATH}`)

    // Step 4: 2 images go through the chain.
    let from = first.output().length
    await generate(first.hub)
    let text = await outputUntil(first, from, BEST_ENDED)
    expect(endedLines(text)).toEqual([SOURCE_ENDED, ran(SNAP, 2, 0), ran(FILL, 2, 0), BEST_ENDED])
    await stateWhen(first.hub, () => spriteImage(first.hub) === H0, 'the image of the first round')
    expect(bestItems(first.hub)).toEqual([
      { image: H0, notes: { snapped: 0, fill: 25 } },
      { image: H1, notes: { snapped: 0, fill: 25 } },
    ])
    expect(fake.requests()).toHaveLength(2)

    // Step 5: 2 more images. The first 2 come from the cache.
    from = first.output().length
    await generate(first.hub)
    text = await outputUntil(first, from, BEST_ENDED)
    expect(endedLines(text)).toEqual([SOURCE_ENDED, ran(SNAP, 2, 2), ran(FILL, 2, 2), BEST_ENDED])
    await stateWhen(
      first.hub,
      () => bestItems(first.hub).length === 4 && entryOf(first.hub, BEST)?.status === 'idle',
      'the images of the second round',
    )
    expect(bestItems(first.hub).map((item) => item.notes.snapped)).toEqual([0, 0, 256, 256])
    expect(spriteImage(first.hub)).toBe(H0)
    expect(fake.requests()).toHaveLength(4)

    // Step 6: a new palette runs `Snap` again, and no request.
    from = first.output().length
    await setField(first.hub, SNAP, SNAP_PALETTE, '#ef4444 #22c55e')
    text = await outputUntil(first, from, BEST_ENDED)
    expect(endedLines(text)).toEqual([ran(SNAP, 4, 0), ran(FILL, 2, 2), BEST_ENDED])
    await stateWhen(first.hub, () => spriteImage(first.hub) === H1, 'the image of the new palette')
    expect(bestItems(first.hub).map((item) => item.notes.snapped)).toEqual([256, 0, 0, 256])
    expect(fake.requests()).toHaveLength(4)

    // Step 7: a rewind and a replay run no task.
    const beforeRewind = first.output().length
    let rewinds = 0
    const offRewinds = first.hub.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === REWIND_INPUT_TYPE) {
        rewinds += 1
      }
    })
    const client = await rewindClient(first.linkUrl)
    expect(client.code).toBe(0)
    expect(client.lines).toEqual([
      expect.stringMatching(/^rewound to \d+ \(input \d+\)$/),
      expect.stringContaining(`"${SNAP_PALETTE}":"#3b82f6 #ef4444"`),
      expect.stringMatching(/^task: /),
      expect.stringMatching(/^replayed to \d+ \(input \d+\)$/),
      expect.stringContaining(`"${SNAP_PALETTE}":"#ef4444 #22c55e"`),
      expect.stringMatching(/^task: /),
    ])
    await stateWhen(first.hub, () => rewinds === 2, 'the two rewinds at the page')
    offRewinds()
    expect(spriteImage(first.hub)).toBe(H1)
    expect(fake.requests()).toHaveLength(4)

    // Step 8: each image is dropped, and the select step fails.
    from = first.output().length
    await setField(first.hub, FILL, FILL_MIN, 0.6)
    text = await outputUntil(first, from, BEST_FAILED)
    expect(endedLines(text)).toEqual([ran(FILL, 4, 0), BEST_FAILED])
    expect(startedLines(first.output().slice(beforeRewind))).toEqual([
      line('changed', FILL, 'started'),
      line('changed', BEST, 'started'),
    ])
    await stateWhen(first.hub, () => entryOf(first.hub, BEST)?.status === 'failed', 'the failed select')
    expect(entryOf(first.hub, BEST)?.error).toBe(NO_IMAGE)
    expect(bestItems(first.hub).map((item) => item.notes.dropped)).toEqual([DROPPED, DROPPED, DROPPED, DROPPED])
    expect(spriteImage(first.hub)).toBe(H1)

    // Step 9: a restart runs no task, and the new task process has an empty cache.
    await stop(first)
    const second = await launchWithin()
    expect(spriteImage(second.hub)).toBe(H1)
    await setField(second.hub, FILL, FILL_MIN, 0.2)
    text = await outputUntil(second, 0, BEST_ENDED)
    expect(endedLines(text)).toEqual([ran(FILL, 4, 0), BEST_ENDED])
    expect(startedLines(text)).toEqual([line('changed', FILL, 'started'), line('changed', BEST, 'started')])
    await stateWhen(
      second.hub,
      () => entryOf(second.hub, BEST)?.status === 'idle' && !bestItems(second.hub).some((item) => item.notes.dropped),
      'the select after the restart',
    )
    expect(spriteImage(second.hub)).toBe(H1)
    expect(fake.requests()).toHaveLength(4)
    expect(fake.requests().map((request) => request.auth)).toEqual(['ok', 'ok', 'ok', 'ok'])
    expect(`${first.output()}${second.output()}`).not.toContain(KEY)
  })
})
