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
import { checkSystemText, CRITERIA_MARKER, judgeSystemText } from '../stages/judge-core.js'
import { builtInDefinitions } from './definitions.js'
import { FILE_TYPE, JUDGE_TYPE } from './ids.js'
import { judgeFixedTexts, readStageFiles, stagesFolder } from './node.js'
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
const startHost = async (options: { criteria?: boolean; queue?: readonly string[] } = {}): Promise<Setup> => {
  const folder = await mkdtemp(join(tmpdir(), 'judge-stages-'))
  folders.push(folder)
  const criteriaFile = join(folder, 'criteria.txt')
  await writeFile(criteriaFile, CRITERIA)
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
const judge = () => scripts.find((script) => script.name === 'Judge') as LoadedScript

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
  const handler = judge().handlers.run as unknown as (props: Props, context: unknown) => Promise<Props>
  const run = (props: Props, component: Id = 'c_1') =>
    handler(props, {
      sidecar: { props: Object.keys(judge().props), stage: judge().stage, code: options.code ?? '' },
      event: { type: 'run', values: {} },
      self: { component, entity: shipIds.entity, componentType: JUDGE_TYPE },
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

  it('gives the picture of a judge with the settings of the stage', async () => {
    const { host, fakeLog } = await startHost()
    const store = storage()
    const image = store.png(solid(11))
    const { run } = execute(store, host)

    const result = await within(run({ samples: 2, model: 'model-a', checkModel: 'model-b', input: [item(image)] }))

    expect((await fakeLog()).map(({ model }) => model)).toEqual(['model-a', 'model-a', 'model-b'])
    expect(notesOf(result, image)?.judge).toBe(`j1/model-a/model-b/2/${host.criteriaMark}`)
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
          judge: `j1/claude-opus-5-5/claude-haiku-5-5/3/${host.criteriaMark}`,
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
      judge: `j1/claude-opus-5-5/claude-haiku-5-5/2/${host.criteriaMark}`,
      run: 1,
      number: 1,
    })
    expect(outputOf(two)).toEqual([image])
    expect((two.output as readonly ImageItem[])[0].notes).toMatchObject({ score: 90 })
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
