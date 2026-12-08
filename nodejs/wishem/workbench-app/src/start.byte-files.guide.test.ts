// @vitest-environment node
// Steps 1 to 6 of the test guide of the change 1271: the byte files through `startWorkbench`, the tool server, a link
// client, and `git`. The workbench starts the script process of the fixture scripts.
// Limits: start 15 s, tool call 5 s, wait for a write job 5 s, git command 10 s, close 10 s, request 5 s.
// The timeout of each test is the sum of the limits of its steps and one close, plus 20 %.
import { execFile, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import type { ImageItem, Model } from '@thrashplay/wishem-core'
import { hubInputs, openLink, webSocketChannel, type RecordedInput, type RemoteLink } from '@thrashplay/wishem-hub'
import { startWorkbench, type Workbench } from '../scripts/start.js'
import { untilGone } from './test/process-gone.js'
import { H1, H2 } from './test/start-bytes-guide.js'

const wishem = join(import.meta.dirname, '..', '..')
const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'image-list')

const START_MS = 15_000
const CALL_MS = 5_000
const WAIT_MS = 5_000
const GIT_MS = 10_000
const CLOSE_MS = 10_000
const REQUEST_MS = 5_000
const HOOK_MS = 30_000

const FIRST = 'a_1fffffff-0000-4000-8000-000000000001'
const STILL = 'c_5fffffff-0000-4000-8000-000000000005'
const STILL_IMAGES = 'fld_c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f'
const SNAP = 'c_6fffffff-0000-4000-8000-000000000006'
const SNAP_IMAGES = 'fld_d4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f7a'

const PIXELS_3 = { palette: { a: '#336699', b: '#cc9933' }, rows: ['ab', 'ba'] }
const PIXELS_4 = { palette: { a: '#993366', b: '#33cc99' }, rows: ['aab', 'baa'] }
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2">\r\n<rect width="2" height="2"/>\r\n</svg>\r\n'
const H5 = `sha256-${createHash('sha256').update(SVG).digest('hex')}`

const ATTRIBUTES = '.gitattributes'
const DISAGREE = 'the bytes do not agree with the hash, so they are ignored'

/**
 * Rejects when the promise does not settle in `ms`.
 */
const within = <T>(promise: Promise<T>, ms: number, what: string) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

/**
 * Runs `git` with no configuration of the machine or of the user. A later `-c` of `args` wins.
 */
const git = (cwd: string, ...args: string[]) =>
  new Promise<void>((resolve, reject) => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
    const config = [
      'user.name=wishem',
      'user.email=wishem@example.invalid',
      'commit.gpgsign=false',
      'init.defaultBranch=main',
      'core.autocrlf=false',
    ].flatMap((setting) => ['-c', setting])
    execFile(
      'git',
      [...config, ...args],
      {
        cwd,
        env: { ...env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
        timeout: GIT_MS,
        killSignal: 'SIGKILL',
      },
      (error) => {
        if (error === null) {
          resolve()
        } else {
          reject(new Error(`git ${args.join(' ')} failed`, { cause: error }))
        }
      },
    )
  })

/**
 * The IDs of the processes that hold `text` in their command line.
 */
const processesOf = (text: string): number[] =>
  spawnSync('pgrep', ['-f', text], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((line) => line !== '')
    .map(Number)

const pngName = (hash: string) => `${hash}.png`

describe('the test guide of the byte files', () => {
  let folder = ''
  const closes: (() => Promise<void>)[] = []
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of [...listeners]) {
      listener()
    }
  }

  const modelOf = (root: string) => join(folder, root, 'model')
  const bytesFolder = (root: string) => join(modelOf(root), 'bytes')
  const stateText = (root: string) => readFileSync(join(modelOf(root), 'state.json'), 'utf8')
  const blobOf = (root: string, hash: string) => join(modelOf(root), '.wishem', 'blobs', hash)
  const byteFile = (root: string, name: string) => readFileSync(join(bytesFolder(root), name))
  /**
   * The names in `bytes/` without `.gitattributes`, sorted.
   */
  const byteNames = (root: string) =>
    readdirSync(bytesFolder(root))
      .filter((name) => name !== ATTRIBUTES)
      .sort()
  const assetsOf = (root: string) => ({
    files: readdirSync(join(modelOf(root), 'assets'))
      .sort()
      .map((name) => [name, readFileSync(join(modelOf(root), 'assets', name), 'base64')]),
    map: readFileSync(join(modelOf(root), 'asset-files.json'), 'utf8'),
  })
  const imagesInFile = (root: string) =>
    (JSON.parse(stateText(root)) as Model).entities
      .flatMap((entity) => entity.components)
      .find((component) => component.id === SNAP)?.fields[SNAP_IMAGES] as ImageItem[]
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-byte-files-guide-'))
    const root = join(folder, 'A')
    cpSync(join(wishem, 'workbench', 'model'), join(root, 'model'), { recursive: true })
    cpSync(join(fixture, 'model'), join(root, 'model'), { recursive: true })
    cpSync(join(wishem, 'sample-product', 'model'), join(root, 'product'), { recursive: true })
    cpSync(join(fixture, 'scripts'), join(root, 'scripts'), { recursive: true })
  })

  // The hook closes each workbench, client, and link. No process of the folder stays.
  afterEach(async () => {
    try {
      for (const close of closes.splice(0).reverse()) {
        await close()
      }
      for (const pid of processesOf(folder)) {
        await untilGone(pid, WAIT_MS)
      }
    } finally {
      listeners.clear()
      rmSync(folder, { recursive: true, force: true })
    }
  }, HOOK_MS)

  /**
   * Resolves when `check` holds: now, after each idle storage, and after each event of a link.
   */
  const eventually = (check: () => boolean, what: string) => {
    let test: () => void = () => undefined
    return within(
      new Promise<void>((resolve) => {
        test = () => {
          let held = false
          try {
            held = check()
          } catch {
            // A file is not there yet.
          }
          if (held) {
            resolve()
          }
        }
        listeners.add(test)
        test()
      }),
      WAIT_MS,
      what,
    ).finally(() => {
      listeners.delete(test)
    })
  }

  /**
   * Starts the workbench with the folders of `root`, with a tool client and a link client.
   */
  const startAll = async (root: string) => {
    const closers: (() => unknown)[] = []
    let closing: Promise<void> | undefined
    const close = () =>
      (closing ??= within(
        (async () => {
          for (const closer of closers.splice(0).reverse()) {
            await closer()
          }
        })(),
        CLOSE_MS,
        'the close of the workbench',
      ))
    closes.push(close)

    const deadline = Date.now() + START_MS
    const inStart = <T>(promise: Promise<T>, what: string) => within(promise, deadline - Date.now(), what)
    const lines: string[] = []
    let jobs = 0
    const starting: Promise<Workbench> = startWorkbench({
      model: modelOf(root),
      product: join(folder, root, 'product'),
      scripts: join(folder, root, 'scripts'),
      viewTypes: false,
      port: 0,
      hubPort: 0,
      log: (line) => {
        lines.push(line)
      },
      onAssetWrite: (store) => {
        if (store === 'store') {
          jobs += 1
        }
      },
      onStorageIdle: notify,
    })
    closers.push(() =>
      starting.then(
        (workbench) => workbench.close(),
        () => undefined,
      ),
    )
    const workbench = await inStart(starting, 'the start of the workbench')
    const session = workbench.tools.openSession(newWishId())
    const client = new Client({ name: 'byte-files-guide', version: '1.0.0' })
    closers.push(() => client.close())
    await inStart(
      client.connect(
        new StreamableHTTPClientTransport(new URL(session.url), {
          requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
        }),
      ),
      'the connect of the client',
    )
    const link: RemoteLink = await inStart(
      webSocketChannel(new WebSocket(workbench.linkUrl)).then((channel) =>
        openLink(channel, [{ id: 'guide', kind: 'input' }]),
      ),
      'the link of the guide',
    )
    closers.push(() => {
      link.close()
    })
    const port = link.ports.guide
    const applied: RecordedInput[] = []
    port.subscribe((event) => {
      if (event.type === 'applied') {
        applied.push(event.input)
      }
      notify()
    })

    const call = async (tool: string, args: Record<string, unknown>) => {
      const result = await within(client.callTool({ name: tool, arguments: args }), CALL_MS, `the call of ${tool}`)
      expect(result.isError, JSON.stringify(result.content)).not.toBe(true)
      return result.structuredContent as Record<string, unknown>
    }
    const putImage = async (image: Record<string, unknown>) =>
      (await call('putImage', { target: 'workbench', ...image })).hash as string
    const setField = (component: string, field: string, value: unknown) =>
      call('setField', { target: 'workbench', component, field, value })
    const submit = (input: Parameters<typeof port.submit>[0]) =>
      within(port.submit(input), CALL_MS, `the submit of ${input.type}`) as Promise<{ ok: boolean }>
    const snapImages = () =>
      (port.read().store as Model).entities
        .flatMap((entity) => entity.components)
        .find((component) => component.id === SNAP)?.fields[SNAP_IMAGES] as ImageItem[]
    const bytesPart = () => Object.keys(port.read().bytes as Record<string, unknown>).sort()

    return {
      workbench,
      lines,
      applied,
      /**
       * True after the first write job of the store `store`.
       */
      wrote: () => jobs > 0,
      putImage,
      setField,
      submit,
      snapImages,
      bytesPart,
      close,
    }
  }

  const stepOne = async () => {
    const before = { state: stateText('A'), assets: assetsOf('A') }
    const started = await startAll('A')
    await eventually(
      () => started.wrote() && same(byteNames('A'), [pngName(H2), pngName(H1)]),
      'the byte files of the first write job',
    )
    return { started, before }
  }

  const stepTwo = async () => {
    const { started } = await stepOne()
    const original = started.snapImages()
    const hash3 = await started.putImage({ pixels: PIXELS_3 })
    const hash4 = await started.putImage({ pixels: PIXELS_4 })
    expect(new Set([H1, H2, hash3, hash4]).size).toBe(4)
    await started.setField(STILL, STILL_IMAGES, hash4)
    await started.setField(SNAP, SNAP_IMAGES, [{ image: hash3, candidate: FIRST, notes: {} }])
    const snapInput = () =>
      started.applied.find(
        (input) => input.type === 'store/set-field' && JSON.stringify(input.payload).includes(SNAP_IMAGES),
      )
    const names = [H2, hash3, hash4].map(pngName).sort()
    await eventually(() => snapInput() !== undefined && same(byteNames('A'), names), 'the byte files of the new values')
    return { started, original, hash3, hash4, seq: snapInput()?.seq ?? 0 }
  }

  const stepThree = async () => {
    const two = await stepTwo()
    const { started, original, hash4, seq } = two
    expect((await started.submit(hubInputs.rewind(seq - 1))).ok).toBe(true)
    const rewound = [H1, H2, hash4].map(pngName).sort()
    await eventually(
      () => same(started.snapImages(), original) && same(byteNames('A'), rewound),
      'the byte files after the rewind',
    )
    expect(await started.putImage({ svg: SVG })).toBe(H5)
    const items = [...original, { image: H5, notes: {} }]
    await started.setField(SNAP, SNAP_IMAGES, items)
    const names = [...rewound, `${H5}.svg`].sort()
    await eventually(
      () => same(imagesInFile('A'), items) && same(byteNames('A'), names),
      'the byte file of the SVG image',
    )
    return { ...two, names }
  }

  const stepFour = async () => {
    const three = await stepThree()
    await three.started.close()
    const source = join(folder, 'A')
    writeFileSync(join(source, '.gitignore'), '.wishem/\nbuild/\nnode_modules/\n')
    await git(source, 'init')
    await git(source, '-c', 'core.autocrlf=true', 'add', '-A')
    await git(source, 'commit', '-m', 'clone')
    await git(folder, '-c', 'core.autocrlf=false', 'clone', 'A', 'B')

    expect(byteFile('A', `${H5}.svg`).toString()).toBe(SVG)
    expect(byteFile('B', `${H5}.svg`).toString()).toBe(SVG)
    expect(readdirSync(bytesFolder('B')).sort()).toEqual([ATTRIBUTES, ...three.names].sort())
    for (const root of ['B', 'B/model', 'B/product']) {
      expect(existsSync(join(folder, root, '.wishem'))).toBe(false)
    }

    const clone = await startAll('B')
    expect(clone.lines.filter((line) => /warning|problem/i.test(line))).toEqual([])
    expect(clone.bytesPart()).toEqual([H1, H2, three.hash4, H5].sort())
    const bytes4 = byteFile('B', pngName(three.hash4))
    const request = async () => {
      const response = await fetch(`${clone.workbench.pageUrl}bytes/${three.hash4}`, {
        signal: AbortSignal.timeout(REQUEST_MS),
      })
      return { status: response.status, body: Buffer.from(await response.arrayBuffer()) }
    }
    const { status, body } = await within(request(), REQUEST_MS, 'the request of the bytes')
    expect(status).toBe(200)
    expect(body.equals(bytes4)).toBe(true)
    expect(readFileSync(blobOf('B', three.hash4)).equals(bytes4)).toBe(true)
    await eventually(clone.wrote, 'the first write job of the clone')
    expect(clone.lines.filter((line) => /warning|problem|byte file/i.test(line))).toEqual([])
    return { ...three, clone }
  }

  const stepFive = async () => {
    const four = await stepFour()
    await four.clone.close()
    const state = stateText('A')
    const files = new Map(four.names.map((name) => [name, byteFile('A', name)]))
    rmSync(bytesFolder('A'), { recursive: true, force: true })

    const again = await startAll('A')
    await eventually(() => again.wrote() && same(byteNames('A'), four.names), 'the byte files of a project of main')
    expect(readdirSync(bytesFolder('A')).sort()).toEqual([ATTRIBUTES, ...four.names].sort())
    expect(byteFile('A', ATTRIBUTES).toString()).toBe('* -text\n')
    for (const [name, bytes] of files) {
      expect(byteFile('A', name).equals(bytes), name).toBe(true)
    }
    expect(again.lines.filter((line) => /byte file|bytes\//.test(line))).toEqual([])
    expect(stateText('A')).toBe(state)
    return { ...four, again }
  }

  it('step 1: the first start writes the byte files', { timeout: 36_000 }, async () => {
    const { started, before } = await stepOne()
    expect(readdirSync(bytesFolder('A')).sort()).toEqual([ATTRIBUTES, pngName(H2), pngName(H1)])
    expect(byteFile('A', ATTRIBUTES).toString()).toBe('* -text\n')
    for (const [hash, asset] of [
      [H1, 'first.png'],
      [H2, 'second.png'],
    ]) {
      expect(byteFile('A', pngName(hash)).equals(readFileSync(join(modelOf('A'), 'assets', asset)))).toBe(true)
    }
    expect(stateText('A')).toBe(before.state)
    expect(assetsOf('A')).toEqual(before.assets)
    expect(existsSync(join(folder, 'A', 'product', 'bytes'))).toBe(false)
    await started.close()
  })

  it('step 2: the byte files follow the values of the entities', { timeout: 66_000 }, async () => {
    const { started, hash3, hash4 } = await stepTwo()
    expect(readdirSync(bytesFolder('A')).sort()).toEqual([ATTRIBUTES, ...[H2, hash3, hash4].map(pngName).sort()])
    for (const hash of [hash3, hash4]) {
      expect(byteFile('A', pngName(hash)).equals(readFileSync(blobOf('A', hash)))).toBe(true)
    }
    expect(existsSync(blobOf('A', H1))).toBe(true)
    await started.close()
  })

  it('step 3: a rewind restores the byte files, and an SVG gets its own file', { timeout: 96_000 }, async () => {
    const { started, original, hash3, names } = await stepThree()
    expect(original.map((item) => item.image)).toEqual([H1, H2])
    expect(names).not.toContain(pngName(hash3))
    expect(byteFile('A', `${H5}.svg`).toString()).toBe(SVG)
    await started.close()
  })

  it('step 4: a clone starts from the byte files', { timeout: 186_000 }, async () => {
    const { clone } = await stepFour()
    await clone.close()
  })

  it('step 5: a project with no bytes folder gets it again', { timeout: 222_000 }, async () => {
    const { again } = await stepFive()
    await again.close()
  })

  it('step 6: a wrong byte file gives a warning and is written again', { timeout: 258_000 }, async () => {
    const { again, hash4 } = await stepFive()
    await again.close()
    const bytes4 = byteFile('A', pngName(hash4))
    writeFileSync(join(bytesFolder('A'), pngName(hash4)), readFileSync(join(modelOf('A'), 'assets', 'first.png')))

    const last = await startAll('A')
    const warnings = last.lines.filter((line) => line.includes('wishem: warning'))
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain(`bytes/${pngName(hash4)}`)
    expect(warnings[0]).toContain(DISAGREE)
    expect(last.bytesPart()).toContain(hash4)
    await eventually(
      () => last.wrote() && byteFile('A', pngName(hash4)).equals(bytes4),
      'the byte file after the first write job',
    )
    await last.close()
  })
})
