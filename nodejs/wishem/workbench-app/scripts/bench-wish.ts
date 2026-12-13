// Times a wish and a hand save on a fixture game (#2136). Usage: node bench-wish.ts [--runs n] [--out folder] [--keep] [--small]
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { agentInputs, newWishId, type AgentPart, type WishEntry, type WishTimes } from '@thrashplay/wishem-agent'
import { createScriptedAdapter } from '@thrashplay/wishem-agent/adapters/scripted'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import { openLink, webSocketChannel, type RemoteLink } from '@thrashplay/wishem-hub'
import { modelFolder, scriptsFolder } from '@thrashplay/wishem-workbench'
import { fixtureCalls, handSaveText, wishFixture, writeFixture } from '../src/bench/wish-fixture.ts'
import { startWorkbench, type Workbench } from './start.ts'

const packageRoot = resolve(import.meta.dirname, '..')
const BASE = join(packageRoot, '.bench-wish')
const START_MS = 60_000
const PLAY_MS = 60_000
const RECORD_MS = 10_000
const SAVE_MS = 30_000
const POLL_MS = 10
const SMALL_NAMES = ['Room', 'Score']
const SMALL_SAVES = 2
const FULL_SAVES = 5
const SMALL_WISH_MS = 60_000
const FULL_WISH_MS = 600_000
const TOOLS = ['readScript', 'readView', 'writeScript', 'writeView']

interface Options {
  runs: number
  out: string
  keep: boolean
  small: boolean
}

interface Save {
  codeMs?: number
  playMs?: number
}

interface RunResult {
  changes: number
  times: WishTimes
  saves: Save[]
}

class OptionError extends Error {}

class RunError extends Error {}

const say = (line: string) => {
  console.log(`bench-wish: ${line}`)
}

const parseOptions = (argv: readonly string[]): Options => {
  let values
  try {
    ;({ values } = parseArgs({
      args: [...argv],
      strict: true,
      allowPositionals: false,
      options: {
        runs: { type: 'string' },
        out: { type: 'string' },
        keep: { type: 'boolean' },
        small: { type: 'boolean' },
      },
    }))
  } catch (error) {
    throw new OptionError(error instanceof Error ? error.message : String(error))
  }
  const text = values.runs ?? '3'
  if (!/^[1-9][0-9]{0,5}$/.test(text)) {
    throw new OptionError(`the number of runs ${text} is not a whole number of 1 or more`)
  }
  return {
    runs: Number(text),
    out: resolve(packageRoot, values.out ?? '.results'),
    keep: values.keep === true,
    small: values.small === true,
  }
}

const median = (numbers: readonly number[]): number => {
  const sorted = [...numbers].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return (
    sorted.length === 0 ? 0
    : sorted.length % 2 === 1 ? (sorted[middle] ?? 0)
    : Math.round(((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2)
  )
}

const seconds = (ms: number) => (ms / 1000).toFixed(1)

const sleep = (ms: number) =>
  new Promise<void>((resolveSleep) => {
    setTimeout(resolveSleep, ms)
  })

/**
 * Polls `check` every `POLL_MS` until it gives a value. Rejects with the name of the wait after `limit`.
 */
const until = async <T>(check: () => T | undefined, limit: number, what: string, detail?: () => string): Promise<T> => {
  const end = performance.now() + limit
  for (;;) {
    const value = check()
    if (value !== undefined) {
      return value
    }
    if (performance.now() > end) {
      throw new RunError(`no ${what} in ${String(limit)} ms${detail === undefined ? '' : `. ${detail()}`}`)
    }
    await sleep(POLL_MS)
  }
}

/**
 * Copies the base folders and writes the fixture. The small fixture keeps two scripts and two views.
 */
const makeFolder = async (small: boolean): Promise<string> => {
  mkdirSync(BASE, { recursive: true })
  const root = mkdtempSync(join(BASE, 'run-'))
  cpSync(modelFolder, join(root, 'model'), { recursive: true })
  cpSync(scriptsFolder, join(root, 'wb-scripts'), { recursive: true })
  mkdirSync(join(root, 'wb-views'))
  for (const name of ['AppBar.tsx', 'AppBar.view.json']) {
    cpSync(join(packageRoot, 'src', 'views', name), join(root, 'wb-views', name))
  }
  await writeFixture(root)
  if (small) {
    for (const name of ['Room', 'Guard', 'Hero', 'Door', 'Light', 'Score'].filter((n) => !SMALL_NAMES.includes(n))) {
      for (const file of [
        `scripts/${name}.ts`,
        `scripts/${name}.script.json`,
        `scripts/${name}.script.gen.ts`,
        `views/${name}.tsx`,
        `views/${name}.view.json`,
      ]) {
        rmSync(join(root, 'product', file), { force: true })
      }
    }
  }
  return root
}

/**
 * The calls of the replay. The small replay has 2 reads and 3 writes of `Room`.
 */
const callsOf = (small: boolean) => {
  const calls = fixtureCalls()
  if (!small) {
    return calls
  }
  const room = calls.filter((call) => call.arguments.name === 'Room')
  return [
    ...room.filter((call) => call.tool.startsWith('read')),
    ...room.filter((call) => call.tool === 'writeScript').slice(0, 2),
    ...room.filter((call) => call.tool === 'writeView').slice(0, 1),
  ]
}

/**
 * The ID of the field `mark` of the component type `Score`.
 */
const markField = (): string => {
  for (const [path, text] of Object.entries(wishFixture())) {
    if (path.startsWith('product/model/definitions/')) {
      const definition = JSON.parse(text) as { label: string; fields: { id: string; label: string }[] }
      if (definition.label === 'Score') {
        return definition.fields.find((field) => field.label === 'mark')?.id ?? ''
      }
    }
  }
  return ''
}

const closers: (() => Promise<void> | void)[] = []

const closeAll = async () => {
  for (const close of closers.splice(0).reverse()) {
    try {
      await close()
    } catch {
      // Each close runs.
    }
  }
}

const connect = async (address: string, id: string, kind: 'input' | 'output'): Promise<RemoteLink> => {
  const link = await openLink(await webSocketChannel(new WebSocket(address)), [{ id, kind }])
  closers.push(() => {
    link.close()
  })
  return link
}

const runOnce = async (options: Options, folderOut: { path?: string }): Promise<RunResult> => {
  const root = await makeFolder(options.small)
  folderOut.path = root
  closers.push(() => {
    if (!options.keep) {
      rmSync(root, { recursive: true, force: true })
    }
  })
  const lines: string[] = []
  const calls = callsOf(options.small)
  const workbench: Workbench = await Promise.race([
    startWorkbench({
      model: join(root, 'model'),
      scripts: join(root, 'wb-scripts'),
      views: join(root, 'wb-views'),
      product: join(root, 'product', 'model'),
      productScripts: join(root, 'product', 'scripts'),
      productViews: join(root, 'product', 'views'),
      port: 0,
      hubPort: 0,
      viewTypes: false,
      secretsFile: join(root, 'secrets.json'),
      agent: createScriptedAdapter({ calls, reply: 'done' }),
      log: (line) => {
        lines.push(line)
      },
    }),
    sleep(START_MS).then(() => {
      throw new RunError(`no start of the workbench in ${String(START_MS)} ms`)
    }),
  ])
  closers.push(() => workbench.close())
  const link = await connect(workbench.linkUrl, 'bench', 'input')
  const output = await connect(workbench.linkUrl, 'bench-out', 'output')
  const entryOf = (wish: string): WishEntry | undefined =>
    (output.ports['bench-out'].read().agent as AgentPart | undefined)?.wishes.find((entry) => entry.wish === wish)

  const wish = newWishId()
  const sent = await link.ports.bench.submit(agentInputs.wish({ wish, text: 'replay the calls of the bench case' }))
  if (!sent.ok) {
    throw new RunError(`the wish was refused: ${JSON.stringify(sent)}`)
  }
  const limit = options.small ? SMALL_WISH_MS : FULL_WISH_MS
  const ended = await until(
    () => {
      const entry = entryOf(wish)
      return entry !== undefined && entry.status !== 'running' && entry.status !== 'stopping' ? entry : undefined
    },
    limit,
    'end of the wish',
  )
  if (ended.status !== 'done') {
    throw new RunError(`the wish ended with the status ${ended.status}: ${ended.problem?.message ?? ''}`)
  }
  const file = join(root, 'model', '.wishem', 'wish-times', `${wish}.json`)
  const times = await until(
    () => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as WishTimes) : undefined),
    RECORD_MS,
    'record file of the wish',
  )
  const refused = times.calls.filter((call) => !call.ok)
  if (refused.length > 0) {
    throw new RunError(`${String(refused.length)} calls were refused, the first is ${refused[0]?.tool ?? ''}`)
  }
  const saves = await handSaves(options, workbench, link, lines, root)
  return { changes: ended.changes, times, saves }
}

const handSaves = async (
  options: Options,
  workbench: Workbench,
  link: RemoteLink,
  lines: readonly string[],
  root: string,
): Promise<Save[]> => {
  const started = await link.ports.bench.submit(constructInputs.start('play'))
  if (!started.ok) {
    throw new RunError(`play was refused: ${JSON.stringify(started)}`)
  }
  const address = await until(
    () =>
      /construct play runs, link at (ws:\/\/\S+)/.exec(
        lines.find((line) => line.includes('construct play runs, link at')) ?? '',
      )?.[1],
    PLAY_MS,
    'start of play',
    () => `Last lines:\n${lines.slice(-10).join('\n')}`,
  )
  const play = (await connect(address, 'reader', 'output')).ports.reader
  const field = markField()
  const markOf = (): number | undefined => {
    const found = new RegExp(`"${field}":(\\d+)`).exec(JSON.stringify(play.read().store))?.[1]
    return found === undefined ? undefined : Number(found)
  }
  await until(() => (markOf() === 1000 ? true : undefined), PLAY_MS, 'first state of play with the mark 1000')
  if (process.env.WISHEM_BENCH_HOLD === 'play') {
    // Test-only hold point: play runs, the saves have not started.
    say(`hold: folder ${root} link ${workbench.linkUrl}`)
    await new Promise<never>(() => undefined)
  }
  const path = join(root, 'product', 'scripts', 'Score.ts')
  const saves: Save[] = []
  for (let k = 1; k <= (options.small ? SMALL_SAVES : FULL_SAVES); k++) {
    const text = handSaveText(k)
    const save: Save = {}
    const start = performance.now()
    writeFileSync(`${path}.save`, text)
    renameSync(`${path}.save`, path)
    const code = () =>
      (workbench.hub.read()['product-code'] as Record<string, string> | undefined)?.['scripts/Score.ts']
    for (;;) {
      const now = performance.now() - start
      if (save.codeMs === undefined && code() === text) {
        save.codeMs = now
      }
      if (markOf() === 1000 + k) {
        save.playMs = now
        break
      }
      if (now > SAVE_MS) {
        break
      }
      await sleep(POLL_MS)
    }
    if (save.playMs !== undefined) {
      save.codeMs ??= save.playMs
    }
    saves.push(save)
  }
  return saves
}

const commitOf = (): string => {
  const run = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: packageRoot, encoding: 'utf8' })
  return run.status === 0 ? run.stdout.trim() : 'unknown'
}

const report = (options: Options, results: readonly RunResult[]): number => {
  const rows = results.flatMap((result) => result.times.calls)
  for (const tool of TOOLS) {
    const own = rows.filter((row) => row.tool === tool)
    if (own.length > 0) {
      say(
        `${tool}: ${String(own.length)} calls, median ${String(median(own.map((row) => row.ms)))} ms, max ${String(Math.max(...own.map((row) => row.ms)))} ms, check median ${String(median(own.map((row) => row.checkMs)))} ms`,
      )
    }
  }
  const totals = results.map((result) => result.times.totals)
  say(
    `totals: median total ${seconds(median(totals.map((t) => t.totalMs)))} s, tools ${seconds(median(totals.map((t) => t.toolMs)))} s, checks ${seconds(median(totals.map((t) => t.checkMs)))} s`,
  )
  const saves = results.flatMap((result) => result.saves)
  const codes = saves.flatMap((save) => (save.codeMs === undefined ? [] : [Math.round(save.codeMs)]))
  const plays = saves.flatMap((save) => (save.playMs === undefined ? [] : [Math.round(save.playMs)]))
  const timeouts = saves.filter((save) => save.playMs === undefined).length
  say(
    `hand save: ${String(saves.length)} saves, code median ${String(median(codes))} ms, max ${String(Math.max(0, ...codes))} ms, play median ${String(median(plays))} ms, max ${String(Math.max(0, ...plays))} ms, ${String(timeouts)} timeouts`,
  )
  mkdirSync(options.out, { recursive: true })
  const name = `wish-tools-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}Z.json`
  const path = join(options.out, name)
  writeFileSync(
    path,
    JSON.stringify(
      {
        date: new Date().toISOString(),
        commit: commitOf(),
        small: options.small,
        runs: results.map((result) => ({ changes: result.changes, times: result.times, saves: result.saves })),
      },
      null,
      2,
    ),
  )
  const shown = relative(packageRoot, path)
  say(`result in ${shown.startsWith('..') ? path : shown}`)
  return saves.length > 0 && timeouts === saves.length ? 1 : 0
}

const main = async (): Promise<number> => {
  let options: Options
  try {
    options = parseOptions(process.argv.slice(2))
  } catch (error) {
    if (error instanceof OptionError) {
      say(error.message)
      return 2
    }
    throw error
  }
  const results: RunResult[] = []
  let last: string | undefined
  try {
    for (let run = 1; run <= options.runs; run++) {
      const folder: { path?: string } = {}
      let result: RunResult
      try {
        result = await runOnce(options, folder)
      } catch (error) {
        say(
          `run ${String(run)} of ${String(options.runs)}: failed, ${error instanceof Error ? error.message : String(error)}`,
        )
        return 1
      } finally {
        await closeAll()
        last = folder.path
      }
      say(
        `run ${String(run)} of ${String(options.runs)}: done, ${String(result.changes)} changes, ${String(result.times.calls.length)} calls`,
      )
      results.push(result)
    }
    return report(options, results)
  } finally {
    if (options.keep && last !== undefined) {
      say(`fixture at ${last}`)
    }
  }
}

const stop = () => {
  void closeAll().finally(() => process.exit(1))
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)

main().then(
  (code) => {
    process.exit(code)
  },
  (error: unknown) => {
    console.error(error)
    process.exit(1)
  },
)
