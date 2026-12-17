// Steps 4 to 9, 13, and 14 of the test guide of the change 544-distribute-workbench, and step 11 of the change 1014-check-script-view, with the installed workbench.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { chmod, cp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { pathToFileURL } from 'node:url'
import {
  cleanup,
  launcherEnv,
  PACKAGE,
  REPO,
  run,
  start,
  tempFolder,
  textWhenThere,
  waitFor,
  waitForAsync,
  within,
  writeArchive,
} from './support.ts'
import type { Proc } from './support.ts'

// Measured: the install 40 s in CI, the start of the workbench 2 s, the crawl 1 s.
const INSTALL_MS = 120_000
const COMMAND_MS = 15_000
const START_MS = 30_000
const CRAWL_MS = 30_000
const STOP_MS = 20_000
// Measured: the whole step 11, with the process start and the five checks, 1.1 s locally.
const CHECK_MS = 30_000
const POLL_MS = 15_000
// Measured: the save of an asset file to the new hash in the part, less than 0.1 s.
const BYTES_MS = 30_000
// Measured: a request for bytes, less than 0.1 s.
const BYTES_REQUEST_MS = 5_000
// Measured: each step of the rewind of a view of the installed workbench, less than 0.5 s.
const VIEW_MS = 6_000
// The result of a tool call of the fake agent: 1 s measured locally, more than 10 s on a slow runner (not measured); 40 s is 4 times the old limit.
const AGENT_WRITE_MS = 40_000
// Measured: the open of a link, less than 0.2 s.
const LINK_MS = 5_000
// Step 12 waits: 2 starts 15 s, 2 links 5 s, 4 part waits 6 s, mark, rewind, and file 6 s each, 2 stops 2 x (6 s + 6 s): sum 106 s, less than 140 s.
const STEP_START_MS = 15_000
// The list `/@wishem/workbench-views.json` after the write of the view, 0.5 s in the unit test of the start.
const LIST_MS = 10_000
// Step 15: the line of the prop map after the write of the sidecar, 0.5 s in the unit test of the start.
const PROP_MAP_MS = 10_000
const FAKE = join(REPO, 'nodejs', 'wishem', 'agent', 'tests', 'fake-claude.mjs')
// The component type of the app bar of the workbench model.
const APP_BAR_TYPE = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const NOTE_CODE =
  "import type { Props } from './Note.view.gen.js'\n\nconst Note = ({ title }: Props) => <p>{title}</p>\n\nexport default Note\n"

const SAMPLE = join(REPO, 'nodejs', 'wishem', 'sample-product')
const WORKBENCH_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'
const TITLE_FIELD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const SAMPLE_ENTITY = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const IMAGE_TYPE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2'
const POSITION_TYPE = 'ct_5994c154-8574-4b2e-a8ce-732c5d4c3159'
const IMAGE_BYTES = 'fld_88820135-b958-4773-8066-73a2691fafa5'
const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const ASSET_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
// The PNG files RING and RING2 of the design of the change 896, with their hashes.
const RING = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC'
const RING2 = 'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg=='
const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'

interface Port {
  read(): Record<string, unknown>
  submit(input: unknown): Promise<{ ok: boolean }>
  subscribe(listener: () => void): () => void
}
interface Link {
  ports: Record<string, Port>
  close(): void
}
interface Hub {
  hubInputs: { rewind(seq: number): unknown }
  openLink(channel: unknown, ports: { id: string; kind: string }[]): Promise<Link>
  webSocketChannel(socket: WebSocket): Promise<unknown>
}

const COUNT = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const COUNT_DEFINITION = { id: COUNT, label: 'Count', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] }
const COLOR_DEFINITION = { id: COLOR, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] }

interface Problem {
  file: string
  line?: number
  code?: string
}
interface Checker {
  checkCode(
    kind: 'script' | 'view',
    name: string,
    code: string,
    sidecar: string,
    definitions: object[],
    files: { folder: string; importRoot?: string },
  ): Promise<{ problems: Problem[] }>
  close(): Promise<void>
}

const readJsonFolder = async (folder: string): Promise<object[]> =>
  Promise.all(
    (await readdir(folder))
      .sort()
      .map(async (name) => JSON.parse(await readFile(join(folder, name), 'utf8')) as object),
  )

let root = ''
let wishem = ''
let work = ''
let project = ''
let marker = ''
let hub: Hub
let storeInputs: (store?: string) => { setField(input: object): unknown }
let constructInputs: { start(id: string): unknown }
let agentInputs: { wish(input: { wish: string; text: string }): unknown }
let newWishId: () => string
let bin = ''
const sockets: WebSocket[] = []

const setup = async (t: Pick<TestContext, 'diagnostic'>) => {
  const out = await tempFolder()
  const prefix = await tempFolder()
  work = await tempFolder()
  project = join(work, 'my-game')
  root = join(prefix, 'lib', 'node_modules', '@thrashplay', 'wishem')
  wishem = join(prefix, 'bin', 'wishem')
  const written = await writeArchive(t, 'the writer', ['--version', '0.1.0-test', '--out', out])
  assert.equal(written.code, 0, written.lines.join('\n'))
  const installStarted = Date.now()
  const install = await run(
    'the install',
    'npm',
    ['install', '--global', '--prefix', prefix, join(out, 'wishem-workbench-0.1.0-test.tgz')],
    INSTALL_MS,
    out,
  )
  assert.equal(install.code, 0, install.lines.join('\n'))
  t.diagnostic(`the install: ${String(Date.now() - installStarted)} ms (limit ${String(INSTALL_MS)} ms)`)
  marker = join(out, 'installed')
  await writeFile(marker, '')
  const packages = join(root, 'node_modules', '@thrashplay')
  const load = (name: string) =>
    import(pathToFileURL(join(packages, name, 'dist', 'index.js')).href) as Promise<unknown>
  hub = (await load('wishem-hub')) as Hub
  storeInputs = ((await load('wishem-core')) as { storeInputs: typeof storeInputs }).storeInputs
  constructInputs = ((await load('wishem-construct-manager')) as { constructInputs: typeof constructInputs })
    .constructInputs
  const agent = (await load('wishem-agent')) as { agentInputs: typeof agentInputs; newWishId: typeof newWishId }
  agentInputs = agent.agentInputs
  newWishId = agent.newWishId
  // A `claude` command that is the fake of the agent.
  bin = join(work, 'bin')
  await mkdir(bin, { recursive: true })
  await writeFile(join(bin, 'claude'), `#!/bin/sh\nexec '${process.execPath}' '${FAKE}' "$@"\n`)
  await chmod(join(bin, 'claude'), 0o755)
}

const teardown = async () => {
  for (const socket of sockets) {
    socket.close()
  }
  await cleanup()
}

let linkCount = 0
const connect = async (address: string): Promise<Link> => {
  const socket = new WebSocket(address)
  sockets.push(socket)
  linkCount += 1
  return within(
    'the link',
    hub
      .webSocketChannel(socket)
      .then((channel) => hub.openLink(channel, [{ id: `guide-${String(linkCount)}`, kind: 'input' }])),
    LINK_MS,
  )
}

/**
 * The link client of an address: the first port of the link.
 */
const port = (link: Link): Port => Object.values(link.ports)[0]

const definitionIds = (reader: Port) =>
  (reader.read().product as { definitions: { id: string }[] }).definitions.map((definition) => definition.id)

/**
 * Resolves when `check` is true: now, and after each event of the port. Fails after `ms`.
 */
const partWhen = (reader: Port, check: () => boolean, what: string, ms: number) =>
  new Promise<void>((resolve, reject) => {
    if (check()) {
      resolve()
      return
    }
    const timer = setTimeout(() => {
      off()
      reject(new Error(`timeout: ${what}`))
    }, ms)
    const off = reader.subscribe(() => {
      if (check()) {
        clearTimeout(timer)
        off()
        resolve()
      }
    })
  })

/**
 * The line of the workbench script process, with its process ID.
 */
const PROCESS_LINE = /^wishem: workbench scripts run in the process \d+$/

const lineWith = (proc: Proc, prefix: string) => () => proc.lines.find((line) => line.startsWith(prefix))

const groupGone = (pid: number) => () => {
  try {
    process.kill(-pid, 0)
    return undefined
  } catch {
    return true
  }
}

const startWorkbench = (cwd: string, env?: Record<string, string>) =>
  start(wishem, ['workbench', '--port', '0', '--hub-port', '0'], cwd, { ...launcherEnv(), ...env })

const stop = async (proc: Proc, ms = STOP_MS) => {
  const pid = proc.child.pid
  assert.ok(pid !== undefined)
  proc.kill('SIGTERM')
  assert.equal(await within('the stop', proc.exit, ms), 0, proc.lines.join('\n'))
  await waitFor('no process left', groupGone(pid), ms)
}

const addressesOf = async (proc: Proc, ms = START_MS) => {
  const found = await waitFor('the page line', lineWith(proc, 'wishem: workbench at '), ms).catch((error: unknown) => {
    throw new Error(`${String(error)}\n${proc.lines.join('\n')}`)
  })
  const page = found.slice('wishem: workbench at '.length)
  return { page, ws: page.replace('http:', 'ws:') }
}

/**
 * Gets a URL and gives the status and the text.
 */
const get = async (url: string) => {
  const response = await fetch(url)
  return { status: response.status, text: await response.text() }
}

// A module of a page: a path with a file extension, or a path of Vite with `/@`.
const MODULE = /^(?:[./].*\.(?:[cm]?[jt]sx?|css|json)(?:\?.*)?|\/@.*)$/
// A block comment of a bundled dependency can name a file in a JSDoc `@import`.
const COMMENT = /\/\*[\s\S]*?\*\//g
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*|\bimport\s+)["']([^"']+)["']/g

/**
 * Gets the page and each module that it imports, through the page server.
 */
const crawl = async (page: string) => {
  const html = await get(page)
  assert.equal(html.status, 200)
  const seen = new Map<string, number>()
  const queue = [...html.text.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((match) => new URL(match[1], page).href)
  const texts = new Map<string, string>()
  while (queue.length > 0) {
    const url = queue.shift() as string
    if (seen.has(url)) {
      continue
    }
    const answer = await get(url)
    seen.set(url, answer.status)
    texts.set(url, answer.text)
    if (answer.status !== 200 || /\.(?:css|svg|png|woff2?)(?:\?|$)/.test(url)) {
      continue
    }
    for (const match of answer.text.replace(COMMENT, '').matchAll(IMPORT)) {
      const specifier = match[1]
      if (MODULE.test(specifier)) {
        queue.push(new URL(specifier, url).href)
      }
    }
  }
  return { seen, texts }
}

await test('the project of the installed workbench', async (t) => {
  t.after(teardown)
  await setup(t)

  await t.test(
    'step 4: wishem new makes the project, and refuses a folder that is not empty',
    { timeout: 75_000 },
    async () => {
      const none = await run('wishem new', wishem, ['new'], COMMAND_MS, work)
      assert.equal(none.code, 2)
      assert.equal(none.lines.length, 7)

      const made = await run('wishem new my-game', wishem, ['new', 'my-game'], COMMAND_MS, work)
      assert.equal(made.code, 0, made.lines.join('\n'))
      assert.deepEqual(made.lines, [
        `wishem: project at ${project}`,
        'wishem: start the workbench with: cd my-game && wishem workbench',
      ])
      for (const path of [
        'README.txt',
        '.gitignore',
        'pnpm-workspace.yaml',
        'workbench/package.json',
        'product/package.json',
        'workbench/model/state.json',
        'product/model/definitions',
        'product/model/state.json',
        'product/views/react',
        'product/scripts',
      ]) {
        assert.ok(existsSync(join(project, path)), `${path} is not in the project`)
      }
      assert.equal(existsSync(join(project, 'package.json')), false)
      assert.match(await readFile(join(project, '.gitignore'), 'utf8'), /^node_modules\/$/m)
      const readme = await readFile(join(project, 'README.txt'), 'utf8')
      assert.match(readme, new RegExp(`cd ${project}\\n {2}wishem workbench`))

      const again = await run('wishem new my-game', wishem, ['new', 'my-game'], COMMAND_MS, work)
      assert.equal(again.code, 1)
      assert.deepEqual(again.lines, [`wishem: ${project} exists and is not empty`])
      assert.equal(await readFile(join(project, 'README.txt'), 'utf8'), readme)

      const file = join(work, 'a-file')
      await writeFile(file, 'keep')
      const onFile = await run('wishem new a-file', wishem, ['new', 'a-file'], COMMAND_MS, work)
      assert.equal(onFile.code, 1)
      assert.deepEqual(onFile.lines, [`wishem: ${file} is not a folder, or a part of its path is a file`])
      assert.equal(await readFile(file, 'utf8'), 'keep')
    },
  )

  await t.test(
    'step 11: the installed agent package checks the views and the scripts of the project',
    { timeout: 240_000 },
    async () => {
      const agent = (await import(
        pathToFileURL(join(root, 'node_modules', '@thrashplay', 'wishem-agent', 'dist', 'index.js')).href
      )) as { createCodeChecker(options: object): Checker }
      const pids = new Set<number>()
      const exits = new Map<number, Promise<void>>()
      const exitWaiters = new Map<number, () => void>()
      const checker = agent.createCodeChecker({
        timeoutMs: CHECK_MS,
        onStarted: (pid: number) => {
          pids.add(pid)
          exits.set(
            pid,
            new Promise<void>((resolve) => {
              exitWaiters.set(pid, resolve)
            }),
          )
        },
        onExit: (pid: number) => exitWaiters.get(pid)?.(),
      })
      const views = join(project, 'product', 'views', 'react')
      const scripts = join(project, 'product', 'scripts')
      const helper = join(scripts, 'shade.ts')
      try {
        assert.equal(existsSync(join(project, 'node_modules')), false)
        const viewCode = (body: string) =>
          "import { useState } from 'react'\n" +
          "import type { ViewTools } from '@thrashplay/wishem-renderer-react'\n" +
          "import type { Values } from './Count.view.gen.ts'\n" +
          `interface P { count: number | undefined; wishem: ViewTools<Values> }\n${body}\nexport default V\n`
        const goodView = viewCode('const V = ({ count }: P) => { const [n] = useState(count ?? 0); return <p>{n}</p> }')
        const wrongView = viewCode('const V = ({ count }: P) => { const label: string = count; return <p>{label}</p> }')
        const viewSidecar = JSON.stringify({ kind: 'react', componentType: COUNT, props: { count: COUNT_FIELD } })
        const checkView = (code: string) =>
          checker.checkCode('view', 'Count', code, viewSidecar, [COUNT_DEFINITION], { folder: views })
        const good = await within('the good view', checkView(goodView), CHECK_MS)
        assert.deepEqual(good.problems, [])
        const wrong = await within('the wrong view', checkView(wrongView), CHECK_MS)
        assert.equal(wrong.problems[0]?.file, 'Count.tsx')
        assert.ok(wrong.problems[0]?.line !== undefined)
        assert.equal(wrong.problems[0]?.code, 'TS2322')

        await writeFile(helper, 'export const shade = (value: string): string => `${value}!`\n')
        const head = "import type { Handlers } from './Color.script.gen.ts'\nimport { shade } from './shade.ts'\n"
        const scriptSidecar = JSON.stringify({ componentType: COLOR, props: { color: COLOR_FIELD } })
        const checkScript = (handler: string) =>
          checker.checkCode(
            'script',
            'Color',
            `${head}export default { 'time/advance': () => ({ color: ${handler} }) } satisfies Handlers\n`,
            scriptSidecar,
            [COLOR_DEFINITION],
            { folder: scripts },
          )
        const goodScript = await within('the good script', checkScript("shade('#fff')"), CHECK_MS)
        assert.deepEqual(goodScript.problems, [])
        const wrongScript = await within('the wrong script', checkScript('1'), CHECK_MS)
        assert.equal(wrongScript.problems[0]?.code, 'TS2322')
        assert.equal(wrongScript.problems[0]?.file, 'Color.ts')

        const appBar = join(root, 'node_modules', '@thrashplay', 'wishem-workbench-app', 'src')
        const appBarFolder = join(appBar, 'views')
        const appBarSidecar = await readFile(join(appBarFolder, 'AppBar.view.json'), 'utf8')
        const definitions = await readJsonFolder(
          join(root, 'node_modules', '@thrashplay', 'wishem-workbench', 'model', 'definitions'),
        )
        const appBarCheck = await within(
          'the AppBar view',
          checker.checkCode(
            'view',
            'AppBar',
            await readFile(join(appBarFolder, 'AppBar.tsx'), 'utf8'),
            appBarSidecar,
            definitions,
            { folder: appBarFolder, importRoot: appBar },
          ),
          CHECK_MS,
        )
        assert.deepEqual(appBarCheck.problems, [])
        assert.equal(pids.size, 1)
      } finally {
        await within('the close of the checker', checker.close(), STOP_MS)
        await rm(helper, { force: true })
      }
      for (const pid of pids) {
        await within(`the exit of the process ${String(pid)}`, exits.get(pid) as Promise<void>, STOP_MS)
        assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' })
      }
    },
  )

  await t.test(
    'steps 5 to 9: the workbench of the project, its page, the title, the restart, and the product',
    { timeout: 340_000 },
    async (sub) => {
      // Step 5: the start and its lines.
      const record = join(work, 'fake-record.json')
      await writeFile(
        join(work, 'fake.json'),
        JSON.stringify({
          fixture: 'success',
          record,
          calls: [
            {
              tool: 'writeView',
              arguments: {
                target: 'workbench',
                name: 'Note',
                code: NOTE_CODE,
                sidecar: { kind: 'react', componentType: APP_BAR_TYPE, props: { title: TITLE_FIELD } },
              },
            },
          ],
        }),
      )
      const first = startWorkbench(project, {
        PATH: `${bin}:${process.env.PATH ?? ''}`,
        WISHEM_FAKE_CLAUDE: join(work, 'fake.json'),
      })
      sub.after(() => {
        first.kill('SIGKILL')
      })
      const { page, ws } = await addressesOf(first)
      const expected = [
        'wishem: install the packages with pnpm 11.25.0',
        'wishem: the packages are installed',
        `wishem: model ${join(project, 'workbench', 'model')}`,
        `wishem: scripts ${join(project, 'workbench', 'scripts')}`,
        `wishem: workbench views ${join(project, 'workbench', 'views', 'react')}`,
        `wishem: product ${join(project, 'product', 'model')}`,
        `wishem: product scripts ${join(project, 'product', 'scripts')}`,
        `wishem: product views ${join(project, 'product', 'views', 'react')}`,
        `wishem: product tests ${join(project, 'product', 'tests')}`,
        'wishem: product: 2 component types, 0 entities',
      ]
      const head = first.lines.slice(0, 11)
      assert.equal(head.filter((line) => PROCESS_LINE.test(line)).length, 1)
      assert.deepEqual(
        head.filter((line) => !PROCESS_LINE.test(line)),
        expected,
      )
      assert.match(
        first.lines.find((line) => line.startsWith('wishem: link at ')) ?? '',
        /^wishem: link at ws:\/\/127\.0\.0\.1:\d+\/link$/,
      )

      // The tool server of the installed workbench: the guide and the prompt are installed, and the endpoint wants a token.
      const agentFolder = join(root, 'node_modules', '@thrashplay', 'wishem-agent')
      assert.ok(existsSync(join(agentFolder, 'guide', 'script-api.md')))
      assert.ok(existsSync(join(agentFolder, 'prompt', 'system.md')))
      const toolLine = first.lines.find((line) => line.startsWith('wishem: tool server at ')) ?? ''
      assert.match(toolLine, /^wishem: tool server at http:\/\/127\.0\.0\.1:\d+\/mcp$/)
      const noToken = await fetch(toolLine.slice('wishem: tool server at '.length), { method: 'POST' })
      assert.equal(noToken.status, 401)

      // Step 5: a link client through the address of the page.
      const link = await connect(`${ws}link`)
      const reader = port(link)
      assert.deepEqual(Object.keys(reader.read()).sort(), [
        'agent',
        'asset-files',
        'build',
        'bytes',
        'changes',
        'code',
        'constructs',
        'export',
        'packages',
        'problems',
        'product',
        'product-asset-files',
        'product-bytes',
        'product-code',
        'product-load',
        'store',
        'tasks',
        'update',
      ])
      assert.match(JSON.stringify(reader.read().store), /"Wishem"/)
      assert.match(JSON.stringify(reader.read().product), /"entities":\[\]/)
      assert.deepEqual(definitionIds(reader), [IMAGE_TYPE, POSITION_TYPE])

      // The agent writes the view Note into the project, and the list of the views has it.
      const installViews = join(root, 'node_modules', '@thrashplay', 'wishem-workbench-app', 'src', 'views')
      const installState = () =>
        readdirSync(installViews)
          .sort()
          .map((name) => `${name}:${readFileSync(join(installViews, name), 'utf8')}`)
      const installBefore = installState()
      const sent = await within(
        'the wish',
        reader.submit(agentInputs.wish({ wish: newWishId(), text: 'Add a panel' })),
        VIEW_MS,
      )
      assert.ok(sent.ok, JSON.stringify(sent))
      const noteResult = await waitFor(
        'the result of writeView',
        () => {
          try {
            const calls = (
              JSON.parse(readFileSync(record, 'utf8')) as { calls: { structuredContent?: { ok?: boolean } }[] }
            ).calls
            return calls[0]
          } catch {
            return undefined
          }
        },
        AGENT_WRITE_MS,
      )
      assert.equal(noteResult.structuredContent?.ok, true, JSON.stringify(noteResult))
      const viewsFolder = join(project, 'workbench', 'views', 'react')
      await waitForAsync(
        'the files of the view Note',
        async () => {
          const names = (await readdir(viewsFolder)).sort()
          return names.join() === 'Note.tsx,Note.view.json' ? true : undefined
        },
        VIEW_MS,
      )
      assert.deepEqual((await readdir(viewsFolder)).sort(), ['Note.tsx', 'Note.view.json'])
      await waitForAsync(
        'the list of the workbench views',
        async () =>
          (await within('the list', get(`${page}@wishem/workbench-views.json`), LIST_MS)).text.includes('Note') ?
            true
          : undefined,
        LIST_MS,
      )
      assert.deepEqual(installState(), installBefore)

      // Step 6: each module of the page loads, and the CSS has the classes of the app bar.
      const { seen, texts } = await within('the crawl', crawl(page), CRAWL_MS)
      assert.ok(seen.size > 20, `the crawl found ${String(seen.size)} modules`)
      assert.deepEqual(
        [...seen].filter(([, status]) => status !== 200),
        [],
      )
      const cssUrl = [...seen.keys()].find((url) => /\.css(?:\?|$)/.test(url))
      assert.ok(cssUrl !== undefined, 'the page imports no CSS')
      const css = await get(`${cssUrl}${cssUrl.includes('?') ? '&' : '?'}direct`)
      assert.equal(css.status, 200)
      for (const name of ['border-line', 'bg-night', 'text-on-night', 'items-center']) {
        assert.ok(css.text.includes(`.${name}`), `the CSS has no class ${name}: ${css.text.slice(0, 200)}`)
      }
      assert.ok(texts.size > 0)
      // Each CSS file of the page, and each font that it names, loads.
      const fonts: string[] = []
      for (const [url, text] of texts) {
        if (/\.css(?:\?|$)/.test(url)) {
          const direct = await get(`${url}${url.includes('?') ? '&' : '?'}direct`)
          for (const match of direct.text.matchAll(/url\(["']?([^)"']+\.woff2?)["']?\)/g)) {
            fonts.push(new URL(match[1], url).href)
          }
        }
        assert.ok(text.length > 0)
      }
      assert.ok(fonts.length > 0, 'the CSS names no font')
      for (const font of fonts) {
        assert.equal((await fetch(font)).status, 200, font)
      }

      // Step 7: the title through the input of the app bar, a stop, and a start that restores it.
      const setTitle = await reader.submit(
        storeInputs().setField({
          component: WORKBENCH_COMPONENT,
          field: TITLE_FIELD,
          value: 'My game',
        }),
      )
      assert.ok(setTitle.ok)
      const stateFile = join(project, 'workbench', 'model', 'state.json')
      const written = await waitFor(
        'the title in state.json',
        () => {
          const text = textWhenThere(stateFile)
          return text?.includes('My game') === true ? text : undefined
        },
        POLL_MS,
      )
      assert.equal(written.split('My game').length - 1, 1)
      link.close()
      await stop(first)
      const definitionsFolder = join(project, 'product', 'model', 'definitions')
      await rm(join(definitionsFolder, `${IMAGE_TYPE}.json`))
      await rm(join(definitionsFolder, `${POSITION_TYPE}.json`))

      const second = startWorkbench(project)
      sub.after(() => {
        second.kill('SIGKILL')
      })
      const again = await addressesOf(second)
      const link2 = await connect(`${again.ws}link`)
      const store = JSON.stringify(port(link2).read().store)
      assert.match(store, /"My game"/)
      assert.doesNotMatch(store, /"Wishem"/)
      assert.deepEqual(await readdir(definitionsFolder), [])
      assert.deepEqual(definitionIds(port(link2)), [])

      // Step 8: the sample product and the product script, while the workbench runs.
      const product = join(project, 'product')
      for (const file of await readdir(join(SAMPLE, 'model', 'definitions'))) {
        await cp(join(SAMPLE, 'model', 'definitions', file), join(product, 'model', 'definitions', file))
      }
      await cp(join(SAMPLE, 'model', 'state.json'), join(product, 'model', 'state.json'))
      await mkdir(join(product, 'views', 'react'), { recursive: true })
      for (const name of ['ClearColor', 'Count']) {
        for (const suffix of ['tsx', 'view.json']) {
          await cp(
            join(SAMPLE, 'views', 'react', `${name}.${suffix}`),
            join(product, 'views', 'react', `${name}.${suffix}`),
          )
        }
      }
      await mkdir(join(product, 'scripts'), { recursive: true })
      for (const suffix of ['ts', 'script.json', 'script.gen.ts']) {
        await cp(join(SAMPLE, 'scripts', `Count.${suffix}`), join(product, 'scripts', `Count.${suffix}`))
      }

      const productPart = () => JSON.stringify(port(link2).read().product)
      await waitFor(
        'the entity in the part product',
        () => (productPart().includes(SAMPLE_ENTITY) ? true : undefined),
        POLL_MS,
      )
      const views = await waitForAsync(
        'the two views',
        async () => {
          const list = JSON.parse((await get(`${again.page}@wishem/product-views.json`)).text) as { views: unknown[] }
          return list.views.length === 2 ? list.views : undefined
        },
        POLL_MS,
      )
      assert.equal(views.length, 2, JSON.stringify(views))

      // A view of the project that imports a package at run time: the page server resolves it from the install.
      await writeFile(
        join(product, 'views', 'react', 'Packaged.tsx'),
        "import { useState } from 'react'\nexport const Packaged = () => useState(0)[0]\n",
      )
      const packaged = await get(new URL(`/@fs${join(product, 'views', 'react', 'Packaged.tsx')}`, again.page).href)
      assert.equal(packaged.status, 200, packaged.text.slice(0, 300))
      const reactImport = /from\s+"([^"]*\/deps\/react\.js[^"]*)"/.exec(packaged.text)?.[1]
      assert.ok(reactImport !== undefined, packaged.text.slice(0, 300))
      assert.equal((await get(new URL(reactImport, again.page).href)).status, 200)

      const started = await port(link2).submit(constructInputs.start('play'))
      assert.ok(started.ok)
      await waitFor('the line of play', lineWith(second, 'wishem: construct play runs, link at '), START_MS)
      const play = port(await connect(`${again.ws}constructs/play/link`))
      const countOf = () => Number(new RegExp(`"${COUNT_FIELD}":(\\d+)`).exec(JSON.stringify(play.read().store))?.[1])
      const modelCount = Number(
        new RegExp(`"${COUNT_FIELD}":\\s*(\\d+)`).exec(
          await readFile(join(SAMPLE, 'model', 'state.json'), 'utf8'),
        )?.[1],
      )
      assert.ok(!Number.isNaN(modelCount))
      // The script Count runs with the permission model: the count differs from the count of the model.
      const firstCount = await waitFor(
        'a count that the script changed',
        () => (Number.isNaN(countOf()) || countOf() === modelCount ? undefined : countOf()),
        POLL_MS,
      )
      await waitFor('a higher count', () => (countOf() > firstCount ? true : undefined), POLL_MS)

      // A change of the script Count: the reload runs under the permission model, and the count grows by 10.
      const updateVersion = () => (play.read().update as { version: number }).version
      const version = updateVersion()
      const countScript = join(product, 'scripts', 'Count.ts')
      const original = await readFile(countScript, 'utf8')
      const changed = original.replace('count + 1 }', 'count + 10 }')
      assert.notEqual(changed, original)
      await writeFile(join(project, 'Count.ts.tmp'), changed)
      await rename(join(project, 'Count.ts.tmp'), countScript)
      const reloaded = await waitFor(
        'the reload of Count',
        () => {
          const state = play.read()
          return (state.update as { version: number }).version === version + 1 ? state : undefined
        },
        POLL_MS,
      )
      assert.equal(updateVersion() >= version + 1, true)
      assert.equal((reloaded.update as { fault: unknown }).fault, null)
      const countAfter = Number(new RegExp(`"${COUNT_FIELD}":(\\d+)`).exec(JSON.stringify(reloaded.store))?.[1])
      assert.notEqual(countAfter, modelCount)
      await waitFor('a count that grew by 10', () => (countOf() >= countAfter + 10 ? true : undefined), POLL_MS)
      assert.equal((countOf() - countAfter) % 10, 0)

      // Step 9: the stop, and no new file in the install folder.
      await stop(second)
      const newer = await run('find', 'find', [root, '-newer', marker], COMMAND_MS)
      assert.deepEqual(newer.lines, [])
      assert.ok((await readdir(join(project, '.wishem'))).includes('vite'))
    },
  )

  await t.test(
    'step 10: a save of an asset file reaches the part product of the installed workbench',
    { timeout: 125_000 },
    async () => {
      // The project of `wishem new` gets the asset with the hash of RING, and the file with the bytes of RING.
      const model = join(project, 'product', 'model')
      const stateFile = join(model, 'state.json')
      const state = JSON.parse(await readFile(stateFile, 'utf8')) as { assets?: unknown[] }
      state.assets = [
        {
          id: ASSET,
          enabled: true,
          components: [{ id: ASSET_COMPONENT, type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES]: H1 } }],
        },
      ]
      await writeFile(stateFile, JSON.stringify(state, null, 2))
      await mkdir(join(model, 'assets'), { recursive: true })
      await writeFile(join(model, 'assets', 'ring.png'), Buffer.from(RING, 'base64'))

      const proc = startWorkbench(project)
      const { page, ws } = await addressesOf(proc)
      const link = await connect(`${ws}link`)
      const reader = port(link)
      assert.deepEqual(reader.read()['product-bytes'], {
        [H1]: { mediaType: 'image/png', size: 75, width: 2, height: 2 },
      })

      // One step: a temporary file and a rename.
      await writeFile(join(model, 'assets', '.ring.png.save'), Buffer.from(RING2, 'base64'))
      await rename(join(model, 'assets', '.ring.png.save'), join(model, 'assets', 'ring.png'))
      await within(
        'the new hash in the part product',
        partWhen(reader, () => JSON.stringify(reader.read().product).includes(H2), 'no new hash', BYTES_MS),
        BYTES_MS + 5_000,
      )
      assert.deepEqual(reader.read()['product-bytes'], {
        [H1]: { mediaType: 'image/png', size: 75, width: 2, height: 2 },
        [H2]: { mediaType: 'image/png', size: 70, width: 3, height: 1 },
      })

      // The page address serves the new bytes.
      const served = await fetch(new URL(`bytes/${H2}`, page), { signal: AbortSignal.timeout(BYTES_REQUEST_MS) })
      assert.equal(served.status, 200)
      assert.ok(Buffer.from(await served.arrayBuffer()).equals(Buffer.from(RING2, 'base64')))

      // The hidden store holds the new bytes, the map holds the asset file, and the install holds the image reader.
      assert.ok(readdirSync(join(model, '.wishem', 'blobs')).includes(H2))
      assert.match(await readFile(join(model, 'asset-files.json'), 'utf8'), /"path": "assets\/ring\.png"/)
      assert.ok(existsSync(join(root, 'node_modules', 'image-size')))
      link.close()
      await stop(proc)
      await rm(join(model, 'assets'), { recursive: true, force: true })
    },
  )

  await t.test(
    'step 12: a rewind restores a view of the project and does not write the installed workbench',
    { timeout: 140_000 },
    async (sub) => {
      const viewsFolder = join(project, 'workbench', 'views', 'react')
      const noteFile = join(viewsFolder, 'Note.tsx')
      const firstNote = readFileSync(noteFile, 'utf8')
      const noteEdit = `${firstNote}\n// edited by hand\n`
      const views = join(root, 'node_modules', '@thrashplay', 'wishem-workbench-app', 'src', 'views')
      const file = join(views, 'AppBar.tsx')
      const first = readFileSync(file, 'utf8')
      const edit = `${first}\n// edited by hand\n`
      assert.notEqual(edit, first)
      /**
       * The name, the bytes, the inode number, and the modification time of each entry of the folder.
       */
      const listing = () =>
        readdirSync(views)
          .sort()
          .map((name) => {
            const info = statSync(join(views, name), { bigint: true })
            return `${name}:${readFileSync(join(views, name), 'utf8')}:${String(info.size)}:${String(info.ino)}:${String(info.mtimeNs)}`
          })
      const codeOf = (reader: Port) => reader.read().code as Record<string, string>
      const noteOf = (reader: Port) => codeOf(reader)['views/Note.tsx']
      const viewKeys = (reader: Port) =>
        Object.keys(codeOf(reader))
          .filter((key) => key.startsWith('views/'))
          .sort()
      const proc = startWorkbench(project)
      sub.after(() => {
        proc.kill('SIGKILL')
      })
      let second: Proc | undefined
      sub.after(() => {
        second?.kill('SIGKILL')
      })
      try {
        const { ws } = await addressesOf(proc, STEP_START_MS)
        const link = await connect(`${ws}link`)
        const reader = port(link)
        // The part code holds the view Note that the agent wrote in step 5, and no view of the installed workbench.
        await partWhen(reader, () => noteOf(reader) === firstNote, 'no Note in the part', VIEW_MS)
        assert.deepEqual(viewKeys(reader), ['views/Note.tsx', 'views/Note.view.json'])
        const before = listing()
        const store = reader.read().store as {
          entities: { components: { fields: Record<string, unknown> }[] }[]
        }
        const title = store.entities[0].components[0].fields[TITLE_FIELD]
        const marked = (await within(
          'the mark',
          reader.submit(
            storeInputs().setField({
              component: WORKBENCH_COMPONENT,
              field: TITLE_FIELD,
              value: title,
            }),
          ),
          VIEW_MS,
        )) as { ok: boolean; seq: number }
        assert.equal(marked.ok, true)

        // The edit in place: the part has the edit of Note, and the installed folder has the same entries.
        writeFileSync(file, edit)
        writeFileSync(noteFile, noteEdit)
        await partWhen(reader, () => noteOf(reader) === noteEdit, 'no edit in the part', VIEW_MS)
        const edited = listing()
        assert.deepEqual(
          edited.map((entry) => entry.split(':')[0]),
          before.map((entry) => entry.split(':')[0]),
        )

        // The rewind to the mark: Note has its first bytes, and the installed folder stays as it is.
        const result = await within('the rewind', reader.submit(hub.hubInputs.rewind(marked.seq)), VIEW_MS)
        assert.equal(result.ok, true)
        await waitFor(
          'the first bytes of Note.tsx',
          () => (textWhenThere(noteFile) === firstNote ? true : undefined),
          VIEW_MS,
        )
        await partWhen(reader, () => noteOf(reader) === firstNote, 'no first bytes in the part', VIEW_MS)
        assert.deepEqual(viewKeys(reader), ['views/Note.tsx', 'views/Note.view.json'])
        assert.deepEqual(listing(), edited)
        assert.equal(readFileSync(file, 'utf8'), edit)
        link.close()
        await stop(proc, VIEW_MS)
        assert.equal(
          proc.lines.some((line) => line.includes('is only read')),
          false,
        )

        // A new start reads Note, and no view of the installed workbench.
        second = startWorkbench(project)
        const again = await addressesOf(second, STEP_START_MS)
        const link2 = await connect(`${again.ws}link`)
        const reader2 = port(link2)
        await partWhen(reader2, () => noteOf(reader2) === firstNote, 'no Note in the part', VIEW_MS)
        assert.deepEqual(viewKeys(reader2), ['views/Note.tsx', 'views/Note.view.json'])
        link2.close()
        await stop(second, VIEW_MS)
        second = undefined
      } finally {
        writeFileSync(file, first)
        await rm(noteFile, { force: true })
        await rm(join(viewsFolder, 'Note.view.json'), { force: true })
      }
    },
  )

  await t.test(
    'step 15: the workbench writes the prop map of a new sidecar of the product, and nothing else',
    { timeout: 60_000 },
    async (sub) => {
      const sidecar = join(project, 'product', 'views', 'react', 'Picture.view.json')
      const before = join(work, 'before-step-15')
      await writeFile(before, '')
      const proc = startWorkbench(project)
      sub.after(() => {
        proc.kill('SIGKILL')
      })
      await addressesOf(proc, STEP_START_MS)
      await writeFile(sidecar, JSON.stringify({ kind: 'react', componentType: IMAGE_TYPE }))
      const line = await waitFor(
        'the line of the prop map',
        lineWith(proc, 'wishem: product: changed Picture.view.json'),
        PROP_MAP_MS,
      )
      assert.match(line, /bytes/)
      assert.deepEqual(JSON.parse(await readFile(sidecar, 'utf8')), {
        kind: 'react',
        componentType: IMAGE_TYPE,
        props: { bytes: IMAGE_BYTES },
      })
      await stop(proc, VIEW_MS)
      const generated = await run(
        'find generated',
        'find',
        [project, '-name', '*.view.gen.ts', '-not', '-path', '*/.wishem/*', '-not', '-path', '*/node_modules/*'],
        COMMAND_MS,
      )
      assert.deepEqual(generated.lines, [])
      const newer = await run('find newer', 'find', [root, '-newer', before], COMMAND_MS)
      assert.deepEqual(newer.lines, [])
      await rm(sidecar, { force: true })
    },
  )

  await t.test('step 13: SIGTERM at the hold point of the start', { timeout: 85_000 }, async () => {
    const held = startWorkbench(project, { WISHEM_TEST_HOLD_START: '1' })
    await waitFor('the hold line', lineWith(held, 'wishem: the start is held'), START_MS)
    await stop(held)
  })

  await t.test('step 14: a folder that is not a project', { timeout: 60_000 }, async () => {
    const refused = await run(
      'wishem workbench',
      wishem,
      ['workbench', '--port', '0', '--hub-port', '0'],
      COMMAND_MS,
      work,
    )
    assert.equal(refused.code, 1)
    assert.deepEqual(refused.lines, [
      `wishem: ${work} is not a Wishem project: workbench/model does not exist. Make one with: wishem new <folder>`,
    ])
  })
})
