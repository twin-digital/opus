// The automated steps of the test guide of the change 971-agent-package-tools: `bin/wishem.js` of the checkout, a local
// registry, and a `claude` command that is the fake of the agent package. Step 13 of the guide is manual.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { chmod, cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { agentInputs, newWishId } from '@thrashplay/wishem-agent'
import type { AgentPart, PackageRequest, WishEntry } from '@thrashplay/wishem-agent'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { PackagesPart } from '@thrashplay/wishem-core'
import { hubInputs, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RecordedInput } from '@thrashplay/wishem-hub'
import { nodeVersionProblem } from '../src/launcher/node-version.ts'
import { viewPackage } from '../src/launcher/pnpm.ts'
import { startRegistry } from './local-registry.ts'
import type { Registry } from './local-registry.ts'
import {
  cleanup,
  holdInstallPoint,
  launcherEnv,
  PACKAGE,
  REPO,
  run,
  start,
  tempFolder,
  waitFor,
  within,
} from './support.ts'
import type { Proc } from './support.ts'

// The expected time is in brackets. Each limit is at least 3 times its expected time.
const NEW_MS = 15_000 // 2 s
const START_MS = 30_000 // 5 s
const VIEW_MS = 10_000 // 1 s
const INSTALL_MS = 30_000 // 2 s
const REQUEST_MS = 10_000 // 1 s
const WISH_MS = 30_000 // 3 s
const TICK_MS = 10_000 // 1 s
const STOP_MS = 15_000 // 3 s
const EXPIRE_MS = 10_000 // 2 s, the limit of a request in step 6 is 2 s
const RECORD_MS = 10_000 // 1 s, a result in the record of the fake

/**
 * The `timeout` of a step: the sum of its waits plus 20 %.
 */
const budget = (...waits: number[]) => Math.ceil(waits.reduce((sum, wait) => sum + wait, 0) * 1.2)

const SAMPLE = join(REPO, 'nodejs', 'wishem', 'sample-product')
const FIXTURES = join(PACKAGE, 'tests', 'fixtures', 'packages')
const WISHEM = join(PACKAGE, 'bin', 'wishem.js')
const FAKE = join(REPO, 'nodejs', 'wishem', 'agent', 'tests', 'fake-claude.mjs')
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const PAGE_LINE = 'wishem: workbench at '
const PNPM_LINE = 'wishem: install the packages with pnpm 11.25.0'
const REFUSED = 'The workbench refused the request. - A package request waits for the designer. Wait for its answer.'
const PENDING_WAITING = 'The person has not answered yet. Call addPackage again with the same input to keep waiting.'
const PENDING_INSTALLING = 'The install has not ended yet. Call addPackage again with the same input to keep waiting.'

interface Port {
  read(): Record<string, unknown>
  submit(input: unknown): Promise<{ ok: boolean; seq?: number; reason?: string }>
  subscribe(listener: (event: { type: string; input?: RecordedInput }) => void): () => void
}
interface Link {
  ports: Record<string, Port>
  close(): void
}

/**
 * One result of a tool call in the record of the fake.
 */
interface Result {
  tool: string
  isError: boolean
  structuredContent?: Record<string, unknown>
  text: string
}

/**
 * A workbench of a project with its link clients.
 */
interface Bench {
  project: string
  product: string
  proc: Proc
  address: string
  /**
   * The input port of the page. It reads the joined state.
   */
  bar: Port
  /**
   * The inputs that the hub applied after the start of the client.
   */
  applied: RecordedInput[]
  /**
   * The file that holds the script of the fake.
   */
  script: string
  /**
   * The folder of the records of the fake.
   */
  records: string
}

const sockets: WebSocket[] = []
let recordCount = 0

const lineWith = (proc: Proc, prefix: string) => () => proc.lines.find((line) => line.startsWith(prefix))

const groupGone = (pid: number) => () => {
  try {
    process.kill(-pid, 0)
    return undefined
  } catch {
    return true
  }
}

/**
 * Waits for a line and gives the output until then when the wait fails.
 */
const waitForLine = async (proc: Proc, prefix: string, ms: number) =>
  waitFor(`the line ${prefix}`, lineWith(proc, prefix), ms).catch((error: unknown) => {
    throw new Error(`${String(error)}\n${proc.lines.join('\n')}`, { cause: error })
  })

const stop = async (proc: Proc) => {
  const pid = proc.child.pid
  assert.ok(pid !== undefined)
  proc.kill('SIGTERM')
  assert.equal(await within('the stop', proc.exit, STOP_MS), 0, proc.lines.join('\n'))
  await waitFor('no process left', groupGone(pid), STOP_MS)
}

const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>

const numberOf = (reader: Port, field: string) =>
  Number(new RegExp(`"${field}":\\s*(\\d+)`).exec(JSON.stringify(reader.read().store))?.[1])

const sizeOfFolder = (folder: string) =>
  readdirSync(folder).reduce((total, name) => total + statSync(join(folder, name)).size, 0)

await test('the package tools of the agent, with bin/wishem.js, a local registry, and the fake claude', async (t) => {
  const work = await tempFolder()
  const env = launcherEnv()
  let registry: Registry
  let bin = ''
  let main: Bench
  let play: Port
  let countStep1 = ''
  let countStep3 = ''
  let read3: () => Result[] | undefined = () => undefined
  // The wish of step 3 and the position of its end.
  let wish3 = ''
  let end3 = 0
  let ask3 = 0
  let approve3 = 0

  t.after(async () => {
    for (const socket of sockets.splice(0)) {
      socket.close()
    }
    try {
      await registry.close()
    } finally {
      await cleanup()
    }
  })

  const connect = async (url: string, id: string): Promise<{ port: Port; watch: Port }> => {
    const socket = new WebSocket(url)
    sockets.push(socket)
    const link = (await within(
      'the link',
      openLink(await webSocketChannel(socket), [
        { id, kind: 'input' },
        { id: `${id}-watch`, kind: 'output' },
      ]),
      START_MS,
    )) as unknown as Link
    return { port: link.ports[id], watch: link.ports[`${id}-watch`] }
  }

  /**
   * Makes a project with the sample product, as in step 1 of the guide.
   */
  const makeProject = async (name: string) => {
    const made = await run(`wishem new ${name}`, process.execPath, [WISHEM, 'new', name], NEW_MS, work, env, false)
    assert.equal(made.code, 0, made.lines.join('\n'))
    const product = join(work, name, 'product')
    await cp(join(SAMPLE, 'model', 'definitions'), join(product, 'model', 'definitions'), { recursive: true })
    await cp(join(SAMPLE, 'model', 'state.json'), join(product, 'model', 'state.json'))
    await mkdir(join(product, 'views', 'react'), { recursive: true })
    for (const view of ['ClearColor', 'Count']) {
      for (const suffix of ['tsx', 'view.json']) {
        await cp(
          join(SAMPLE, 'views', 'react', `${view}.${suffix}`),
          join(product, 'views', 'react', `${view}.${suffix}`),
        )
      }
    }
    for (const suffix of ['ts', 'script.json', 'script.gen.ts']) {
      await cp(join(SAMPLE, 'scripts', `Count.${suffix}`), join(product, 'scripts', `Count.${suffix}`))
    }
    return join(work, name)
  }

  /**
   * Starts the workbench of a project with the registry and the fake claude, and connects a client.
   */
  const startBench = async (name: string, extra: Record<string, string> = {}): Promise<Bench> => {
    const project = join(work, name)
    const records = join(project, '..', `${name}-records`)
    await mkdir(records, { recursive: true })
    const script = join(records, 'fake.json')
    await writeFile(script, JSON.stringify({ fixture: 'success', record: join(records, 'none.json') }))
    const proc = start(
      process.execPath,
      [WISHEM, 'workbench', '--port', '0', '--hub-port', '0'],
      project,
      {
        ...env,
        PATH: `${bin}:${env.PATH}`,
        pnpm_config_registry: registry.url,
        WISHEM_FAKE_CLAUDE: script,
        ...extra,
      },
      false,
    )
    const page = (await waitForLine(proc, PAGE_LINE, START_MS)).slice(PAGE_LINE.length)
    const address = page.replace('http:', 'ws:')
    const { port, watch } = await connect(`${address}link`, 'guide')
    const applied: RecordedInput[] = []
    watch.subscribe((event) => {
      if (event.type === 'applied' && event.input !== undefined) {
        applied.push(event.input)
      }
    })
    return { project, product: join(project, 'product'), proc, address, bar: port, applied, script, records }
  }

  /**
   * Resolves when `check` is true now, or after an event of the link. Fails after `ms`.
   */
  const until = async (bench: Bench, check: () => boolean, what: string, ms: number): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      if (check()) {
        resolve()
        return
      }
      const timer = setTimeout(() => {
        off()
        reject(new Error(`Timeout while waiting for: ${what}\n${bench.proc.lines.slice(-15).join('\n')}`))
      }, ms)
      const off = bench.bar.subscribe(() => {
        if (check()) {
          clearTimeout(timer)
          off()
          resolve()
        }
      })
    })

  const agentPart = (bench: Bench) => bench.bar.read().agent as AgentPart
  const entryOf = (bench: Bench, wish: string): WishEntry | undefined =>
    agentPart(bench).wishes.find((entry) => entry.wish === wish)
  const requestOf = (bench: Bench, wish: string): PackageRequest | undefined => {
    const request = entryOf(bench, wish)?.requests?.[0]
    assert.ok(request?.kind !== 'run', `the first request of ${wish} is a run request`)
    return request
  }
  const packagesOf = (bench: Bench) => bench.bar.read().packages as PackagesPart
  const typesOf = (bench: Bench, type: string, wish?: string) =>
    bench.applied.filter(
      (input) =>
        input.type === type && (wish === undefined || (input.payload as { wish?: string } | null)?.wish === wish),
    )
  const packageAdds = (bench: Bench, wish: string) =>
    bench.applied.filter((input) => input.type === 'packages/add' && input.source === wish)

  /**
   * Writes the script of the fake for the next wish. Gives the reader of its record.
   */
  const fake = async (bench: Bench, calls: object[], parallel = false) => {
    recordCount += 1
    const record = join(bench.records, `record-${String(recordCount)}.json`)
    await writeFile(bench.script, JSON.stringify({ fixture: 'success', calls, parallel, record }))
    return (): Result[] | undefined => {
      try {
        return (JSON.parse(readFileSync(record, 'utf8')) as { calls: Result[] }).calls
      } catch {
        return undefined
      }
    }
  }

  const sendWish = async (bench: Bench, text: string) => {
    const wish = newWishId()
    const sent = await bench.bar.submit(agentInputs.wish({ wish, text }))
    assert.equal(sent.ok, true, JSON.stringify(sent))
    return wish
  }

  const add = (name: string, range: string, side = 'product') => ({
    tool: 'addPackage',
    arguments: { name, range, side },
  })

  const untilRequest = (bench: Bench, wish: string, ms = REQUEST_MS) =>
    until(bench, () => requestOf(bench, wish)?.status === 'waiting', `the request of ${wish}`, ms)

  const untilEnded = (bench: Bench, wish: string, status: WishEntry['status'], ms = WISH_MS) =>
    until(bench, () => entryOf(bench, wish)?.status === status, `the status ${status} of ${wish}`, ms)

  const untilResults = async (read: () => Result[] | undefined, count: number, what: string): Promise<Result[]> =>
    waitFor(what, () => ((read()?.length ?? 0) >= count ? read() : undefined), RECORD_MS)

  const answer = async (bench: Bench, wish: string, choice: 'allow' | 'deny') => {
    const request = requestOf(bench, wish)
    assert.ok(request !== undefined)
    const sent = await bench.bar.submit(agentInputs.approve({ wish, seq: request.seq, answer: choice }))
    assert.equal(sent.ok, true, JSON.stringify(sent))
    return sent.seq ?? 0
  }

  const installedLines = (bench: Bench) => bench.proc.lines.filter((line) => line === PNPM_LINE).length
  const lastSeq = (bench: Bench) => bench.applied[bench.applied.length - 1]?.seq ?? 0
  const packageStatus = (bench: Bench) => packagesOf(bench).install.status

  /**
   * Sends `agent/undo` and waits for its end. Gives the entry of the undo.
   */
  const undo = async (bench: Bench, wish: string, includeLater: readonly number[], status: 'done' | 'refused') => {
    const before = agentPart(bench).undo?.seq ?? 0
    const sent = await bench.bar.submit(agentInputs.undo({ wish, includeLater }))
    assert.equal(sent.ok, true, JSON.stringify(sent))
    await until(
      bench,
      () => {
        const entry = agentPart(bench).undo
        return entry !== undefined && entry.seq > before && entry.status === status
      },
      `the undo ${status}`,
      WISH_MS,
    )
    const entry = agentPart(bench).undo
    assert.ok(entry !== undefined)
    return entry
  }

  const deltas = async (reader: Port, count: number): Promise<number[]> => {
    const found: number[] = []
    let last = numberOf(reader, COUNT_FIELD)
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => {
          off()
          reject(new Error(`Timeout while waiting for ticks: ${JSON.stringify(found)}`))
        },
        TICK_MS * (count + 1),
      )
      const off = reader.subscribe(() => {
        const now = numberOf(reader, COUNT_FIELD)
        if (!Number.isNaN(now) && now !== last) {
          if (!Number.isNaN(last)) {
            found.push(now - last)
          }
          last = now
        }
        if (found.length >= count) {
          clearTimeout(timer)
          off()
          resolve()
        }
      })
    })
    return found
  }

  /**
   * Stops the second workbench of a step.
   */
  const stopBench = async (bench: Bench) => {
    await stop(bench.proc)
  }

  await t.test('the claude command and the registry', async () => {
    registry = await startRegistry(
      ['noise', 'typed', 'with-script', 'fresh', 'png'].map((name) => join(FIXTURES, name)),
    )
    bin = join(work, 'bin')
    await mkdir(bin, { recursive: true })
    await writeFile(join(bin, 'claude'), `#!/bin/sh\nexec '${process.execPath}' '${FAKE}' "$@"\n`)
    await chmod(join(bin, 'claude'), 0o755)
  })

  const supported = nodeVersionProblem(process.versions.node) === undefined
  const skip = supported ? false : `bin/wishem.js needs Node.js 26 or later. This is Node.js ${process.versions.node}.`

  await t.test(
    'step 1: the project, the workbench, and play, with no packages',
    { skip, timeout: budget(NEW_MS, START_MS, START_MS, TICK_MS) },
    async () => {
      await makeProject('my-game')
      main = await startBench('my-game')
      countStep1 = await readFile(join(main.product, 'scripts', 'Count.ts'), 'utf8')
      assert.deepEqual(packagesOf(main).installed, { workbench: {}, product: {} })
      assert.equal(packageStatus(main), 'installed')
      // Press Run.
      const lines = main.proc.lines.filter((line) => line.startsWith('wishem: construct play runs, link at ')).length
      assert.equal((await main.bar.submit(constructInputs.start('play'))).ok, true)
      await waitFor(
        'the line of play',
        () =>
          main.proc.lines.filter((line) => line.startsWith('wishem: construct play runs, link at ')).length > lines ?
            true
          : undefined,
        START_MS,
      )
      play = (await connect(`${main.address}constructs/play/link`, 'guide-play')).port
      await waitFor('the first count', () => (Number.isNaN(numberOf(play, COUNT_FIELD)) ? undefined : true), TICK_MS)
    },
  )

  await t.test(
    'step 2: the request waits for the designer, and no packages/add is in the record',
    { skip, timeout: budget(REQUEST_MS) },
    async () => {
      const code = `import { step } from 'typed'\n${countStep1.replace('count + 1 }', 'count + step() }')}`
      assert.match(code, /step\(\)/)
      read3 = await fake(main, [
        add('typed', '^1.0.0'),
        { tool: 'writeScript', arguments: { target: 'product', name: 'Count', code } },
        {
          tool: 'reply',
          arguments: {
            text: 'Count goes up by the step of typed.',
            changes: [{ target: 'product', text: 'Count uses step of typed.' }],
            assumptions: [],
          },
        },
      ])
      wish3 = await sendWish(main, 'count with noise')
      await untilRequest(main, wish3)
      const request = requestOf(main, wish3)
      assert.deepEqual(
        { ...request, seq: undefined },
        {
          seq: undefined,
          name: 'typed',
          range: '^1.0.0',
          side: 'product',
          version: '1.0.0',
          size: sizeOfFolder(join(FIXTURES, 'typed')),
          dependencies: 0,
          installScript: false,
          status: 'waiting',
        },
      )
      assert.equal(entryOf(main, wish3)?.status, 'running')
      assert.equal(typesOf(main, 'agent/ask', wish3).length, 1)
      assert.equal(packageAdds(main, wish3).length, 0)
      ask3 = typesOf(main, 'agent/ask', wish3)[0].seq
      assert.equal(ask3, request?.seq)
    },
  )

  await t.test(
    'step 3: Allow adds the package, the tool result holds the types, and the count goes up by 2',
    { skip, timeout: budget(INSTALL_MS, WISH_MS, STOP_MS, START_MS, TICK_MS * 4) },
    async () => {
      // The fake of step 2 holds its calls: the script of the wish has the write of Count.ts and the reply.
      const approve = await answer(main, wish3, 'allow')
      approve3 = approve
      await until(main, () => entryOf(main, wish3)?.status !== 'running', 'the wish of step 3', WISH_MS)
      assert.equal(entryOf(main, wish3)?.status, 'done', main.proc.lines.slice(-20).join('\n'))
      assert.equal(requestOf(main, wish3)?.status, 'allowed')
      const adds = packageAdds(main, wish3)
      assert.equal(adds.length, 1)
      assert.ok(adds[0].seq > approve)
      assert.deepEqual(adds[0].payload, { name: 'typed', range: '^1.0.0', side: 'product' })
      assert.equal(packageStatus(main), 'installed')
      assert.deepEqual(packagesOf(main).installed.product, { typed: '1.0.0' })
      countStep3 = await readFile(join(main.product, 'scripts', 'Count.ts'), 'utf8')
      assert.match(countStep3, /import \{ step \} from 'typed'/)
      const results = await untilResults(read3, 3, 'the results of step 3')
      assert.deepEqual(
        results.map((result) => [result.tool, result.isError]),
        [
          ['addPackage', false],
          ['writeScript', false],
          ['reply', false],
        ],
        JSON.stringify(results),
      )
      const added = results[0].structuredContent
      assert.equal(added?.ok, true)
      assert.equal(added.version, '1.0.0')
      assert.equal(added.install, 'installed')
      assert.equal(added.types, 'package')
      assert.deepEqual(added.entryPoints, [{ specifier: 'typed', types: 'product/node_modules/typed/index.d.ts' }])
      assert.match(String(added.typesText), /\/\/ The file has \d+ more characters\.$/)

      // Stop and Run.
      assert.equal((await main.bar.submit(constructInputs.stop('play'))).ok, true)
      await until(
        main,
        () =>
          (main.bar.read().constructs as { constructs: Record<string, { status: string } | undefined> }).constructs.play
            ?.status === 'stopped',
        'the stop of play',
        STOP_MS,
      )
      const lines = main.proc.lines.filter((line) => line.startsWith('wishem: construct play runs, link at ')).length
      assert.equal((await main.bar.submit(constructInputs.start('play'))).ok, true)
      await waitFor(
        'the line of play',
        () =>
          main.proc.lines.filter((line) => line.startsWith('wishem: construct play runs, link at ')).length > lines ?
            true
          : undefined,
        START_MS,
      )
      play = (await connect(`${main.address}constructs/play/link`, 'guide-play-2')).port
      const found = await deltas(play, 3)
      assert.ok(
        found.slice(1).every((delta) => delta > 0 && delta % 2 === 0),
        JSON.stringify(found),
      )
      end3 = lastSeq(main)
    },
  )

  await t.test(
    'step 4: Deny gives the denial to the agent, with no packages/add and no install',
    { skip, timeout: budget(REQUEST_MS, WISH_MS, RECORD_MS) },
    async () => {
      const read = await fake(main, [add('with-script', '^1.0.0')])
      const lines = installedLines(main)
      const wish = await sendWish(main, 'add the script package')
      await untilRequest(main, wish)
      assert.equal(requestOf(main, wish)?.installScript, true)
      assert.equal(requestOf(main, wish)?.version, '1.0.0')
      await answer(main, wish, 'deny')
      await untilEnded(main, wish, 'done')
      assert.equal(requestOf(main, wish)?.status, 'denied')
      const [result] = await untilResults(read, 1, 'the result of step 4')
      assert.equal(result.isError, true)
      assert.deepEqual(result.structuredContent, { ok: false, answer: 'denied' })
      assert.ok(result.text.startsWith('The designer denied with-script. It was not added.'), result.text)
      assert.equal(packageAdds(main, wish).length, 0)
      assert.equal(installedLines(main), lines)
      assert.equal(entryOf(main, wish)?.changes, 0)
    },
  )

  await t.test(
    'step 5: a young version and a missing package give errors, and no request shows',
    { skip, timeout: budget(VIEW_MS, VIEW_MS, WISH_MS, RECORD_MS) },
    async () => {
      const read = await fake(main, [add('fresh', '^1.0.0'), add('missing', '^1.0.0')])
      const wish = await sendWish(main, 'add two packages')
      await untilEnded(main, wish, 'done')
      const results = await untilResults(read, 2, 'the results of step 5')
      assert.deepEqual(
        results.map((result) => result.isError),
        [true, true],
      )
      assert.equal(
        results[0].text,
        'No version of fresh in ^1.0.0 is older than 24 hours, so the install refuses it. Ask for an older range.',
      )
      assert.ok(
        results[1].text.startsWith('The workbench could not read missing@^1.0.0 from the registry.'),
        results[1].text,
      )
      assert.deepEqual(entryOf(main, wish)?.requests ?? [], [])
      assert.equal(typesOf(main, 'agent/ask', wish).length, 0)
    },
  )

  await t.test(
    'step 6: a request that nobody answers expires, and the wish goes on',
    { skip, timeout: budget(NEW_MS, START_MS, REQUEST_MS, EXPIRE_MS, WISH_MS, RECORD_MS, STOP_MS) },
    async () => {
      await makeProject('expire-game')
      const bench = await startBench('expire-game', { WISHEM_TEST_APPROVAL_LIMIT_MS: '2000' })
      try {
        const read = await fake(bench, [add('noise', '^1.0.0')])
        const wish = await sendWish(bench, 'count with noise')
        await untilRequest(bench, wish)
        await until(bench, () => requestOf(bench, wish)?.status === 'expired', 'the expired request', EXPIRE_MS)
        await untilEnded(bench, wish, 'done')
        assert.equal(entryOf(bench, wish)?.changes, 0)
        const [result] = await untilResults(read, 1, 'the result of step 6')
        assert.equal(result.isError, true)
        assert.deepEqual(result.structuredContent, { ok: false, answer: 'expired' })
        assert.equal(
          result.text,
          'The designer did not answer in 10 minutes, so noise was not added. Say in your reply what needs it.',
        )
        assert.equal(packageAdds(bench, wish).length, 0)
      } finally {
        await stopBench(bench)
      }
    },
  )

  await t.test(
    'step 7: Stop during the wait ends the request with no packages/add',
    { skip, timeout: budget(REQUEST_MS, WISH_MS) },
    async () => {
      await fake(main, [add('noise', '^1.0.0')])
      const wish = await sendWish(main, 'count with noise')
      await untilRequest(main, wish)
      assert.equal((await main.bar.submit(agentInputs.stop(wish))).ok, true)
      await untilEnded(main, wish, 'stopped')
      assert.equal(requestOf(main, wish)?.status, 'stopped')
      assert.equal(packageAdds(main, wish).length, 0)
    },
  )

  await t.test(
    'step 8: the undo names the later change, and the second undo removes the add',
    { skip, timeout: budget(WISH_MS, WISH_MS, INSTALL_MS, TICK_MS) },
    async () => {
      const refused = await undo(main, wish3, [], 'refused')
      assert.ok(refused.later?.includes('the product constructs'), JSON.stringify(refused))
      assert.ok(refused.problem?.includes('the product constructs'), refused.problem)
      assert.ok((refused.laterSeqs?.length ?? 0) > 0)

      const before = installedLines(main)
      await undo(main, wish3, refused.laterSeqs ?? [], 'done')
      await until(
        main,
        () => packageStatus(main) === 'installed' && !('typed' in packagesOf(main).installed.product),
        'the install after the undo',
        INSTALL_MS,
      )
      const manifest = await readJson(join(main.product, 'package.json'))
      assert.deepEqual(manifest.dependencies, {})
      assert.equal(existsSync(join(main.product, 'node_modules', 'typed')), false)
      await waitFor(
        'the text of Count.ts',
        () => (readFileSync(join(main.product, 'scripts', 'Count.ts'), 'utf8') === countStep1 ? true : undefined),
        TICK_MS,
      )
      assert.ok(installedLines(main) > before, 'an install ran')
      assert.deepEqual(entryOf(main, wish3)?.requests ?? [], [])
    },
  )

  await t.test(
    'step 9: a rewind into the wait stops the request, and a rewind to the end allows it again',
    { skip, timeout: budget(REQUEST_MS, WISH_MS, WISH_MS, INSTALL_MS, WISH_MS, TICK_MS) },
    async () => {
      // A newer request with another version is the current request when the rewinds start.
      const other = join(work, 'other-2.0.0')
      await mkdir(other)
      await writeFile(
        join(other, 'package.json'),
        JSON.stringify({ name: 'other', version: '2.0.0', main: 'index.js' }),
      )
      await writeFile(join(other, 'index.js'), 'export const other = 2\n')
      registry.add(other)
      await fake(main, [add('other', '^2.0.0')])
      const later = await sendWish(main, 'add other')
      await untilRequest(main, later)
      const current = requestOf(main, later)
      assert.equal(current?.version, '2.0.0')
      await answer(main, later, 'deny')
      await untilEnded(main, later, 'done')

      const first = await main.bar.submit(hubInputs.rewind(approve3 - 1))
      assert.equal(first.ok, true, JSON.stringify(first))
      await until(main, () => requestOf(main, wish3)?.status === 'stopped', 'the stopped request', WISH_MS)
      assert.notEqual(entryOf(main, wish3)?.status, 'running')
      assert.equal(requestOf(main, wish3)?.seq, ask3)
      assert.equal(
        main.applied.filter((input) => input.seq > (first.seq ?? 0) && input.type === 'packages/add').length,
        0,
      )

      const second = await main.bar.submit(hubInputs.rewind(end3))
      assert.equal(second.ok, true, JSON.stringify(second))
      await until(main, () => requestOf(main, wish3)?.status === 'allowed', 'the allowed request', WISH_MS)
      assert.equal(requestOf(main, wish3)?.version, '1.0.0')
      assert.notEqual(requestOf(main, wish3)?.version, current.version)
      await until(
        main,
        () => packageStatus(main) === 'installed' && packagesOf(main).installed.product.typed === '1.0.0',
        'the install after the rewind',
        INSTALL_MS,
      )
      await waitFor(
        'the text of Count.ts',
        () => (readFileSync(join(main.product, 'scripts', 'Count.ts'), 'utf8') === countStep3 ? true : undefined),
        TICK_MS,
      )
    },
  )

  await t.test(
    'step 10: a second request while one waits gets the refusal',
    { skip, timeout: budget(REQUEST_MS, RECORD_MS, WISH_MS) },
    async () => {
      const read = await fake(main, [add('noise', '^1.0.0'), add('png', '^1.0.0')], true)
      const wish = await sendWish(main, 'count with noise and png')
      await untilRequest(main, wish)
      const [refused] = await untilResults(read, 1, 'the refusal')
      assert.equal(refused.isError, true)
      assert.equal(refused.text, REFUSED)
      assert.equal(entryOf(main, wish)?.requests?.length, 1)
      assert.equal(typesOf(main, 'agent/ask', wish).length, 1)
      await answer(main, wish, 'deny')
      await untilEnded(main, wish, 'done')
      assert.equal((await untilResults(read, 2, 'both results')).length, 2)
      assert.equal(packageAdds(main, wish).length, 0)
    },
  )

  await t.test(
    'step 11: removePackage names the importing script and asks no request',
    { skip, timeout: budget(INSTALL_MS, WISH_MS, RECORD_MS, STOP_MS) },
    async () => {
      assert.match(readFileSync(join(main.product, 'scripts', 'Count.ts'), 'utf8'), /from 'typed'/)
      const read = await fake(main, [{ tool: 'removePackage', arguments: { name: 'typed', side: 'product' } }])
      const wish = await sendWish(main, 'remove typed')
      await untilEnded(main, wish, 'done')
      const [result] = await untilResults(read, 1, 'the result of step 11')
      assert.equal(result.isError, false, result.text)
      assert.equal(result.structuredContent?.install, 'installed')
      const warnings = result.structuredContent.warnings as string[]
      assert.equal(warnings.length, 1)
      assert.ok(warnings[0].startsWith('scripts/Count.ts imports typed.'), warnings[0])
      assert.equal(typesOf(main, 'agent/ask', wish).length, 0)
      assert.deepEqual(entryOf(main, wish)?.requests ?? [], [])
      assert.equal(packageStatus(main), 'installed')
      await stopBench(main)
    },
  )

  await t.test(
    'step 12: a call ends with pending, joins the request, and joins the install',
    { skip, timeout: budget(NEW_MS, START_MS, REQUEST_MS, RECORD_MS, INSTALL_MS, WISH_MS, WISH_MS, STOP_MS) },
    async () => {
      await makeProject('long-game')
      const hold = await holdInstallPoint()
      const bench = await startBench('long-game', { ...hold.env, WISHEM_TEST_CALL_LIMIT_MS: '1000' })
      try {
        await hold.arm()
        await hold.armView()
        const same = add('noise', '^1.0.0')
        const read = await fake(bench, [same, same, same])
        const wish = await sendWish(bench, 'count with noise')
        // The view ends after the call limit of 1000 ms, so the first result is pending, not an error.
        const viewPid = await within('the hold point of the view', hold.heldView, INSTALL_MS)
        // eslint-disable-next-line wishem/no-fixed-wait -- the test must pass the call limit of the view
        await new Promise((resolve) => setTimeout(resolve, 1200))
        hold.release(viewPid)
        const [first] = await untilResults(read, 1, 'the first result')
        assert.equal(first.isError, false)
        assert.deepEqual(first.structuredContent, {
          ok: false,
          pending: true,
          stage: 'waiting',
          seq: requestOf(bench, wish)?.seq,
          name: 'noise',
          side: 'product',
        })
        assert.equal(first.text, PENDING_WAITING)
        assert.equal(requestOf(bench, wish)?.status, 'waiting')

        await answer(bench, wish, 'allow')
        const pid = await within('the hold point', hold.held, INSTALL_MS)
        const installing = await waitFor(
          'a result with the stage installing',
          () => read()?.find((result) => result.structuredContent?.stage === 'installing'),
          RECORD_MS,
        )
        assert.equal(installing.isError, false)
        assert.equal(installing.text, PENDING_INSTALLING)
        assert.equal(typesOf(bench, 'agent/ask', wish).length, 1)
        assert.equal(packageAdds(bench, wish).length, 1)
        assert.equal(entryOf(bench, wish)?.requests?.length, 1)

        hold.release(pid)
        await untilEnded(bench, wish, 'done')
        const results = await untilResults(read, 3, 'the results of the three calls')
        const stages = results.map((result) =>
          result.structuredContent?.pending === true ? String(result.structuredContent.stage) : 'end',
        )
        assert.match(
          stages.join(',') + ',',
          /^(waiting,)+(installing,)+(end,)*$/,
          JSON.stringify(results.map((r) => r.text)),
        )
        assert.equal(typesOf(bench, 'agent/ask', wish).length, 1)
        assert.equal(packageAdds(bench, wish).length, 1)
        // The wish can end while the install still runs, so wait for the end of the install.
        await until(
          bench,
          () => packageStatus(bench) === 'installed' && packagesOf(bench).installed.product.noise === '1.0.0',
          'the end of the install of noise',
          INSTALL_MS,
        )
        const installs = installedLines(bench)

        // A call after the end of the install finds the package in package.json and gives an unchanged result.
        const readLater = await fake(bench, [same])
        const later = await sendWish(bench, 'count with noise again')
        const [ended] = await untilResults(readLater, 1, 'the result after the install')
        await untilEnded(bench, later, 'done')
        assert.equal(ended.isError, false)
        assert.equal(ended.structuredContent?.pending, undefined)
        assert.equal(ended.structuredContent?.version, '1.0.0')
        assert.equal(ended.structuredContent.unchanged, true)
        assert.equal(typesOf(bench, 'agent/ask', later).length, 0)
        assert.equal(packageAdds(bench, later).length, 0)
        assert.equal(installedLines(bench), installs)
      } finally {
        await stopBench(bench)
      }
    },
  )

  await t.test(
    'step 13: the manual step with the real model',
    { skip: 'A person does it with the real claude.' },
    () => undefined,
  )

  await t.test(
    'steps 2 to 5: the view runs with the Node.js of the test',
    { timeout: budget(VIEW_MS, VIEW_MS, VIEW_MS, VIEW_MS) },
    async () => {
      const root = await tempFolder()
      const saved = { ...process.env }
      process.env.pnpm_config_registry = registry.url
      process.env.pnpm_config_store_dir = await tempFolder()
      process.env.pnpm_config_cache_dir = await tempFolder()
      try {
        const view = (name: string, range: string) => viewPackage({ root, name, range, limitMs: VIEW_MS })
        const typed = await view('typed', '^1.0.0')
        assert.ok(typed.ok, JSON.stringify(typed))
        assert.equal(typed.version, '1.0.0')
        assert.equal(typed.size, sizeOfFolder(join(FIXTURES, 'typed')))
        assert.equal(typed.installScript, false)
        const script = await view('with-script', '^1.0.0')
        assert.ok(script.ok && script.installScript, JSON.stringify(script))
        const young = await view('fresh', '^1.0.0')
        assert.ok(!young.ok && young.young === true, JSON.stringify(young))
        assert.equal((await view('missing', '^1.0.0')).ok, false)
      } finally {
        for (const name of Object.keys(process.env)) {
          if (!(name in saved)) {
            Reflect.deleteProperty(process.env, name)
          }
        }
        Object.assign(process.env, saved)
      }
    },
  )
})
