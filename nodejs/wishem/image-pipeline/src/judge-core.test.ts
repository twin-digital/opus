// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ModelCommandError, type ModelAnswer, type ModelRequest } from '@thrashplay/wishem-scripts'
import {
  animationJudgeSystemText,
  CRITERIA_MARKER,
  judgeAnimation,
  judgePictures,
  judgeScreenshot,
  judgeSet,
  judgeSystemText,
  judgeVersion,
  createLimiter,
  scaleUp,
  screenshotJudgeSystemText,
  setJudgeSystemText,
  type JudgeCache,
  type JudgeResult,
  type ModelCall,
  type NamedPicture,
  type Rgba,
} from '../stages/judge-core.js'
import * as judgeCore from '../stages/judge-core.js'
import type { Judge } from './node.js'

// Compile-time check: the `Judge` type of `./node` describes the module.
const _judgeShape: Judge = judgeCore

const named = (picture: Rgba, name = 'slot-a'): NamedPicture => ({ name, picture })

const picture = (width: number, height: number, fill = 7): Rgba => ({
  width,
  height,
  data: new Uint8Array(width * height * 4).fill(fill),
})

/**
 * A fake encoder: the bytes are the size, so a test sees what the judge encoded.
 */
const encode = (p: Rgba): Uint8Array => new TextEncoder().encode(`${p.width}x${p.height}:${p.data[0]}`)
const decodeBytes = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)

const answer = (score: number, notes: string[] = [`note ${score}`], tokens = 100): ModelAnswer => ({
  text: JSON.stringify({ score, notes }),
  tokens,
})

/**
 * A model call that gives the answers of a list in order and keeps each request.
 */
const fake = (answers: (ModelAnswer | Error)[]): { call: ModelCall; requests: ModelRequest[] } => {
  const requests: ModelRequest[] = []
  const call: ModelCall = (request) => {
    requests.push(request)
    if (requests.length > answers.length) {
      return Promise.reject(new Error('The fake has no more answers.'))
    }
    const next = answers[requests.length - 1]
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next)
  }
  return { call, requests }
}

const MARK = '9f2c4a10b7e1'

describe('scaleUp', () => {
  it('uses the largest whole factor from 1 to 16 at which the longest side is at most 512', () => {
    expect(scaleUp(picture(64, 32)).width).toBe(512)
    expect(scaleUp(picture(64, 32)).height).toBe(256)
    expect(scaleUp(picture(100, 20)).width).toBe(500)
    expect(scaleUp(picture(20, 100)).height).toBe(500)
    expect(scaleUp(picture(5, 5)).width).toBe(80)
  })

  it('caps the factor at 16', () => {
    expect(scaleUp(picture(2, 2)).width).toBe(32)
  })

  it('keeps a picture that is larger than 512', () => {
    const big = picture(600, 10)
    expect(scaleUp(big)).toBe(big)
    const edge = picture(513, 10)
    expect(scaleUp(edge)).toBe(edge)
    expect(scaleUp(picture(512, 4)).width).toBe(512)
  })

  it('repeats each pixel with nearest-neighbour', () => {
    const p: Rgba = { width: 2, height: 1, data: Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8) }
    const scaled = scaleUp(p)
    expect(scaled.width).toBe(32)
    expect(scaled.height).toBe(16)
    expect([...scaled.data.slice(0, 4)]).toEqual([1, 2, 3, 4])
    expect([...scaled.data.slice(15 * 4, 16 * 4)]).toEqual([1, 2, 3, 4])
    expect([...scaled.data.slice(16 * 4, 17 * 4)]).toEqual([5, 6, 7, 8])
    const lastRow = 15 * 32 * 4
    expect([...scaled.data.slice(lastRow + 31 * 4, lastRow + 32 * 4)]).toEqual([5, 6, 7, 8])
  })
})

describe('the system texts', () => {
  it('end with Criteria: and the criteria, and hold no other criteria', () => {
    for (const make of [judgeSystemText, setJudgeSystemText, animationJudgeSystemText, screenshotJudgeSystemText]) {
      expect(make(CRITERIA_MARKER).endsWith(`Criteria: ${CRITERIA_MARKER}`)).toBe(true)
      expect(make(CRITERIA_MARKER).split(CRITERIA_MARKER)).toHaveLength(2)
      expect(make('some criteria').endsWith('Criteria: some criteria')).toBe(true)
    }
  })

  it('are four different texts', () => {
    const texts = [judgeSystemText, setJudgeSystemText, animationJudgeSystemText, screenshotJudgeSystemText].map(
      (make) => make(CRITERIA_MARKER),
    )
    expect(new Set(texts).size).toBe(4)
    expect(CRITERIA_MARKER).toBe('{{criteria}}')
  })
})

describe('judgeVersion', () => {
  it('is j3, the models, the samples, and the criteria mark', () => {
    expect(judgeVersion({ samples: 3, model: 'm1', checkModel: 'm2' }, MARK)).toBe(`j3/m1/m2/3/${MARK}`)
  })

  it('uses the defaults', () => {
    expect(judgeVersion({}, MARK)).toBe(`j3/claude-opus-5-5/claude-haiku-5-5/3/${MARK}`)
  })
})

describe('judgePictures', () => {
  const opts = (call: ModelCall, settings = {}) => ({ call, criteriaMark: MARK, settings, encode })

  it('asks once for one picture with one sample, and counts the tokens', async () => {
    const { call, requests } = fake([answer(72, ['Good outline.'], 1280)])
    const [result] = await judgePictures([named(picture(64, 64))], opts(call, { samples: 1 }))
    expect(requests).toHaveLength(1)
    expect(requests[0].system).toBe(judgeSystemText(CRITERIA_MARKER))
    expect(requests[0].model).toBe('claude-opus-5-5')
    expect(requests[0].images.map(decodeBytes)).toEqual(['512x512:7'])
    expect(requests[0].text).toContain('"score"')
    expect(result).toMatchObject({
      score: 72,
      spread: 0,
      notes: ['Good outline.'],
      held: false,
      refused: 0,
      tokens: 1280,
      judge: `j3/claude-opus-5-5/claude-haiku-5-5/1/${MARK}`,
      rawRefused: [],
    })
    expect(result.problem).toBeUndefined()
  })

  it('uses the model of the settings', async () => {
    const { call, requests } = fake([answer(50)])
    await judgePictures([named(picture(8, 8))], opts(call, { samples: 1, model: 'other-model' }))
    expect(requests[0].model).toBe('other-model')
  })

  it('gives the mean, the spread, and the notes of the second sample for 60, 70, 80', async () => {
    const { call } = fake([answer(60, ['first']), answer(70, ['second']), answer(80, ['third'])])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(result).toMatchObject({ score: 70, spread: 8.2, notes: ['second'], tokens: 300 })
  })

  it('takes the notes of the first of two equal samples', async () => {
    const { call } = fake([answer(10, ['low']), answer(40, ['mid a']), answer(40, ['mid b'])])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(result.notes).toEqual(['mid a'])
    expect(result.score).toBe(30)
  })

  it('rounds the mean to one decimal, and picks the notes by the unrounded mean', async () => {
    const { call } = fake([answer(10, ['a']), answer(11, ['b']), answer(11, ['c'])])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(result.score).toBe(10.7)
    expect(result.notes).toEqual(['b'])
  })

  it('tries a bad answer one more time', async () => {
    const { call, requests } = fake([{ text: 'not json', tokens: 5 }, answer(60, ['x'], 10)])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call, { samples: 1 }))
    expect(requests).toHaveLength(2)
    expect(result).toMatchObject({ score: 60, tokens: 15 })
  })

  it('has no score and the problem when a sample answers not json two times', async () => {
    const bad = { text: 'not json', tokens: 1 }
    const { call, requests } = fake([bad, bad, answer(60), answer(70)])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(requests).toHaveLength(4)
    expect(result.score).toBeUndefined()
    expect(result.spread).toBeUndefined()
    expect(result.problem).toBe('2 of 3 samples are valid.')
    expect(result.notes).toEqual([])
    expect(result.tokens).toBe(2 + 200)
    expect(result.judge).toBe(judgeVersion({}, MARK))
  })

  it.each([
    ['a text that is not JSON', 'nope'],
    ['a JSON array', '[1]'],
    ['no score', '{"notes":[]}'],
    ['a score as text', '{"score":"60","notes":[]}'],
    ['a score over 100', '{"score":101,"notes":[]}'],
    ['a score under 0', '{"score":-1,"notes":[]}'],
    ['no notes', '{"score":60}'],
    ['notes that are not text', '{"score":60,"notes":[1]}'],
    ['notes that are not a list', '{"score":60,"notes":"x"}'],
  ])('refuses %s', async (_name, text) => {
    const { call, requests } = fake([
      { text, tokens: 0 },
      { text, tokens: 0 },
    ])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call, { samples: 1 }))
    expect(requests).toHaveLength(2)
    expect(result.problem).toBe('0 of 1 samples are valid.')
  })

  it.each([
    ['a fence with the language json', '```json\n{"score":60,"notes":["x"]}\n```'],
    ['a fence with no language', '```\n{"score":60,"notes":["x"]}\n```'],
    ['a fence with spaces around it', '\n  ```json\n{"score":60,\n "notes":["x"]}\n```  \n'],
  ])('accepts one JSON object in %s', async (_name, text) => {
    const { call, requests } = fake([{ text, tokens: 4 }])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call, { samples: 1 }))
    expect(requests).toHaveLength(1)
    expect(result).toMatchObject({ score: 60, notes: ['x'], tokens: 4 })
  })

  it.each([
    ['text before the fence', 'Here it is:\n```json\n{"score":60,"notes":[]}\n```'],
    ['text after the fence', '```json\n{"score":60,"notes":[]}\n```\nDone.'],
    ['text inside the fence', '```json\nScore: {"score":60,"notes":[]}\n```'],
    ['two fences', '```json\n{"score":60,"notes":[]}\n```\n```json\n{"score":60,"notes":[]}\n```'],
    ['a fence that is not closed', '```json\n{"score":60,"notes":[]}'],
    ['a fence of a JSON array', '```json\n[1]\n```'],
  ])('refuses %s', async (_name, text) => {
    const { call, requests } = fake([
      { text, tokens: 0 },
      { text, tokens: 0 },
    ])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call, { samples: 1 }))
    expect(requests).toHaveLength(2)
    expect(result.problem).toBe('0 of 1 samples are valid.')
  })

  it('accepts the scores 0 and 100', async () => {
    const { call } = fake([answer(0, []), answer(100, [])])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call, { samples: 2 }))
    expect(result).toMatchObject({ score: 50, spread: 50, notes: [] })
  })

  it('runs the asks one after the other, picture by picture', async () => {
    const order: string[] = []
    let active = 0
    const call: ModelCall = async (request) => {
      active += 1
      expect(active).toBe(1)
      order.push(decodeBytes(request.images[0] ?? new Uint8Array()))
      await Promise.resolve()
      active -= 1
      return answer(50)
    }
    const results = await judgePictures([named(picture(8, 8, 1)), named(picture(8, 8, 2))], opts(call, { samples: 2 }))
    expect(results).toHaveLength(2)
    expect(order.filter((o) => o !== '')).toEqual(['128x128:1', '128x128:1', '128x128:2', '128x128:2'])
  })

  it('gives the slot name and the size of the picture in the text of each ask', async () => {
    const { call, requests } = fake([answer(10), answer(20)])
    await judgePictures(
      [named(picture(16, 8), 'player-ship'), named(picture(4, 4), 'enemy')],
      opts(call, { samples: 1 }),
    )
    const asks = requests.filter((request) => request.model.startsWith('claude-opus'))
    expect(asks[0].text).toContain('Slot: player-ship. Size: 16 x 8 pixels.')
    expect(asks[1].text).toContain('Slot: enemy. Size: 4 x 4 pixels.')
  })

  it('gives one picture one image in each ask', async () => {
    const { call, requests } = fake([answer(1), answer(2), answer(3), answer(4), answer(5), answer(6)])
    await judgePictures([named(picture(8, 8)), named(picture(8, 8))], opts(call))
    expect(requests).toHaveLength(6)
    expect(
      requests
        .filter((request) => request.model.startsWith('claude-opus'))
        .every((request) => request.images.length === 1),
    ).toBe(true)
  })

  it('gives an invalid sample with the message for a ModelCommandError, and tries it one more time', async () => {
    const { call, requests } = fake([
      new ModelCommandError('The command timed out: claude -p'),
      new ModelCommandError('The command timed out: claude -p'),
    ])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call, { samples: 1 }))
    expect(requests).toHaveLength(2)
    expect(result.score).toBeUndefined()
    expect(result.problem).toContain('0 of 1 samples are valid.')
    expect(result.problem).toContain('The command timed out: claude -p')
  })

  it('uses the answer of the second try after a ModelCommandError', async () => {
    const { call } = fake([new ModelCommandError('The command failed.'), answer(40)])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call, { samples: 1 }))
    expect(result.score).toBe(40)
    expect(result.problem).toBeUndefined()
  })

  it('ends the run for another error of the call', async () => {
    const { call } = fake([new Error('The model service has no criteria.')])
    await expect(judgePictures([named(picture(8, 8))], opts(call))).rejects.toThrow(
      'The model service has no criteria.',
    )
  })

  it('reads samples as a whole number from 1 to 5 and uses 3 for another value', async () => {
    for (const [samples, asks] of [
      [5, 5],
      [1, 1],
      [6, 3],
      [0, 3],
      [2.5, 3],
    ] as const) {
      const { call, requests } = fake(Array.from({ length: 10 }, (_, i) => answer(50)))
      const [result] = await judgePictures([named(picture(8, 8))], opts(call, { samples }))
      expect(requests).toHaveLength(asks)
      expect(result.judge).toBe(judgeVersion({ samples: asks }, MARK))
    }
  })
})

describe('judgeSet', () => {
  const set: NamedPicture[] = [
    { name: 'player-ship', picture: picture(16, 16, 1) },
    { name: 'enemy', picture: picture(8, 4, 2) },
  ]

  it('gives each picture of the set in the ask, with its file name, and one result', async () => {
    const { call, requests } = fake([answer(60, ['a']), answer(70, ['b']), answer(80, ['c'])])
    const result = await judgeSet(set, { call, criteriaMark: MARK, settings: {}, encode })
    expect(requests).toHaveLength(3)
    expect(requests[0].system).toBe(setJudgeSystemText(CRITERIA_MARKER))
    expect(requests[0].images.map(decodeBytes)).toEqual(['256x256:1', '128x64:2'])
    expect(requests[0].text).toContain('a.png: player-ship')
    expect(requests[0].text).toContain('b.png: enemy')
    expect(requests[0].text).toContain('"score"')
    expect(result).toMatchObject({ score: 70, spread: 8.2, notes: ['b'], held: false, refused: 0, tokens: 300 })
    expect(result.judge).toBe(judgeVersion({}, MARK))
  })

  it('names 35 pictures with unique names in order', async () => {
    const many = Array.from({ length: 35 }, (_, index) => ({ name: `slot-${index}`, picture: picture(4, 4, index) }))
    const { call, requests } = fake([answer(60), answer(70), answer(80)])
    await judgeSet(many, { call, criteriaMark: MARK, settings: {}, encode })
    expect(requests[0].images).toHaveLength(35)
    const lines = requests[0].text.split('\n').slice(0, 35)
    const files = lines.map((line) => line.split(': ')[0])
    expect(new Set(files).size).toBe(35)
    expect(files.slice(0, 3)).toEqual(['a.png', 'b.png', 'c.png'])
    expect(files.slice(25)).toEqual([
      'z.png',
      'p27.png',
      'p28.png',
      'p29.png',
      'p30.png',
      'p31.png',
      'p32.png',
      'p33.png',
      'p34.png',
      'p35.png',
    ])
    expect(lines[34]).toBe('p35.png: slot-34')
  })

  it('has no score when a sample stays invalid', async () => {
    const bad = { text: '{}', tokens: 0 }
    const { call } = fake([bad, bad, answer(60), answer(70)])
    const result = await judgeSet(set, { call, criteriaMark: MARK, settings: {}, encode })
    expect(result.score).toBeUndefined()
    expect(result.problem).toBe('2 of 3 samples are valid.')
  })
})

describe('judgeAnimation', () => {
  const frames: NamedPicture[] = ['explosion', 'explosion-2', 'explosion-3', 'explosion-4'].map((name, i) => ({
    name,
    picture: picture(16, 16, i + 1),
  }))
  const opts = (call: ModelCall) => ({ call, criteriaMark: MARK, settings: {}, encode })

  it('asks one time per sample with each frame in order, and the text of a one-time animation', async () => {
    const { call, requests } = fake([answer(60, ['a']), answer(70, ['b']), answer(80, ['c'])])
    const result = await judgeAnimation({ name: 'explosion', frames, loop: false, frameMs: 100 }, opts(call))
    expect(requests).toHaveLength(3)
    expect(requests[0].system).toBe(animationJudgeSystemText(CRITERIA_MARKER))
    expect(requests[0].images.map(decodeBytes)).toEqual(['256x256:1', '256x256:2', '256x256:3', '256x256:4'])
    expect(requests[0].text).toBe(
      'Animation: explosion. It plays one time. Each frame shows for 100 ms.\n' +
        'a.png: explosion\nb.png: explosion-2\nc.png: explosion-3\nd.png: explosion-4\n' +
        'Answer form: {"score": <0 to 100>, "notes": [<text>]}. Give at most 3 notes.',
    )
    expect(result).toMatchObject({ score: 70, notes: ['b'], tokens: 300 })
    expect(result.judge).toBe(judgeVersion({}, MARK))
  })

  it('says a loop, and one step of the game for a null frame time', async () => {
    const { call, requests } = fake([answer(60), answer(60), answer(60)])
    await judgeAnimation({ name: 'enemy-a', frames, loop: true, frameMs: null }, opts(call))
    expect(requests[0].text.split('\n')[0]).toBe(
      'Animation: enemy-a. It plays in a loop. Each frame shows for one step of the game.',
    )
  })

  it('has a problem with too few valid samples', async () => {
    const bad = { text: '{}', tokens: 0 }
    const { call } = fake([bad, bad, answer(60), answer(70)])
    const result = await judgeAnimation({ name: 'x', frames, loop: true, frameMs: 50 }, opts(call))
    expect(result.score).toBeUndefined()
    expect(result.problem).toBe('2 of 3 samples are valid.')
  })
})

describe('judgeScreenshot', () => {
  const opts = (call: ModelCall) => ({ call, criteriaMark: MARK, settings: {}, encode })

  it('asks with one picture of 608 x 688 and the slot list', async () => {
    const { call, requests } = fake([answer(55, ['x']), answer(55, ['x']), answer(55, ['x'])])
    const result = await judgeScreenshot(
      { picture: picture(608, 688, 9), slots: ['floor-base', 'floor-base-2', 'lives-icon'] },
      opts(call),
    )
    expect(requests).toHaveLength(3)
    expect(requests[0].system).toBe(screenshotJudgeSystemText(CRITERIA_MARKER))
    expect(requests[0].images.map(decodeBytes)).toEqual(['608x688:9'])
    expect(requests[0].text).toBe(
      'Screenshot: 608 x 688 pixels. Slots in it: floor-base, floor-base-2, lives-icon.\n' +
        'Answer form: {"score": <0 to 100>, "notes": [<text>]}. Give at most 5 notes.',
    )
    expect(result).toMatchObject({ score: 55, notes: ['x'] })
    expect(result.judge).toBe(judgeVersion({}, MARK))
  })

  it('has a problem with too few valid samples', async () => {
    const bad = { text: 'no', tokens: 0 }
    const { call } = fake([bad, bad, bad, bad, answer(1), answer(2)])
    const result = await judgeScreenshot({ picture: picture(608, 688), slots: ['a'] }, opts(call))
    expect(result.problem).toBe('1 of 3 samples are valid.')
  })
})

describe('the notes of a judge result', () => {
  const opts = (call: ModelCall, settings = { samples: 1 }) => ({ call, criteriaMark: MARK, settings, encode })

  it('passes the notes of the nearest sample on with no change and makes no check ask', async () => {
    const { call, requests } = fake([answer(60, ['Use a reference with more asset contrast.'], 100)])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(requests).toHaveLength(1)
    expect(result).toMatchObject({
      score: 60,
      notes: ['Use a reference with more asset contrast.'],
      held: false,
      refused: 0,
      tokens: 100,
      rawRefused: [],
    })
  })

  it('keeps each note of a sample, with no limit on the count', async () => {
    const { call } = fake([answer(50, ['a', 'b', 'c', 'd', 'e', 'f'])])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(result.notes).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
    const { call: again } = fake([answer(50, ['a', 'b', 'c', 'd', 'e', 'f'])])
    const set = await judgeSet([{ name: 'x', picture: picture(8, 8) }], opts(again))
    expect(set.notes).toHaveLength(6)
  })

  it('cuts a note of more than 500 characters to 500, and passes 500 unchanged', async () => {
    const { call } = fake([answer(50, ['x'.repeat(501)])])
    const [long] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(long.notes).toEqual(['x'.repeat(500)])
    const { call: exact } = fake([answer(50, ['x'.repeat(500)])])
    const [same] = await judgePictures([named(picture(8, 8))], opts(exact))
    expect(same.notes).toEqual(['x'.repeat(500)])
  })

  it('leaves out an empty note only', async () => {
    const { call } = fake([answer(50, ['', 'kept'])])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(result.notes).toEqual(['kept'])
  })

  it('makes no new sample and holds no note', async () => {
    const { call, requests } = fake([answer(80, ['a']), answer(70, ['b']), answer(90, ['c'])])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call, { samples: 3 }))
    expect(requests).toHaveLength(3)
    expect(result.held).toBe(false)
    expect(result.notes).toEqual(['a'])
  })
})

const byPixel = (request: ModelRequest): number =>
  Number(decodeBytes(request.images[0] ?? new Uint8Array()).split(':')[1])

/**
 * A model call that holds each ask open for a few turns and tracks the highest count of open asks.
 */
const counting = (failWhen?: (open: number) => boolean) => {
  const state = { open: 0, max: 0, calls: 0, failed: 0 }
  const call: ModelCall = async (request) => {
    state.calls += 1
    state.open += 1
    state.max = Math.max(state.max, state.open)
    const open = state.open
    for (let i = 0; i < 5; i += 1) {
      await Promise.resolve()
    }
    state.open -= 1
    if (failWhen?.(open) === true) {
      state.failed += 1
      throw new ModelCommandError('The model command failed: 429 rate limit exceeded')
    }
    return answer(byPixel(request) * 10)
  }
  return { call, state }
}

const pictures = [1, 2, 3, 4].map((fill) => named(picture(8, 8, fill), `slot-${fill}`))

describe('the concurrency of the judge', () => {
  const opts = (call: ModelCall, settings: object, extra: object = {}) => ({
    call,
    criteriaMark: MARK,
    settings,
    encode,
    sleep: () => Promise.resolve(),
    ...extra,
  })

  it('runs at most `concurrency` asks at once, and the pictures and samples together fill the limit', async () => {
    const { call, state } = counting()
    await judgePictures(pictures, opts(call, { samples: 5, concurrency: 4 }))
    expect(state.max).toBe(4)
    expect(state.calls).toBe(20)
  })

  it('runs one ask at a time when the concurrency is not set', async () => {
    const { call, state } = counting()
    await judgePictures(pictures, opts(call, { samples: 5 }))
    expect(state.max).toBe(1)
  })

  it('gives the same results in the same order for the concurrency 1 and 8', async () => {
    const one = counting()
    const eight = counting()
    const first = await judgePictures(pictures, opts(one.call, { samples: 5, concurrency: 1 }))
    const second = await judgePictures(pictures, opts(eight.call, { samples: 5, concurrency: 8 }))
    expect(eight.state.max).toBe(8)
    expect(second).toEqual(first)
    expect(second.map((one) => one.score)).toEqual([10, 20, 30, 40])
  })

  it('uses the concurrency 1 for a value that is not a whole number from 1 to 8', async () => {
    for (const concurrency of [0, 9, 2.5, -1]) {
      const { call, state } = counting()
      await judgePictures(pictures.slice(0, 2), opts(call, { samples: 3, concurrency }))
      expect(state.max).toBe(1)
    }
  })

  it('lowers the concurrency on a rate limit error, waits in fixed steps, and gives the same results', async () => {
    const waits: number[] = []
    const limiter = createLimiter(4)
    const { call, state } = counting((open) => open >= 3 && state.failed < 2)
    const results = await judgePictures(
      pictures,
      opts(
        call,
        { samples: 5, concurrency: 4 },
        { limiter, sleep: (ms: number) => (waits.push(ms), Promise.resolve()) },
      ),
    )
    expect(state.failed).toBe(2)
    expect(limiter.limit).toBeLessThan(4)
    expect(waits.length).toBeGreaterThanOrEqual(1)
    expect(waits.every((ms) => ms > 0 && ms <= 30_000)).toBe(true)
    expect(results.map((one) => one.score)).toEqual([10, 20, 30, 40])
    expect(results.every((one) => one.problem === undefined)).toBe(true)
  })

  it('stops the retries of a rate limit error at a limit and then gives the problem of the sample', async () => {
    const waits: number[] = []
    const { call } = counting(() => true)
    const [result] = await judgePictures(
      [pictures[0]],
      opts(call, { samples: 1, concurrency: 2 }, { sleep: (ms: number) => (waits.push(ms), Promise.resolve()) }),
    )
    expect(waits.length).toBeGreaterThan(0)
    expect(waits.length).toBeLessThanOrEqual(8)
    expect(waits.slice(0, 4)).toEqual([2000, 5000, 10_000, 20_000])
    expect(result.score).toBeUndefined()
    expect(result.problem).toContain('0 of 1 samples are valid.')
    expect(result.problem).toContain('429')
  })
})

const memoryCache = (): JudgeCache & { store: Map<string, JudgeResult>; gets: string[] } => {
  const store = new Map<string, JudgeResult>()
  const gets: string[] = []
  return {
    store,
    gets,
    keyOf: (request, judge) => `${judge}|${request.model}|${request.text}|${request.images.map(decodeBytes).join(',')}`,
    get: (key) => {
      gets.push(key)
      return Promise.resolve(store.get(key))
    },
    put: (key, result) => {
      store.set(key, result)
      return Promise.resolve()
    },
  }
}

describe('the cache of the judge', () => {
  const opts = (call: ModelCall, cache: JudgeCache, settings: object = { samples: 2, concurrency: 4 }) => ({
    call,
    criteriaMark: MARK,
    settings,
    encode,
    cache,
  })

  it('judges a picture one time, and marks a cached result with no tokens', async () => {
    const cache = memoryCache()
    const first = counting()
    const one = await judgePictures(pictures, opts(first.call, cache))
    expect(first.state.calls).toBe(8)
    expect(one.every((result) => result.cached === undefined)).toBe(true)
    const second = counting()
    const two = await judgePictures(pictures, opts(second.call, cache))
    expect(second.state.calls).toBe(0)
    expect(two.map((result) => result.cached)).toEqual([true, true, true, true])
    expect(two.map((result) => result.tokens)).toEqual([0, 0, 0, 0])
    expect(two.map((result) => result.score)).toEqual(one.map((result) => result.score))
    expect(two.map((result) => result.notes)).toEqual(one.map((result) => result.notes))
  })

  it('judges again only the pictures whose key is new, in order', async () => {
    const cache = memoryCache()
    await judgePictures(pictures, opts(counting().call, cache))
    const changed = [pictures[0], named(picture(8, 8, 9), 'slot-2'), pictures[2], named(picture(8, 8, 8), 'slot-4')]
    const run = counting()
    const results = await judgePictures(changed, opts(run.call, cache))
    expect(run.state.calls).toBe(4)
    expect(results.map((result) => result.cached)).toEqual([true, undefined, true, undefined])
    expect(results.map((result) => result.score)).toEqual([10, 90, 30, 80])
  })

  it('judges again for a new criteria mark, model, or sample count', async () => {
    const cache = memoryCache()
    await judgePictures([pictures[0]], opts(counting().call, cache))
    for (const [mark, settings] of [
      ['aaaaaaaaaaaa', { samples: 2 }],
      [MARK, { samples: 2, model: 'other-model' }],
      [MARK, { samples: 3 }],
    ] as const) {
      const run = counting()
      const [result] = await judgePictures([pictures[0]], { ...opts(run.call, cache, settings), criteriaMark: mark })
      expect(run.state.calls).toBe(settings.samples)
      expect(result.cached).toBeUndefined()
    }
  })

  it('does not keep a result with a problem', async () => {
    const cache = memoryCache()
    const bad: ModelCall = () => Promise.resolve({ text: 'not json', tokens: 1 })
    const [result] = await judgePictures([pictures[0]], opts(bad, cache))
    expect(result.problem).toBeDefined()
    expect(cache.store.size).toBe(0)
  })
})
