// @vitest-environment node
/// <reference types="node" />
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createModelHost, readCriteriaFile, type ModelHost } from '@thrashplay/wishem-construct-manager/node'
import type { Id, ImageItem } from '@thrashplay/wishem-core'
import {
  SEND_INPUT,
  taskOptions,
  type LoadedScript,
  type ModelRequest,
  type PngImage,
  type PropValue,
  type TaskModel,
} from '@thrashplay/wishem-scripts'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { png } from '@thrashplay/wishem-scripts/png'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  checkSystemText,
  CRITERIA_MARKER,
  contactSheet,
  judgeSystemText,
  setJudgeSystemText,
} from '../stages/judge-core.js'
import { builtInDefinitions } from './definitions.js'
import { FILE_TYPE, JUDGE_TYPE, SET_JUDGE_TYPE } from './ids.js'
import {
  CRITERIA_MARKER as NODE_MARKER,
  checkSystemText as nodeCheckText,
  judgeFixedTexts,
  judgeSystemText as nodeJudgeText,
  loadJudge,
  readStageFiles,
  setJudgeSystemText as nodeSetText,
  stagesFolder,
} from './node.js'
import { stageTypesOf } from './stage-types.js'
import { createTestHub, pipelineComponent, shipIds, stageComponent, stageTypes, type Execute } from './test/hub.js'

type Props = Record<string, PropValue>

const CRITERIA = 'fake criteria: a red square scores high'
const FAKE_COMMAND = fileURLToPath(
  new URL('../node_modules/@thrashplay/wishem-fake-image-service/bin/wishem-fake-claude.js', import.meta.url),
)

// The expected time of one fake ask is 0.3 s, and a test of 20 asks takes 6 s. Each wait is more than 3 times that.
const WAIT_MS = 30_000
const TEST_TIMEOUT = 90_000
const TIME_LIMIT_SECONDS = 3600
const NOT_PNG = 'The picture is not a PNG file.'
const NO_CRITERIA = 'The model service has no criteria.'

const realTimeout = setTimeout

const sha = (text: string): string => createHash('sha256').update(text).digest('hex')
const hashOf = (data: Uint8Array) => `sha256-${sha(Buffer.from(data).toString('latin1'))}`
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])

/**
 * A PNG of one color. Each `seed` gives other bytes.
 */
const solid = (seed: number, side = 8): PngImage => ({
  width: side,
  height: side,
  data: new Uint8Array(Array.from({ length: side * side }, () => [seed, 0, 0, 255]).flat()),
})

const within = async <T>(promise: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = realTimeout(() => {
          reject(new Error(`no result in ${WAIT_MS} ms`))
        }, WAIT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * A byte storage in memory.
 */
const storage = () => {
  const held = new Map<string, Uint8Array>()
  const hold = (data: Uint8Array): string => {
    const hash = hashOf(data)
    held.set(hash, data)
    return hash
  }
  return {
    bytes: {
      put: (data: Uint8Array) => Promise.resolve(hold(data)),
      get: (hash: string) => Promise.resolve(held.get(hash)),
    },
    hold,
    png: (image: PngImage) => hold(png.encode(image)),
  }
}

const folders: string[] = []
const hosts: ModelHost[] = []

afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(hosts.splice(0).map((host) => host.stop()))
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

interface Setup {
  host: ModelHost
  fakeLog: () => Promise<{ model: string; images: number; system: string }[]>
  modelLog: () => Promise<string>
  folder: string
}

/**
 * A model host with the fake model command and the fake criteria file. `queue` has the lines of the fake answer queue.
 */
const startHost = async (
  options: { criteria?: boolean; criteriaText?: string; queue?: readonly string[] } = {},
): Promise<Setup> => {
  const folder = await mkdtemp(join(tmpdir(), 'judge-stages-'))
  folders.push(folder)
  const criteriaFile = join(folder, 'criteria.txt')
  await writeFile(criteriaFile, options.criteriaText ?? CRITERIA)
  const queue = join(folder, 'queue.txt')
  await writeFile(queue, (options.queue ?? []).map((line) => `${JSON.stringify(line)}\n`).join(''))
  const fake = join(folder, 'fake.log')
  const log = join(folder, 'model.log')
  const host = createModelHost({
    command: [process.execPath, FAKE_COMMAND],
    ...(options.criteria === false ? {} : { criteria: await readCriteriaFile(criteriaFile) }),
    fixedTexts: await judgeFixedTexts(),
    log,
    env: { WISHEM_FAKE_CLAUDE_LOG: fake, WISHEM_FAKE_CLAUDE_QUEUE: queue },
  })
  hosts.push(host)
  const lines = async (file: string) => (await readFile(file, 'utf8').catch(() => '')).trim()
  return {
    host,
    folder,
    modelLog: () => lines(log),
    fakeLog: async () =>
      (await lines(fake))
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => JSON.parse(line) as { model: string; images: number; system: string }),
  }
}

let scripts: readonly LoadedScript[]
const scriptNamed = (name: string) => scripts.find((script) => script.name === name) as LoadedScript
const judge = () => scriptNamed('Judge')

beforeAll(async () => {
  scripts = await loadScripts(stagesFolder)
})

const item = (image: string): ImageItem => ({ image, notes: {} })

interface RunOptions {
  signal?: AbortSignal
  /**
   * Called after the answer of each ask, with the number of asks so far.
   */
  onAsk?: (count: number) => void
  /**
   * The code hash of the stage type.
   */
  code?: string
  /**
   * The script to run. Default: `Judge`.
   */
  script?: string
}

/**
 * Calls the handler `run` of `Judge` with a fake task context whose model service is `host`.
 */
const execute = (store: ReturnType<typeof storage>, host: ModelHost | undefined, options: RunOptions = {}) => {
  const progress: string[] = []
  const asked: ModelRequest[] = []
  const signal = options.signal ?? new AbortController().signal
  const model: TaskModel | undefined =
    host === undefined ? undefined : (
      {
        criteriaMark: host.criteriaMark,
        ask: async (request) => {
          asked.push(request)
          const answer = await host.ask(request, signal)
          options.onAsk?.(asked.length)
          return answer
        },
      }
    )
  const script = scriptNamed(options.script ?? 'Judge')
  const handler = script.handlers.run as unknown as (props: Props, context: unknown) => Promise<Props>
  const run = (props: Props, component: Id = 'c_1') =>
    handler(props, {
      sidecar: { props: Object.keys(script.props), stage: script.stage, code: options.code ?? '' },
      event: { type: 'run', values: {} },
      self: { component, entity: shipIds.entity, componentType: script.componentType },
      bytes: store.bytes,
      secrets: {},
      ...(model === undefined ? {} : { model }),
      signal,
      progress: (message: string) => progress.push(message),
      fetch: () => Promise.reject(new Error('No network.')),
      ref: () => undefined,
      entitiesWith: () => [],
    })
  return { run, progress, asked }
}

const runsOf = (result: Props) => result.runs as readonly ImageItem[]
const outputOf = (result: Props) => (result.output as readonly ImageItem[]).map((each) => each.image)
const notesOf = (result: Props, image: string) => runsOf(result).find((each) => each.image === image)?.notes

describe('the stage type Judge', () => {
  it('has the script, the definition, and the sidecar of a judge', () => {
    const definition = builtInDefinitions.find(({ label }) => label === 'Judge')
    expect(definition?.id).toBe(JUDGE_TYPE)
    expect(judge().componentType).toBe(JUDGE_TYPE)
    expect(judge().props).toEqual(Object.fromEntries((definition?.fields ?? []).map(({ label, id }) => [label, id])))
    expect((definition?.fields ?? []).slice(9).map(({ label, type }) => `${label}:${type}`)).toEqual([
      'samples:number',
      'model:string',
      'checkModel:string',
    ])
    expect(judge().stage).toEqual({ each: true, action: 'Judge' })
    expect(judge().model).toBe(true)
    expect(judge().secrets).toBeUndefined()
  })

  it('has a task with a time limit of 3600 seconds and the option partial', () => {
    expect(taskOptions(judge().handlers.run)).toEqual({ timeLimit: TIME_LIMIT_SECONDS, partial: true })
  })

  it('costs money as a stage type', async () => {
    const type = stageTypesOf(await readStageFiles(), builtInDefinitions, true).find(
      ({ componentType }) => componentType === JUDGE_TYPE,
    )
    expect(type).toMatchObject({ label: 'Judge', cost: true, offered: true })
    expect(type?.secrets).toBeUndefined()
  })
})

describe('a judge calls the model service of the task', () => {
  it(
    'sends one ask with one scaled picture and the fixed text, then the leak check, and counts the tokens',
    async () => {
      const { host, fakeLog } = await startHost()
      const store = storage()
      const image = store.png(solid(10))
      const { run, asked } = execute(store, host)

      const result = await within(run({ name: 'Judge', samples: 1, input: [item(image)] }))

      expect(asked).toHaveLength(2)
      expect(asked[0].system).toBe(judgeSystemText(CRITERIA_MARKER))
      expect(asked[1].system).toBe(checkSystemText(CRITERIA_MARKER))
      expect(asked[0].images).toHaveLength(1)
      expect(png.decode(asked[0].images[0])).toMatchObject({ width: 128, height: 128 })
      expect(asked[1].images).toEqual([])
      expect(await fakeLog()).toEqual([
        { model: 'claude-opus-5-5', images: 1, system: sha(judgeSystemText(CRITERIA)) },
        { model: 'claude-haiku-5-5', images: 0, system: sha(checkSystemText(CRITERIA)) },
      ])
      // The fake gives 1000 tokens for each image, 100 for the text, and 50 for the answer.
      expect(notesOf(result, image)).toMatchObject({
        score: 50,
        spread: 0,
        notes: 'fake note',
        tokens: 1300,
        refused: 0,
      })
    },
    TEST_TIMEOUT,
  )

  it('gives the name and the size of the picture in the text of the ask', async () => {
    const { host } = await startHost()
    const store = storage()
    const image = store.png(solid(14))
    const { run, asked } = execute(store, host)

    await within(run({ samples: 1, input: [{ image, notes: { name: 'player-ship' } }] }))

    expect(asked[0].text).toContain('Slot: player-ship. Size: 8 x 8 pixels.')
  })

  it('gives the picture of a judge with the settings of the stage', async () => {
    const { host, fakeLog } = await startHost()
    const store = storage()
    const image = store.png(solid(11))
    const { run } = execute(store, host)

    const result = await within(run({ samples: 2, model: 'model-a', checkModel: 'model-b', input: [item(image)] }))

    expect((await fakeLog()).map(({ model }) => model)).toEqual(['model-a', 'model-a', 'model-b'])
    expect(notesOf(result, image)?.judge).toBe(`j2/model-a/model-b/2/${host.criteriaMark}`)
  })

  it('fails the run when the host has no criteria', async () => {
    const { host } = await startHost({ criteria: false })
    const store = storage()
    const { run } = execute(store, host)

    await expect(within(run({ input: [item(store.png(solid(12)))] }))).rejects.toThrow(NO_CRITERIA)
  })

  it('fails the run when the task has no model service', async () => {
    const store = storage()
    const { run } = execute(store, undefined)

    await expect(run({ input: [item(store.png(solid(13)))] })).rejects.toThrow('The task has no model service.')
  })
})

describe('loadJudge', () => {
  it(
    'gives the same notes and the same judge version as a Judge stage with the same answers',
    async () => {
      const { host } = await startHost()
      const store = storage()
      const picture = solid(31)
      const image = store.png(picture)
      const { run } = execute(store, host)
      const staged = await within(run({ samples: 2, input: [item(image)] }))

      const judging = await loadJudge()
      const [result] = await within(
        judging.judgePictures([{ name: 'Picture 1', picture }], {
          call: (request) => host.ask(request),
          criteriaMark: host.criteriaMark,
          settings: { samples: 2 },
          encode: (p) => png.encode({ width: p.width, height: p.height, data: p.data }),
        }),
      )

      // The stage adds the numbers of the run and of the picture, and the criteria mark.
      const { run: _run, number: _number, criteria: _criteria, ...stagedNotes } = notesOf(staged, image) ?? {}
      expect(judging.notesOfResult(result)).toEqual(stagedNotes)
      expect(result.judge).toBe(`j2/claude-opus-5-5/claude-haiku-5-5/2/${host.criteriaMark}`)
      expect(result.rawRefused).toEqual([])
      expect(await loadJudge()).toBe(judging)
    },
    TEST_TIMEOUT,
  )

  it('exports the marker and the three system texts of the stage files', async () => {
    expect(NODE_MARKER).toBe(CRITERIA_MARKER)
    expect(await nodeJudgeText(CRITERIA)).toBe(judgeSystemText(CRITERIA))
    expect(await nodeSetText(CRITERIA)).toBe(setJudgeSystemText(CRITERIA))
    expect(await nodeCheckText(CRITERIA)).toBe(checkSystemText(CRITERIA))
  })
})

describe('the output of a judge', () => {
  it(
    'gives each of four pictures its own score with one image in each ask, and reports the progress',
    async () => {
      const { host, fakeLog } = await startHost()
      const store = storage()
      const images = [20, 21, 22, 23].map((seed) => store.png(solid(seed)))
      const { run, asked, progress } = execute(store, host)

      const result = await within(run({ name: 'Judge', input: images.map(item) }))

      expect(outputOf(result)).toEqual(images)
      for (const image of images) {
        expect(notesOf(result, image)).toMatchObject({
          score: 50,
          spread: 0,
          notes: 'fake note',
          tokens: 3600,
          refused: 0,
          judge: `j2/claude-opus-5-5/claude-haiku-5-5/3/${host.criteriaMark}`,
        })
      }
      const log = await fakeLog()
      expect(log.filter(({ images: count }) => count === 1)).toHaveLength(12)
      expect(log.filter(({ images: count }) => count === 0)).toHaveLength(4)
      expect(asked.filter(({ images: pictures }) => pictures.length > 1)).toEqual([])
      expect(progress).toEqual(
        [1, 2, 3, 4].flatMap((at) => [1, 2, 3].map((sample) => `Sample ${sample} of 3, picture ${at} of 4`)),
      )
      expect(result.problem).toBeUndefined()
    },
    TEST_TIMEOUT,
  )

  it('joins at most three notes with a bar', async () => {
    const answer = JSON.stringify({ score: 70, notes: ['The outline is thick.', 'The light is flat.'] })
    const { host } = await startHost({ queue: [answer, JSON.stringify({ leak: false, reason: '' })] })
    const store = storage()
    const image = store.png(solid(30))
    const { run } = execute(store, host)

    const result = await within(run({ samples: 1, input: [item(image)] }))

    expect(notesOf(result, image)).toMatchObject({ score: 70, notes: 'The outline is thick. | The light is flat.' })
  })

  it('gives the notes The notes were held back. for a bundle that the leak check refuses three times', async () => {
    const answer = JSON.stringify({ score: 60, notes: ['A note.'] })
    const leak = JSON.stringify({ leak: true, reason: 'A leak.' })
    const { host } = await startHost({ queue: [answer, leak, answer, leak, answer, leak] })
    const store = storage()
    const image = store.png(solid(31))
    const { run } = execute(store, host)

    const result = await within(run({ samples: 1, input: [item(image)] }))

    expect(notesOf(result, image)).toMatchObject({ score: 60, notes: 'The notes were held back.', refused: 3 })
  })

  it('gives the note problem and no score for a picture with too few valid samples', async () => {
    const { host } = await startHost({ queue: ['not json', 'not json'] })
    const store = storage()
    const image = store.png(solid(32))
    const { run } = execute(store, host)

    const result = await within(run({ samples: 1, input: [item(image)] }))

    expect(outputOf(result)).toEqual([image])
    expect(notesOf(result, image)).toMatchObject({ problem: '0 of 1 samples are valid.' })
    expect(notesOf(result, image)).not.toHaveProperty('score')
  })

  it('a second press with other samples gives the new notes', async () => {
    const first = JSON.stringify({ score: 40, notes: ['Old note.'] })
    const second = JSON.stringify({ score: 90, notes: ['New note.'] })
    const ok = JSON.stringify({ leak: false, reason: '' })
    const { host } = await startHost({ queue: [first, ok, second, ok, second, ok] })
    const store = storage()
    const image = store.png(solid(34))
    const { run } = execute(store, host)
    const props = { input: [item(image)] }

    const one = await within(run({ ...props, samples: 1 }))
    const two = await within(run({ ...props, ...one, samples: 2 }))

    expect(notesOf(one, image)).toMatchObject({ score: 40 })
    expect(notesOf(two, image)).toMatchObject({
      score: 90,
      notes: 'New note.',
      judge: `j2/claude-opus-5-5/claude-haiku-5-5/2/${host.criteriaMark}`,
      run: 1,
      number: 1,
    })
    expect(outputOf(two)).toEqual([image])
    expect((two.output as readonly ImageItem[])[0].notes).toMatchObject({ score: 90 })
  })

  it('a press with the same settings after a criteria change judges each picture again, and with the same mark only new ones', async () => {
    const store = storage()
    const [one, two, three] = [51, 52, 53].map((seed) => store.png(solid(seed)))
    const first = await startHost()
    const props = { samples: 1 }
    const before = await within(execute(store, first.host).run({ ...props, input: [item(one), item(two)] }))
    expect(notesOf(before, one)?.criteria).toBe(first.host.criteriaMark)

    const other = await startHost({ criteriaText: 'other fake criteria: a blue square scores high' })
    expect(other.host.criteriaMark).not.toBe(first.host.criteriaMark)
    const again = execute(store, other.host)
    const after = await within(again.run({ ...props, ...before, input: [item(one), item(two)] }))
    expect(again.asked.length).toBeGreaterThan(0)
    for (const image of [one, two]) {
      expect(notesOf(after, image)).toMatchObject({
        criteria: other.host.criteriaMark,
        judge: `j2/claude-opus-5-5/claude-haiku-5-5/1/${other.host.criteriaMark}`,
      })
    }
    expect(outputOf(after)).toEqual([one, two])
    expect((after.output as readonly ImageItem[]).map((each) => each.notes.criteria)).toEqual([
      other.host.criteriaMark,
      other.host.criteriaMark,
    ])

    const same = execute(store, other.host)
    const added = await within(same.run({ ...props, ...after, input: [item(one), item(two), item(three)] }))
    const pictures = same.asked.filter((request) => request.images.length > 0)
    expect(pictures).toHaveLength(1)
    expect(outputOf(added)).toEqual([one, two, three])
  })

  it('a press after a bad answer judges the picture again', async () => {
    const { host } = await startHost({ queue: ['not json', 'not json'] })
    const store = storage()
    const image = store.png(solid(35))
    const { run } = execute(store, host)
    const props = { input: [item(image)], samples: 1 }

    const one = await within(run(props))
    expect(notesOf(one, image)).toMatchObject({ problem: '0 of 1 samples are valid.' })
    const two = await within(run({ ...props, ...one }))

    expect(notesOf(two, image)).toMatchObject({ score: 50 })
    expect(notesOf(two, image)).not.toHaveProperty('problem')
  })

  it('drops a picture that is not a PNG file, and judges the others', async () => {
    const { host } = await startHost()
    const store = storage()
    const jpeg = store.hold(JPEG)
    const image = store.png(solid(33))
    const { run, asked } = execute(store, host)

    const result = await within(run({ samples: 1, input: [item(jpeg), item(image)] }))

    expect(outputOf(result)).toEqual([image])
    expect(notesOf(result, jpeg)).toMatchObject({ dropped: NOT_PNG })
    expect(asked).toHaveLength(2)
  })
})

describe('the time limit and the stop of a judge', () => {
  it(
    'keeps the two judged pictures when the clock passes 3600 seconds after the second of four',
    async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      const control = new AbortController()
      const { host } = await startHost()
      const store = storage()
      const images = [40, 41, 42, 43].map((seed) => store.png(solid(seed)))
      // With one sample, a picture takes 2 asks: the judge and the leak check.
      const { run, asked } = execute(store, host, {
        signal: control.signal,
        onAsk: (count) => {
          if (count === 4) {
            vi.setSystemTime(Date.now() + TIME_LIMIT_SECONDS * 1000)
            control.abort()
          }
        },
      })

      const result = await within(run({ name: 'Judge', samples: 1, input: images.map(item) }))

      expect(asked).toHaveLength(4)
      expect(outputOf(result)).toEqual(images.slice(0, 2))
      expect(notesOf(result, images[0])).toMatchObject({ score: 50, notes: 'fake note' })
      expect(notesOf(result, images[1])).toMatchObject({ score: 50, notes: 'fake note' })
      expect(result.problem).toBe('2 of 4 pictures were judged: The task did not end in 3600 seconds.')
    },
    TEST_TIMEOUT,
  )

  it('fails the run with the stop text when the task is stopped before the first picture is judged', async () => {
    const control = new AbortController()
    control.abort()
    const { host, fakeLog } = await startHost()
    const store = storage()
    const { run } = execute(store, host, { signal: control.signal })

    await expect(within(run({ input: [item(store.png(solid(44)))] }))).rejects.toThrow('The task was stopped.')
    expect(await fakeLog()).toEqual([])
  })

  it('keeps the judged pictures and gives the stop text when a person stops the task', async () => {
    const control = new AbortController()
    const { host } = await startHost()
    const store = storage()
    const images = [45, 46].map((seed) => store.png(solid(seed)))
    const { run } = execute(store, host, {
      signal: control.signal,
      onAsk: (count) => {
        if (count === 2) {
          control.abort()
        }
      },
    })

    const result = await within(run({ samples: 1, input: images.map(item) }))

    expect(outputOf(result)).toEqual([images[0]])
    expect(result.problem).toBe('1 of 2 pictures were judged: The task was stopped.')
  })

  it('keeps the first picture and asks no more when the task is stopped between the asks of the second', async () => {
    const control = new AbortController()
    const { host, fakeLog } = await startHost()
    const store = storage()
    const images = [47, 48].map((seed) => store.png(solid(seed)))
    const { run, asked } = execute(store, host, {
      signal: control.signal,
      onAsk: (count) => {
        if (count === 3) {
          control.abort()
        }
      },
    })

    const result = await within(run({ samples: 1, input: images.map(item) }))

    expect(outputOf(result)).toEqual([images[0]])
    expect(asked).toHaveLength(3)
    expect(await fakeLog()).toHaveLength(3)
    expect(result.problem).toBe('1 of 2 pictures were judged: The task was stopped.')
  })
})

describe('the criteria stay in the host', () => {
  it(
    'puts no criteria text in a result, a progress line, a log, or an error',
    async () => {
      const { host, fakeLog, modelLog } = await startHost()
      const store = storage()
      const images = [50, 51].map((seed) => store.png(solid(seed)))
      const { run, asked, progress } = execute(store, host)

      const result = await within(run({ name: 'Judge', samples: 2, input: images.map(item) }))
      const bad = await startHost({ criteria: false })
      const failure = await within(
        execute(store, bad.host)
          .run({ input: [item(images[0])] })
          .then(
            () => 'no failure',
            (error: unknown) => (error as Error).message,
          ),
      )

      const everything = JSON.stringify([
        result,
        progress,
        failure,
        await fakeLog(),
        await modelLog(),
        asked.map(({ model, system, text }) => ({ model, system, text })),
      ])
      expect(everything).not.toContain('fake criteria')
      expect(everything).not.toContain('red square')
      expect(failure).toBe(NO_CRITERIA)
    },
    TEST_TIMEOUT,
  )
})

describe('a judge in a hub', () => {
  const runInput = (): { type: string; payload: unknown } => ({
    type: SEND_INPUT,
    payload: { component: shipIds.second, name: 'run' },
  })

  /**
   * A hub with the stages `File` and `Judge`: the file feeds one picture to the judge, which has not run. Only the
   * source `test` is a person.
   */
  const setup = async (host: ModelHost) => {
    const store = storage()
    const image = store.png(solid(60))
    const type = stageTypes.find(({ componentType }) => componentType === JUDGE_TYPE)
    const { run } = execute(store, host, { code: type?.code })
    const runs: Id[] = []
    const handle: Execute = ({ component, props, values }) => {
      runs.push(component)
      return run({ ...props, ...values }, component)
    }
    const test = createTestHub({
      ship: {
        stages: [
          stageComponent(FILE_TYPE, shipIds.first, { name: 'File', file: image }),
          stageComponent(JUDGE_TYPE, shipIds.second, { name: 'Judge', samples: 3 }),
          pipelineComponent({ stages: [shipIds.first, shipIds.second] }),
        ],
      },
      execute: { [JUDGE_TYPE]: handle },
      isPerson: (source) => source === 'test',
    })
    test.hub.start()
    test.attach()
    await test.idle()
    await within(test.settled())
    return { test, runs, image }
  }

  it(
    'costs money, runs only for a person, gives the score, and stays current after a restart',
    async () => {
      const { host, fakeLog } = await startHost()
      const { test, runs, image } = await setup(host)

      expect(test.view()?.stages[1]).toMatchObject({ cost: true, outOfDate: true })
      expect(runs).toEqual([])
      expect(await fakeLog()).toEqual([])
      expect((await test.submitAsReconciler(runInput())).ok).toBe(false)

      await test.submit(runInput())
      await within(test.settled())

      const output = test.value(shipIds.second, 'output') as readonly ImageItem[]
      expect(output.map((each) => each.image)).toEqual([image])
      expect(output[0].notes).toMatchObject({ score: 50, notes: 'fake note' })
      const log = await fakeLog()
      expect(log.filter(({ system }) => system === sha(judgeSystemText(CRITERIA)))).toHaveLength(3)
      expect(log.filter(({ system }) => system === sha(checkSystemText(CRITERIA)))).toHaveLength(1)
      expect(test.view()?.stages[1]).toMatchObject({ outOfDate: false })

      await test.restart()
      await within(test.settled())

      expect(test.view()?.stages[1]).toMatchObject({ outOfDate: false })
      expect(runs).toHaveLength(1)
      expect(await fakeLog()).toHaveLength(log.length)
      expect(JSON.stringify(test.hub.record())).not.toContain('fake criteria')
    },
    TEST_TIMEOUT,
  )

  it(
    'fails the task with the text of the missing criteria',
    async () => {
      const { host } = await startHost({ criteria: false })
      const { test } = await setup(host)

      await test.submit(runInput())
      await within(test.settled())

      const tasks = test.state().tasks as Record<Id, { status: string; error: string | null }>
      expect(tasks[shipIds.second]).toMatchObject({ status: 'failed', error: NO_CRITERIA })
    },
    TEST_TIMEOUT,
  )
})

const solidRgba = (width: number, height: number, seed: number) => ({
  width,
  height,
  data: new Uint8Array(Array.from({ length: width * height }, () => [seed, 1, 2, 255]).flat()),
})

const pixel = (sheet: { width: number; data: Uint8Array }, x: number, y: number) =>
  Array.from(sheet.data.subarray((y * sheet.width + x) * 4, (y * sheet.width + x) * 4 + 4))

describe('contactSheet', () => {
  it('puts the pictures in cells of the largest size, 5 in a row, with a gap of 2 transparent pixels', () => {
    const set = Array.from({ length: 7 }, (_each, at) => ({
      name: String(at + 1),
      picture: at === 3 ? solidRgba(6, 5, 40 + at) : solidRgba(4, 4, 40 + at),
    }))

    const sheet = contactSheet(set)

    // The cell is 6 by 5: the width is 5 cells and 4 gaps, the height is 2 cells and 1 gap.
    expect(sheet).toMatchObject({ width: 38, height: 12 })
    expect(sheet.data).toHaveLength(38 * 12 * 4)
    // The picture 1 is at the top left of its cell, the picture 2 is in the cell of column 1.
    expect(pixel(sheet, 0, 0)).toEqual([40, 1, 2, 255])
    expect(pixel(sheet, 3, 3)).toEqual([40, 1, 2, 255])
    expect(pixel(sheet, 4, 0)).toEqual([0, 0, 0, 0])
    expect(pixel(sheet, 8, 0)).toEqual([41, 1, 2, 255])
    // The picture 4 is the large one, in column 3; the picture 6 is in the second row, column 0.
    expect(pixel(sheet, 24, 4)).toEqual([43, 1, 2, 255])
    expect(pixel(sheet, 0, 7)).toEqual([45, 1, 2, 255])
    expect(pixel(sheet, 0, 5)).toEqual([0, 0, 0, 0])
    expect(pixel(sheet, 0, 6)).toEqual([0, 0, 0, 0])
    // The picture 7 is in column 1 of the second row; the cells 8 to 10 are empty.
    expect(pixel(sheet, 8, 7)).toEqual([46, 1, 2, 255])
    expect(pixel(sheet, 16, 7)).toEqual([0, 0, 0, 0])
    // The gap between two cells has no color.
    expect(pixel(sheet, 6, 3)).toEqual([0, 0, 0, 0])
    expect(pixel(sheet, 7, 3)).toEqual([0, 0, 0, 0])
  })

  it('gives the picture itself for a set of one, and a sheet of one row for a set of fewer than 6', () => {
    expect(contactSheet([{ name: '1', picture: solidRgba(3, 2, 9) }])).toEqual(solidRgba(3, 2, 9))
    expect(contactSheet([1, 2, 3].map((n) => ({ name: String(n), picture: solidRgba(2, 2, n) })))).toMatchObject({
      width: 10,
      height: 2,
    })
  })
})

const SET_NAMES = ['front', 'back', 'left', 'right']

describe('the stage type Set judge', () => {
  const setJudge = () => scriptNamed('Set judge')
  const setItems = (store: ReturnType<typeof storage>, seeds: readonly number[]): ImageItem[] =>
    seeds.map((seed, at) => ({ image: store.png(solid(seed)), notes: { name: SET_NAMES[at] ?? `slot ${at}` } }))
  const sheetOf = (result: Props) => (result.output as readonly ImageItem[])[0]

  it('has the script, the definition, and the sidecar of a set judge', async () => {
    const definition = builtInDefinitions.find(({ label }) => label === 'Set judge')
    expect(definition?.id).toBe(SET_JUDGE_TYPE)
    expect(setJudge().componentType).toBe(SET_JUDGE_TYPE)
    expect(setJudge().props).toEqual(Object.fromEntries((definition?.fields ?? []).map(({ label, id }) => [label, id])))
    expect((definition?.fields ?? []).slice(9).map(({ label, type }) => `${label}:${type}`)).toEqual([
      'set:image-list',
      'samples:number',
      'model:string',
      'checkModel:string',
    ])
    expect(setJudge().stage).toEqual({ action: 'Judge', references: ['set'] })
    expect(setJudge().model).toBe(true)
    expect(setJudge().secrets).toBeUndefined()
    expect(taskOptions(setJudge().handlers.run)).toEqual({ timeLimit: TIME_LIMIT_SECONDS, partial: true })
    const type = stageTypesOf(await readStageFiles(), builtInDefinitions, true).find(
      ({ componentType }) => componentType === SET_JUDGE_TYPE,
    )
    expect(type).toMatchObject({ label: 'Set judge', cost: true, offered: true })
  })

  it(
    'asks 3 times with each picture of the set and its name, and gives one sheet with the notes',
    async () => {
      const { host, fakeLog } = await startHost()
      const store = storage()
      const set = setItems(store, [70, 71, 72, 73])
      const { run, asked, progress } = execute(store, host, { script: 'Set judge' })

      const result = await within(run({ name: 'Set judge', set, input: [item(store.png(solid(79)))] }))

      const judged = asked.filter(({ images }) => images.length > 0)
      expect(judged).toHaveLength(3)
      for (const request of judged) {
        expect(request.system).toBe(setJudgeSystemText(CRITERIA_MARKER))
        expect(request.images).toHaveLength(4)
        expect(request.text).toContain('a.png: front\nb.png: back\nc.png: left\nd.png: right\n')
      }
      expect(asked.filter(({ images }) => images.length === 0)).toHaveLength(1)
      expect((await fakeLog()).filter(({ images }) => images === 4)).toHaveLength(3)
      expect(progress).toEqual([1, 2, 3].map((sample) => `Sample ${sample} of 3, set of 4 pictures`))
      const sheet = sheetOf(result)
      expect(result.output).toHaveLength(1)
      const bytes = await store.bytes.get(sheet.image)
      expect(png.decode(bytes as Uint8Array)).toMatchObject({ width: 8 * 4 + 6, height: 8 })
      // The fake scores 40 plus 10 for each image.
      expect(sheet.notes).toMatchObject({ score: 80, spread: 0, notes: 'fake note', refused: 0 })
      expect(sheet.notes.judge).toBe(`j2/claude-opus-5-5/claude-haiku-5-5/3/${host.criteriaMark}`)
      expect(result.problem).toBeUndefined()
    },
    TEST_TIMEOUT,
  )

  it('judges the input pictures with the names 1 to n when set is empty', async () => {
    const { host } = await startHost()
    const store = storage()
    const images = [74, 75, 76].map((seed) => store.png(solid(seed)))
    const { run, asked } = execute(store, host, { script: 'Set judge' })

    const result = await within(run({ samples: 1, input: images.map(item) }))

    expect(asked[0].images).toHaveLength(3)
    expect(asked[0].text).toContain('a.png: 1\nb.png: 2\nc.png: 3\n')
    expect(result.output).toHaveLength(1)
    expect(sheetOf(result).notes).toMatchObject({ score: 70 })
  })

  it('fails the run with the name of a picture that is not a PNG file', async () => {
    const { host, fakeLog } = await startHost()
    const store = storage()
    const set = [...setItems(store, [77]), { image: store.hold(JPEG), notes: { name: 'back' } }]
    const { run } = execute(store, host, { script: 'Set judge' })

    await expect(within(run({ set }))).rejects.toThrow('The picture back is not a PNG file.')
    expect(await fakeLog()).toEqual([])
  })

  it('names a picture 1 to n in the error of an empty set that has a bad input picture', async () => {
    const { host } = await startHost()
    const store = storage()
    const { run } = execute(store, host, { script: 'Set judge' })

    await expect(within(run({ input: [item(store.png(solid(78))), item(store.hold(JPEG))] }))).rejects.toThrow(
      'The picture 2 is not a PNG file.',
    )
  })

  it('gives the notes The notes were held back. for a bundle that the leak check refuses three times', async () => {
    const answer = JSON.stringify({ score: 60, notes: ['A note.'] })
    const leak = JSON.stringify({ leak: true, reason: 'A leak.' })
    const { host } = await startHost({ queue: [answer, leak, answer, leak, answer, leak] })
    const store = storage()
    const { run } = execute(store, host, { script: 'Set judge' })

    const result = await within(run({ samples: 1, set: setItems(store, [80, 81]) }))

    expect(sheetOf(result).notes).toMatchObject({ score: 60, notes: 'The notes were held back.', refused: 3 })
  })

  it('a second press of the same set with other samples gives the new notes and no stale ones', async () => {
    const first = JSON.stringify({ score: 40, notes: ['Old note.'] })
    const second = JSON.stringify({ score: 90, notes: ['New note.'] })
    const ok = JSON.stringify({ leak: false, reason: '' })
    const { host } = await startHost({ queue: [first, ok, second, ok, second, ok] })
    const store = storage()
    const props = { set: setItems(store, [82, 83]) }
    const { run } = execute(store, host, { script: 'Set judge' })

    const one = await within(run({ ...props, samples: 1 }))
    const two = await within(run({ ...props, ...one, samples: 2 }))

    expect(sheetOf(one).notes).toMatchObject({ score: 40, notes: 'Old note.' })
    expect(sheetOf(two).image).toBe(sheetOf(one).image)
    expect(two.output).toHaveLength(1)
    expect(sheetOf(two).notes).toMatchObject({
      score: 90,
      notes: 'New note.',
      judge: `j2/claude-opus-5-5/claude-haiku-5-5/2/${host.criteriaMark}`,
    })
    expect(JSON.stringify(two)).not.toContain('Old note.')
  })

  it('a press after a bad answer judges the set again', async () => {
    const { host } = await startHost({ queue: ['not json', 'not json'] })
    const store = storage()
    const input = [item(store.png(solid(84)))]
    const props = { set: setItems(store, [85, 86]), input, samples: 1 }
    const { run } = execute(store, host, { script: 'Set judge' })

    const one = await within(run(props))
    expect(sheetOf(one).notes).toMatchObject({ problem: '0 of 1 samples are valid.' })
    expect(sheetOf(one).notes).not.toHaveProperty('score')
    expect(one.taken).toEqual([])
    const two = await within(run({ ...props, ...one }))

    expect(sheetOf(two).notes).toMatchObject({ score: 60 })
    expect(sheetOf(two).notes).not.toHaveProperty('problem')
    expect(two.taken).toEqual(input)
  })

  it('fails the run when the host has no criteria, or the task has no model service', async () => {
    const store = storage()
    const props = { set: setItems(store, [87, 88]) }
    const bad = await startHost({ criteria: false })

    await expect(within(execute(store, bad.host, { script: 'Set judge' }).run(props))).rejects.toThrow(NO_CRITERIA)
    await expect(execute(store, undefined, { script: 'Set judge' }).run(props)).rejects.toThrow(
      'The task has no model service.',
    )
  })

  it('fails the run with the stop text when the task is stopped, and asks no more', async () => {
    const control = new AbortController()
    const { host, fakeLog } = await startHost()
    const store = storage()
    const { run } = execute(store, host, {
      script: 'Set judge',
      signal: control.signal,
      onAsk: (count) => {
        if (count === 1) {
          control.abort()
        }
      },
    })

    await expect(within(run({ set: setItems(store, [89, 90]) }))).rejects.toThrow('The task was stopped.')
    expect(await fakeLog()).toHaveLength(1)
  })

  it('puts no criteria text in a result, a progress line, a log, or an error', async () => {
    const { host, fakeLog, modelLog } = await startHost()
    const store = storage()
    const { run, asked, progress } = execute(store, host, { script: 'Set judge' })

    const result = await within(run({ samples: 2, set: setItems(store, [91, 92]) }))

    const everything = JSON.stringify([
      result,
      progress,
      await fakeLog(),
      await modelLog(),
      asked.map(({ text }) => text),
    ])
    expect(everything).not.toContain('fake criteria')
    expect(everything).not.toContain('red square')
  })
})
