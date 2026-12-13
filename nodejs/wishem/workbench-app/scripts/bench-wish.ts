// Times a wish and a hand save on a fixture game (#2136, #2269). Options: --runs --out --keep --small --fixture --adapter
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { agentInputs, newWishId, type AgentPart, type WishEntry, type WishTimes } from '@thrashplay/wishem-agent'
import { createScriptedAdapter } from '@thrashplay/wishem-agent/adapters/scripted'
import {
  largeGameCalls,
  largeGameDefinitions,
  largeGameHandSave,
  LARGE_GAME_WISH,
  writeLargeGame,
} from '@thrashplay/wishem-agent/fixtures/large-game'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import { openLink, webSocketChannel, type RemoteLink } from '@thrashplay/wishem-hub'
import { modelFolder, scriptsFolder } from '@thrashplay/wishem-workbench'
import { median, readCodeBytes, readShare, type ReadShare } from '../src/bench/read-share.ts'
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
const CLAUDE_WISH_MS = 1_800_000
const SCRIPT_WISH = 'replay the calls of the bench case'
const TOOLS = ['readScript', 'readView', 'writeScript', 'writeView']

interface Options {
  runs: number
  out: string
  keep: boolean
  small: boolean
  fixture: 'test' | 'large'
  adapter: 'scripted' | 'claude'
  claudeCommand?: string[]
}

interface Save {
  codeMs?: number
  playMs?: number
}

interface RunResult {
  changes: number
  times: WishTimes
  saves: Save[]
  share?: ReadShare
  codeBytes: { read: number; project: number }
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
        fixture: { type: 'string' },
        adapter: { type: 'string' },
      },
    }))
  } catch (error) {
    throw new OptionError(error instanceof Error ? error.message : String(error))
  }
  const text = values.runs ?? '3'
  if (!/^[1-9][0-9]{0,5}$/.test(text)) {
    throw new OptionError(`the number of runs ${text} is not a whole number of 1 or more`)
  }
  const fixture = values.fixture ?? 'test'
  if (fixture !== 'test' && fixture !== 'large') {
    throw new OptionError(`the fixture ${fixture} is not test or large`)
  }
  const adapter = values.adapter ?? 'scripted'
  if (adapter !== 'scripted' && adapter !== 'claude') {
    throw new OptionError(`the adapter ${adapter} is not scripted or claude`)
  }
  if (values.small === true && fixture === 'large') {
    throw new OptionError('--small works only with the fixture test')
  }
  return {
    runs: Number(text),
    out: resolve(packageRoot, values.out ?? '.results'),
    keep: values.keep === true,
    small: values.small === true,
    fixture,
    adapter,
    ...(adapter === 'claude' ? claudeCommandOf() : {}),
  }
}

/**
 * The test-only command of the Claude adapter: `WISHEM_BENCH_CLAUDE_COMMAND`, a JSON array of strings.
 */
const claudeCommandOf = (): { claudeCommand?: string[] } => {
  const text = process.env.WISHEM_BENCH_CLAUDE_COMMAND
  if (text === undefined || text === '') {
    return {}
  }
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    value = undefined
  }
  if (!Array.isArray(value) || value.length === 0 || !value.every((item) => typeof item === 'string')) {
    throw new OptionError('WISHEM_BENCH_CLAUDE_COMMAND is not a JSON array of strings')
  }
  return { claudeCommand: value }
}

const medianMs = (numbers: readonly number[]): number => Math.round(median(numbers))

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
const makeFolder = async (options: Options): Promise<string> => {
  const { small } = options
  mkdirSync(BASE, { recursive: true })
  const root = mkdtempSync(join(BASE, 'run-'))
  cpSync(modelFolder, join(root, 'model'), { recursive: true })
  cpSync(scriptsFolder, join(root, 'wb-scripts'), { recursive: true })
  mkdirSync(join(root, 'wb-views'))
  for (const name of ['AppBar.tsx', 'AppBar.view.json']) {
    cpSync(join(packageRoot, 'src', 'views', name), join(root, 'wb-views', name))
  }
  if (options.fixture === 'large') {
    await writeLargeGame(root)
  } else {
    await writeFixture(root)
  }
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
const callsOf = (options: Options) => {
  if (options.fixture === 'large') {
    return largeGameCalls()
  }
  const calls = fixtureCalls()
  if (!options.small) {
    return calls
  }
  const room = calls.filter((call) => call.arguments.name === 'Room')
  return [
    ...room.filter((call) => call.tool.startsWith('read')),
    ...room.filter((call) => call.tool === 'writeScript').slice(0, 2),
    ...room.filter((call) => call.tool === 'writeView').slice(0, 1),
  ]
}

interface Saved {
  script: string
  field: string
}

/**
 * The script of the hand saves and the ID of its first field: `Score` and `mark`, or `Trap` and `damage`.
 */
const savedOf = (fixture: Options['fixture']): Saved => {
  const definitions =
    fixture === 'large' ? largeGameDefinitions() : (
      Object.entries(wishFixture())
        .filter(([path]) => path.startsWith('product/model/definitions/'))
        .map(([, text]) => JSON.parse(text) as { label: string; fields: { id: string; label: string }[] })
    )
  const script = fixture === 'large' ? 'Trap' : 'Score'
  const label = fixture === 'large' ? 'damage' : 'mark'
  const field = definitions.find((definition) => definition.label === script)?.fields.find((f) => f.label === label)
  return { script, field: field?.id ?? '' }
}

/**
 * The sum of the UTF-8 bytes of the scripts, the views, and the helper files of the product.
 */
const projectBytes = (root: string): number => {
  let total = 0
  for (const folder of ['scripts', 'views']) {
    const directory = join(root, 'product', folder)
    if (!existsSync(directory)) {
      continue
    }
    for (const name of readdirSync(directory)) {
      if (/\.tsx?$/.test(name) && !name.includes('.gen.')) {
        total += statSync(join(directory, name)).size
      }
    }
  }
  return total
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
  const root = await makeFolder(options)
  folderOut.path = root
  closers.push(() => {
    if (!options.keep) {
      rmSync(root, { recursive: true, force: true })
    }
  })
  const lines: string[] = []
  const calls = callsOf(options)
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
      ...(options.adapter === 'claude' ?
        options.claudeCommand === undefined ?
          {}
        : { claudeCommand: options.claudeCommand }
      : { agent: createScriptedAdapter({ calls, reply: 'done' }) }),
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
  const sent = await link.ports.bench.submit(
    agentInputs.wish({ wish, text: options.adapter === 'claude' ? LARGE_GAME_WISH : SCRIPT_WISH }),
  )
  if (!sent.ok) {
    throw new RunError(`the wish was refused: ${JSON.stringify(sent)}`)
  }
  if (process.env.WISHEM_BENCH_HOLD === 'wish') {
    // Test-only hold point: the wish is sent, it has not ended.
    say(`hold: folder ${root} link ${workbench.linkUrl}`)
    await new Promise<never>(() => undefined)
  }
  const limit =
    options.adapter === 'claude' ? CLAUDE_WISH_MS
    : options.small ? SMALL_WISH_MS
    : FULL_WISH_MS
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
  if (options.adapter === 'claude' && ended.changes < 1) {
    throw new RunError('the wish made no change')
  }
  const refused = options.adapter === 'scripted' ? times.calls.filter((call) => !call.ok) : []
  if (refused.length > 0) {
    throw new RunError(`${String(refused.length)} calls were refused, the first is ${refused[0]?.tool ?? ''}`)
  }
  const codeBytes = { read: readCodeBytes(times), project: projectBytes(root) }
  const share = readShare(times)
  const saves = options.adapter === 'scripted' ? await handSaves(options, workbench, link, lines, root) : []
  return { changes: ended.changes, times, saves, codeBytes, ...(share === undefined ? {} : { share }) }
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
  const { script, field } = savedOf(options.fixture)
  const markOf = (): number | undefined => {
    const found = new RegExp(`"${field}":(\\d+)`).exec(JSON.stringify(play.read().store))?.[1]
    return found === undefined ? undefined : Number(found)
  }
  await until(
    () =>
      options.fixture === 'large' ?
        markOf() === undefined ?
          undefined
        : true
      : markOf() === 1000 ? true
      : undefined,
    PLAY_MS,
    'first state of play',
  )
  if (process.env.WISHEM_BENCH_HOLD === 'play') {
    // Test-only hold point: play runs, the saves have not started.
    say(`hold: folder ${root} link ${workbench.linkUrl}`)
    await new Promise<never>(() => undefined)
  }
  const path = join(root, 'product', 'scripts', `${script}.ts`)
  const saves: Save[] = []
  for (let k = 1; k <= (options.small ? SMALL_SAVES : FULL_SAVES); k++) {
    const text = options.fixture === 'large' ? largeGameHandSave(k) : handSaveText(k)
    const save: Save = {}
    const start = performance.now()
    writeFileSync(`${path}.save`, text)
    renameSync(`${path}.save`, path)
    const code = () =>
      (workbench.hub.read()['product-code'] as Record<string, string> | undefined)?.[`scripts/${script}.ts`]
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
        `${tool}: ${String(own.length)} calls, median ${String(medianMs(own.map((row) => row.ms)))} ms, max ${String(Math.max(...own.map((row) => row.ms)))} ms, check median ${String(medianMs(own.map((row) => row.checkMs)))} ms`,
      )
    }
  }
  const totals = results.map((result) => result.times.totals)
  say(
    `totals: median total ${seconds(medianMs(totals.map((t) => t.totalMs)))} s, tools ${seconds(medianMs(totals.map((t) => t.toolMs)))} s, checks ${seconds(medianMs(totals.map((t) => t.checkMs)))} s`,
  )
  const saves = results.flatMap((result) => result.saves)
  if (options.adapter === 'scripted') {
    const codes = saves.flatMap((save) => (save.codeMs === undefined ? [] : [Math.round(save.codeMs)]))
    const plays = saves.flatMap((save) => (save.playMs === undefined ? [] : [Math.round(save.playMs)]))
    const timeouts = saves.filter((save) => save.playMs === undefined).length
    say(
      `hand save: ${String(saves.length)} saves, code median ${String(medianMs(codes))} ms, max ${String(Math.max(0, ...codes))} ms, play median ${String(medianMs(plays))} ms, max ${String(Math.max(0, ...plays))} ms, ${String(timeouts)} timeouts`,
    )
  }
  const shares = results.flatMap((result) => (result.share === undefined ? [] : [result.share]))
  if (shares.length === 0) {
    say('read share: no turns')
  } else {
    const percent = (pick: (share: ReadShare) => number) => `${(median(shares.map(pick)) * 100).toFixed(1)} %`
    say(
      `read share: median time ${percent((share) => share.timeShare)}, input tokens ${percent((share) => share.tokenShare)}, after-read time ${percent((share) => share.afterReadTimeShare)}, after-read input tokens ${percent((share) => share.afterReadTokenShare)}, ${String(shares.length)} runs, ${String(shares.reduce((total, share) => total + share.turnsWithNoTokens, 0))} turns with no tokens`,
    )
  }
  say(
    `code bytes: read median ${String(medianMs(results.map((result) => result.codeBytes.read)))}, project ${String(medianMs(results.map((result) => result.codeBytes.project)))}`,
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
        fixture: options.fixture,
        adapter: options.adapter,
        runs: results.map((result) => ({
          changes: result.changes,
          times: result.times,
          saves: result.saves,
          share: result.share,
          codeBytes: result.codeBytes,
        })),
      },
      null,
      2,
    ),
  )
  const shown = relative(packageRoot, path)
  say(`result in ${shown.startsWith('..') ? path : shown}`)
  return saves.length > 0 && saves.every((save) => save.playMs === undefined) ? 1 : 0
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
