// @vitest-environment node
// Steps 1 to 6 of the test guide of the change 876 (the workbench runs wishes): the workbench with a product, real files,
// real processes, and clients of the link at the address of the page. Steps 1 to 5 run with the scripted adapter through
// the option `agent`. Steps 1, 4, and 6 also run with the Claude adapter and the fake command through `claudeCommand`.
// The page is not part of these tests. Ctrl+C is in the guide by hand.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { agentInputs, newWishId, type AgentAdapter, type AgentPart, type WishEntry } from '@thrashplay/wishem-agent'
import { createScriptedAdapter, type AgentScript } from '@thrashplay/wishem-agent/adapters/scripted'
import { readScriptDigests } from '@thrashplay/wishem-scripts/node'
import { pidEnded } from '@thrashplay/wishem-agent/test-support'
import {
  differences,
  drive,
  leftovers,
  makeGuideFolders,
  read,
  removeGuideFolders,
  save,
  startGuide,
  untilNoProcess,
  type Client,
  type Driven,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'
import { copyFakeScript, FAKE_COMMAND } from '../tests/start-fake.js'

const START_MS = 25_000
const WAIT_MS = 15_000
const RELOAD_MS = 20_000
const TEST_MS = 400_000
const FIXTURES = join(import.meta.dirname, '..', 'tests', 'fixtures', 'agent')
const FAKES = join(import.meta.dirname, '..', '..', 'agent', 'tests', 'fake')
const COLOR_COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const FIRST_COLOR = '#1d4ed8'
const FAKE_COLOR = '#ff00aa'
const REPLY = 'The script Count adds 10 to the count at each tick.'
const BUSY = 'A wish runs. Stop it or wait for its reply.'
const NOT_INSTALLED =
  'The Claude command is not installed, so the agent cannot work. Install Claude Code, log in with "claude auth login", and send the wish again.'

const scriptOf = (name: string) => JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')) as AgentScript

describe('the workbench runs wishes: the test guide', () => {
  let folders: GuideFolders
  let scratch: string
  const guides: Guide[] = []
  const savedEnv = { fake: process.env.WISHEM_FAKE_CLAUDE, path: process.env.PATH }

  beforeEach(() => {
    folders = makeGuideFolders()
    scratch = mkdtempSync(join(tmpdir(), 'wishem-agent-guide-'))
  })

  afterEach(async () => {
    process.env.PATH = savedEnv.path
    if (savedEnv.fake === undefined) {
      delete process.env.WISHEM_FAKE_CLAUDE
    } else {
      process.env.WISHEM_FAKE_CLAUDE = savedEnv.fake
    }
    try {
      for (const guide of guides.splice(0).reverse()) {
        await guide.close()
      }
    } finally {
      const left = await untilNoProcess(folders.root)
      removeGuideFolders(folders)
      rmSync(scratch, { recursive: true, force: true })
      expect(left).toEqual([])
    }
  })

  const start = async (extra: Parameters<typeof startGuide>[1]) => {
    const guide = await startGuide(folders, extra)
    guides.push(guide)
    return { guide, driven: await drive(guide) }
  }

  const scripted = (name: string) => start({ agent: createScriptedAdapter(scriptOf(name)) })

  /**
   * Starts with the fake command. The file `fake` is a copy of the script of the fake with a record.
   */
  const withFake = async (name: string, extra: Parameters<typeof startGuide>[1] = {}) => {
    const copy = copyFakeScript(join(FAKES, name), scratch)
    process.env.WISHEM_FAKE_CLAUDE = copy.script
    return { ...(await start({ claudeCommand: FAKE_COMMAND, ...extra })), record: copy.record }
  }

  const partOf = (client: Client) => client.output.read().agent as AgentPart
  const entryOf = (client: Client, wish: string): WishEntry | undefined =>
    partOf(client).wishes.find((entry) => entry.wish === wish)
  const colorOf = (client: Client) =>
    (
      client.output.read().product as {
        entities: { components: { id: string; fields: Record<string, unknown> }[] }[]
      }
    ).entities
      .flatMap((entity) => entity.components)
      .find((component) => component.id === COLOR_COMPONENT)?.fields[COLOR_FIELD]
  const wroteAfter = (guide: Guide, from: number, ...paths: string[]) =>
    paths.every((path) => guide.syncs.slice(from).some((sync) => [...sync.written, ...sync.removed].includes(path)))
  /**
   * Waits until the write of `state.json` of the product with this color ends.
   */
  const untilStateWritten = (guide: Guide, color: string) =>
    guide.until(
      () => read(join(folders.model, 'state.json')).includes(color) && leftovers(folders.model).length === 0,
      `the color ${color} in state.json`,
      WAIT_MS,
    )
  const recordOf = (record: string) =>
    JSON.parse(readFileSync(record, 'utf8')) as { pid: number; childPid?: number; calls: unknown[] }

  const sendWish = async (driven: Driven, wish: string, text = 'make the color fill flicker') => {
    const result = await driven.workbench.input.submit(agentInputs.wish({ wish, text }))
    expect(result).toMatchObject({ ok: true })
  }

  const untilEnded = (guide: Guide, driven: Driven, wish: string, status: WishEntry['status']) =>
    guide.until(() => entryOf(driven.workbench, wish)?.status === status, `the status ${status} of ${wish}`, WAIT_MS)

  const untilUndo = (guide: Guide, driven: Driven, status: 'done' | 'refused', after: number) =>
    guide.until(
      () => {
        const { undo } = partOf(driven.workbench)
        return undo !== undefined && undo.seq > after && undo.status === status
      },
      `the undo ${status}`,
      WAIT_MS,
    )

  /**
   * Waits until the wish has `count` accepted inputs of code or model (the hold point of a wish that waits).
   */
  const untilChanges = (guide: Guide, driven: Driven, wish: string, count: number) =>
    guide.until(
      () => driven.workbench.applied.filter((input) => input.source === wish).length >= count,
      `${String(count)} inputs of ${wish}`,
      WAIT_MS,
    )

  /**
   * Waits until `play` runs the scripts that are in the folder now (a reload of an earlier change does not count).
   */
  const untilLoaded = async (guide: Guide, driven: Driven) => {
    const { digest } = await readScriptDigests(folders.scripts)
    await guide.until(
      () => (driven.play.output.read().update as { digest: string } | undefined)?.digest === digest,
      'the scripts of the folder in play',
      RELOAD_MS,
    )
  }

  /**
   * Step 1: a wish with the three changes of the script `flicker`.
   */
  const step1 = async (guide: Guide, driven: Driven, wish: string) => {
    const countTs = join(folders.scripts, 'Count.ts')
    const from = guide.syncs.length
    expect(read(countTs)).toContain('count + 1 }')
    await sendWish(driven, wish)
    await untilEnded(guide, driven, wish, 'done')
    expect(guide.lines).toContain(`wishem: agent: wish ${wish} started`)
    expect(guide.lines).toContain(`wishem: agent: wish ${wish} done, 3 changes`)
    expect(entryOf(driven.workbench, wish)).toMatchObject({ status: 'done', changes: 3, reply: REPLY })
    expect(colorOf(driven.workbench)).toBe(FAKE_COLOR)
    await untilStateWritten(guide, FAKE_COLOR)
    await guide.until(
      () => wroteAfter(guide, from, 'scripts/Count.ts', 'scripts/Hold.ts', 'scripts/Hold.script.json'),
      'the files of the wish',
      WAIT_MS,
    )
    expect(read(countTs)).toContain('count + 10 }')
    expect(existsSync(join(folders.scripts, 'Hold.ts'))).toBe(true)
    await untilLoaded(guide, driven)
    expect(await driven.advance()).toBe(10)
  }

  it('the scripts of the guide hold the same calls for the scripted adapter and for the fake', () => {
    for (const name of ['flicker.json', 'wait.json']) {
      const fake = JSON.parse(readFileSync(join(FAKES, name), 'utf8')) as { calls: unknown }
      expect(fake.calls).toEqual(scriptOf(name).calls)
    }
  })

  it(
    'steps 1, 2, 3 with the scripted adapter: a wish, a refused undo, and the undo with includeLater',
    { timeout: TEST_MS },
    async () => {
      const { guide, driven } = await scripted('flicker.json')
      const { lines, syncs } = guide
      const countTs = join(folders.scripts, 'Count.ts')
      const firstCount = read(countTs)
      expect(colorOf(driven.workbench)).toBe(FIRST_COLOR)

      // Step 1.
      const W1 = newWishId()
      await step1(guide, driven, W1)

      // Step 2: a hand edit, then an undo that names it.
      const edited = read(countTs).replace('count + 10 }', 'count + 100 }')
      save(countTs, edited)
      await guide.until(
        () =>
          driven.workbench.applied.some(
            (input) =>
              input.type === 'product-code/set-files' &&
              input.source !== W1 &&
              (input.payload as { files: Record<string, string> }).files['scripts/Count.ts'] === edited,
          ),
        'the hand edit in the record',
        WAIT_MS,
      )
      const handEdit = driven.workbench.applied.find(
        (input) =>
          input.type === 'product-code/set-files' &&
          input.source !== W1 &&
          (input.payload as { files: Record<string, string> }).files['scripts/Count.ts'] === edited,
      )
      expect(await driven.workbench.input.submit(agentInputs.undo())).toMatchObject({ ok: true })
      await untilUndo(guide, driven, 'refused', 0)
      expect(partOf(driven.workbench).undo).toMatchObject({
        status: 'refused',
        problem:
          'The undo also removes 1 later change that the wish did not make: product: scripts/Count.ts. Send the undo with includeLater to remove it. A copy of each code file stays in .wishem/replaced/.',
        laterSeqs: [handEdit?.seq],
      })
      expect(read(countTs)).toBe(edited)

      // Step 3: the undo with includeLater.
      const refusedSeq = partOf(driven.workbench).undo?.seq ?? 0
      const from = syncs.length
      expect(
        await driven.workbench.input.submit(agentInputs.undo({ includeLater: [handEdit?.seq ?? 0] })),
      ).toMatchObject({ ok: true })
      await untilUndo(guide, driven, 'done', refusedSeq)
      await guide.until(
        () => wroteAfter(guide, from, 'scripts/Count.ts', 'scripts/Hold.ts', 'scripts/Hold.script.json'),
        'the files after the undo',
        WAIT_MS,
      )
      await untilStateWritten(guide, FIRST_COLOR)
      expect(read(countTs)).toBe(firstCount)
      expect(existsSync(join(folders.scripts, 'Hold.ts'))).toBe(false)
      expect(existsSync(join(folders.scripts, 'Hold.script.json'))).toBe(false)
      expect(colorOf(driven.workbench)).toBe(FIRST_COLOR)
      const replacedLine = lines.findLast((line) =>
        line.startsWith('wishem: product: the rewind replaced hand edits of scripts/Count.ts. They are in '),
      )
      const replacedFolder =
        /\. They are in (.*)\. A rewind to \d+ restores them\.$/.exec(replacedLine ?? '')?.[1] ?? ''
      expect(replacedFolder).toContain(join(folders.model, '.wishem', 'replaced'))
      expect(read(join(replacedFolder, 'scripts', 'Count.ts'))).toBe(edited)
      expect(entryOf(driven.workbench, W1)).toMatchObject({ status: 'done', changes: 3 })
      expect(entryOf(driven.workbench, W1)?.undone).toBeGreaterThan(0)
      expect(differences(folders)).toEqual([])

      // A wish W3 and one undo give the same result with no refusal.
      const W3 = newWishId()
      await step1(guide, driven, W3)
      const undoFrom = syncs.length
      const lastUndo = partOf(driven.workbench).undo?.seq ?? 0
      expect(await driven.workbench.input.submit(agentInputs.undo())).toMatchObject({ ok: true })
      await untilUndo(guide, driven, 'done', lastUndo)
      await guide.until(
        () => wroteAfter(guide, undoFrom, 'scripts/Count.ts', 'scripts/Hold.ts', 'scripts/Hold.script.json'),
        'the files after the second undo',
        WAIT_MS,
      )
      expect(read(countTs)).toBe(firstCount)
      expect(existsSync(join(folders.scripts, 'Hold.ts'))).toBe(false)
      expect(colorOf(driven.workbench)).toBe(FIRST_COLOR)
      expect(entryOf(driven.workbench, W3)?.undone).toBeGreaterThan(0)
    },
  )

  it(
    'steps 4 and 5 with the scripted adapter: a busy refusal, a stop, an undo, and the stop of the workbench',
    { timeout: TEST_MS },
    async () => {
      const { guide, driven } = await scripted('wait.json')
      const countTs = join(folders.scripts, 'Count.ts')
      const firstCount = read(countTs)

      // Step 4.
      const W2 = newWishId()
      const from = guide.syncs.length
      await sendWish(driven, W2)
      await untilChanges(guide, driven, W2, 1)
      await guide.until(() => wroteAfter(guide, from, 'scripts/Count.ts'), 'the file of the write', WAIT_MS)
      expect(await driven.workbench.input.submit(agentInputs.wish({ wish: newWishId(), text: 'again' }))).toMatchObject(
        {
          ok: false,
          problems: [{ message: BUSY }],
        },
      )
      expect(await driven.workbench.input.submit(agentInputs.stop(W2))).toMatchObject({ ok: true })
      await untilEnded(guide, driven, W2, 'stopped')
      expect(guide.lines).toContain(`wishem: agent: wish ${W2} stopped, 1 change`)
      expect(read(countTs)).toContain('count + 10 }')
      const undoFrom = guide.syncs.length
      expect(await driven.workbench.input.submit(agentInputs.undo())).toMatchObject({ ok: true })
      await untilUndo(guide, driven, 'done', 0)
      await guide.until(() => wroteAfter(guide, undoFrom, 'scripts/Count.ts'), 'the file after the undo', WAIT_MS)
      expect(read(countTs)).toBe(firstCount)

      // Step 5: the stop of the workbench during a wish.
      const W4 = newWishId()
      await sendWish(driven, W4)
      await untilChanges(guide, driven, W4, 1)
      await guide.close()
      guides.pop()
      expect(await untilNoProcess(folders.root)).toEqual([])
    },
  )

  it('the option agentModel gives the model to the Claude command with --model', { timeout: TEST_MS }, async () => {
    const { guide, driven, record } = await withFake('flicker.json', { agentModel: 'model-x' })
    await step1(guide, driven, newWishId())
    const argv = (JSON.parse(readFileSync(record, 'utf8')) as { argv: string[] }).argv
    expect(argv.slice(argv.indexOf('--model'), argv.indexOf('--model') + 2)).toEqual(['--model', 'model-x'])
  })

  it(
    'WISHEM_AGENT_MODEL gives the model to the Claude command with --model when the option agentModel is not set',
    { timeout: TEST_MS },
    async () => {
      const saved = process.env.WISHEM_AGENT_MODEL
      process.env.WISHEM_AGENT_MODEL = 'model-env'
      try {
        const { guide, driven, record } = await withFake('flicker.json')
        await step1(guide, driven, newWishId())
        const argv = (JSON.parse(readFileSync(record, 'utf8')) as { argv: string[] }).argv
        expect(argv.slice(argv.indexOf('--model'), argv.indexOf('--model') + 2)).toEqual(['--model', 'model-env'])
      } finally {
        if (saved === undefined) {
          delete process.env.WISHEM_AGENT_MODEL
        } else {
          process.env.WISHEM_AGENT_MODEL = saved
        }
      }
    },
  )

  it('step 1 with the Claude adapter and the fake command', { timeout: TEST_MS }, async () => {
    const { guide, driven, record } = await withFake('flicker.json')
    const W1 = newWishId()
    await step1(guide, driven, W1)
    const fake = recordOf(record)
    expect(pidEnded(fake.pid)).toBe(true)
    expect(fake.calls).toHaveLength(3)
  })

  it(
    'step 4 with the Claude adapter, and the stop of the workbench during a wish of the fake',
    { timeout: TEST_MS },
    async () => {
      const { guide, driven, record } = await withFake('wait.json')
      const countTs = join(folders.scripts, 'Count.ts')
      const firstCount = read(countTs)
      const W2 = newWishId()
      const from = guide.syncs.length
      await sendWish(driven, W2)
      await untilChanges(guide, driven, W2, 1)
      await guide.until(() => wroteAfter(guide, from, 'scripts/Count.ts'), 'the file of the write', WAIT_MS)
      const fake = recordOf(record)
      expect(pidEnded(fake.pid)).toBe(false)
      expect(await driven.workbench.input.submit(agentInputs.wish({ wish: newWishId(), text: 'again' }))).toMatchObject(
        {
          ok: false,
          problems: [{ message: BUSY }],
        },
      )
      expect(await driven.workbench.input.submit(agentInputs.stop(W2))).toMatchObject({ ok: true })
      await untilEnded(guide, driven, W2, 'stopped')
      expect(guide.lines).toContain(`wishem: agent: wish ${W2} stopped, 1 change`)
      expect(pidEnded(fake.pid)).toBe(true)
      expect(read(countTs)).toContain('count + 10 }')
      expect(await driven.workbench.input.submit(agentInputs.undo())).toMatchObject({ ok: true })
      await untilUndo(guide, driven, 'done', 0)
      await guide.until(() => read(countTs) === firstCount, 'the file after the undo', WAIT_MS)

      // The stop of the workbench during a wish.
      const W5 = newWishId()
      await sendWish(driven, W5)
      await untilChanges(guide, driven, W5, 1)
      const second = recordOf(record)
      expect(second.pid).not.toBe(fake.pid)
      expect(pidEnded(second.pid)).toBe(false)
      await guide.close()
      guides.pop()
      expect(pidEnded(second.pid)).toBe(true)
      expect(await untilNoProcess(folders.root)).toEqual([])
    },
  )

  it('the stop of the workbench ends the agent before it closes the tool server', { timeout: TEST_MS }, async () => {
    const events: string[] = []
    const started = Promise.withResolvers<undefined>()
    const adapter: AgentAdapter = {
      name: 'held',
      run: (_request, { signal }) =>
        new Promise((resolve) => {
          signal.addEventListener('abort', () => {
            events.push('agent ended')
            resolve({ ok: false, stopped: true })
          })
          started.resolve(undefined)
        }),
    }
    const { guide, driven } = await start({ agent: adapter })
    const { tools } = guide.workbench
    const close = tools.close.bind(tools)
    tools.close = () => {
      events.push('tool server closed')
      return close()
    }
    await sendWish(driven, newWishId())
    await started.promise
    await guide.close()
    guides.pop()
    expect(events).toEqual(['agent ended', 'tool server closed'])
  })

  it(
    'step 6: no Claude command in the path gives a failed entry, and the workbench runs on',
    { timeout: TEST_MS },
    async () => {
      const { guide, driven } = await start({})
      const empty = mkdtempSync(join(scratch, 'path-'))
      const W6 = newWishId()
      process.env.PATH = empty
      try {
        await sendWish(driven, W6)
        await untilEnded(guide, driven, W6, 'failed')
      } finally {
        process.env.PATH = savedEnv.path
      }
      expect(entryOf(driven.workbench, W6)).toMatchObject({
        status: 'failed',
        problem: { code: 'not-installed', message: NOT_INSTALLED },
      })
      expect(guide.lines).toContain(`wishem: agent: wish ${W6} failed: ${NOT_INSTALLED}`)
      expect(await driven.advance()).toBe(1)
    },
  )
})
