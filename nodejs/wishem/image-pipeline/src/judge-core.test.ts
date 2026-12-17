// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ModelCommandError, type ModelAnswer, type ModelRequest } from '@thrashplay/wishem-scripts'
import {
  CRITERIA_MARKER,
  checkBundle,
  checkSystemText,
  judgePictures,
  judgeSet,
  judgeSystemText,
  judgeVersion,
  scaleUp,
  setJudgeSystemText,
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

const okCheck = (tokens = 0): ModelAnswer => ({ text: '{"leak": false, "reason": "fine"}', tokens })
const leakCheck = (notes: string[] = ['rewritten'], reason = 'restates the criteria', tokens = 10): ModelAnswer => ({
  text: JSON.stringify({ leak: true, reason, notes }),
  tokens,
})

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
    for (const make of [judgeSystemText, setJudgeSystemText, checkSystemText]) {
      expect(make(CRITERIA_MARKER).endsWith(`Criteria: ${CRITERIA_MARKER}`)).toBe(true)
      expect(make(CRITERIA_MARKER).split(CRITERIA_MARKER)).toHaveLength(2)
      expect(make('some criteria').endsWith('Criteria: some criteria')).toBe(true)
    }
  })

  it('are three different texts, and the check text names the leak answer form', () => {
    const texts = [judgeSystemText, setJudgeSystemText, checkSystemText].map((make) => make(CRITERIA_MARKER))
    expect(new Set(texts).size).toBe(3)
    expect(texts[2]).toContain('answer form: leak')
    expect(CRITERIA_MARKER).toBe('{{criteria}}')
  })
})

describe('judgeVersion', () => {
  it('is j2, the models, the samples, and the criteria mark', () => {
    expect(judgeVersion({ samples: 3, model: 'm1', checkModel: 'm2' }, MARK)).toBe(`j2/m1/m2/3/${MARK}`)
  })

  it('uses the defaults', () => {
    expect(judgeVersion({}, MARK)).toBe(`j2/claude-opus-5-5/claude-haiku-5-5/3/${MARK}`)
  })
})

describe('judgePictures', () => {
  const opts = (call: ModelCall, settings = {}) => ({ call, criteriaMark: MARK, settings, encode })

  it('asks once for one picture with one sample, and counts the tokens', async () => {
    const { call, requests } = fake([answer(72, ['Good outline.'], 1280), okCheck()])
    const [result] = await judgePictures([named(picture(64, 64))], opts(call, { samples: 1 }))
    expect(requests).toHaveLength(2)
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
      judge: `j2/claude-opus-5-5/claude-haiku-5-5/1/${MARK}`,
      rawRefused: [],
    })
    expect(result.problem).toBeUndefined()
  })

  it('uses the model of the settings', async () => {
    const { call, requests } = fake([answer(50), okCheck()])
    await judgePictures([named(picture(8, 8))], opts(call, { samples: 1, model: 'other-model' }))
    expect(requests[0].model).toBe('other-model')
  })

  it('gives the mean, the spread, and the notes of the second sample for 60, 70, 80', async () => {
    const { call } = fake([answer(60, ['first']), answer(70, ['second']), answer(80, ['third']), okCheck()])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(result).toMatchObject({ score: 70, spread: 8.2, notes: ['second'], tokens: 300 })
  })

  it('takes the notes of the first of two equal samples', async () => {
    const { call } = fake([answer(10, ['low']), answer(40, ['mid a']), answer(40, ['mid b']), okCheck()])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(result.notes).toEqual(['mid a'])
    expect(result.score).toBe(30)
  })

  it('rounds the mean to one decimal, and picks the notes by the unrounded mean', async () => {
    const { call } = fake([answer(10, ['a']), answer(11, ['b']), answer(11, ['c']), okCheck()])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(result.score).toBe(10.7)
    expect(result.notes).toEqual(['b'])
  })

  it('tries a bad answer one more time', async () => {
    const { call, requests } = fake([{ text: 'not json', tokens: 5 }, answer(60, ['x'], 10), okCheck()])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call, { samples: 1 }))
    expect(requests).toHaveLength(3)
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
    const { call, requests } = fake([{ text, tokens: 4 }, okCheck()])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call, { samples: 1 }))
    expect(requests).toHaveLength(2)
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
      return request.system === checkSystemText(CRITERIA_MARKER) ? okCheck() : answer(50)
    }
    const results = await judgePictures([named(picture(8, 8, 1)), named(picture(8, 8, 2))], opts(call, { samples: 2 }))
    expect(results).toHaveLength(2)
    expect(order.filter((o) => o !== '')).toEqual(['128x128:1', '128x128:1', '128x128:2', '128x128:2'])
  })

  it('gives the slot name and the size of the picture in the text of each ask', async () => {
    const { call, requests } = fake([answer(10), okCheck(), answer(20), okCheck()])
    await judgePictures(
      [named(picture(16, 8), 'player-ship'), named(picture(4, 4), 'enemy')],
      opts(call, { samples: 1 }),
    )
    const asks = requests.filter((request) => request.model.startsWith('claude-opus'))
    expect(asks[0].text).toContain('Slot: player-ship. Size: 16 x 8 pixels.')
    expect(asks[1].text).toContain('Slot: enemy. Size: 4 x 4 pixels.')
  })

  it('gives one picture one image in each ask', async () => {
    const { call, requests } = fake([
      answer(1),
      answer(2),
      answer(3),
      okCheck(),
      answer(4),
      answer(5),
      answer(6),
      okCheck(),
    ])
    await judgePictures([named(picture(8, 8)), named(picture(8, 8))], opts(call))
    expect(requests).toHaveLength(8)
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
    const { call } = fake([new ModelCommandError('The command failed.'), answer(40), okCheck()])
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
      const { call, requests } = fake(Array.from({ length: 10 }, (_, i) => (i === asks ? okCheck() : answer(50))))
      const [result] = await judgePictures([named(picture(8, 8))], opts(call, { samples }))
      expect(requests).toHaveLength(asks + 1)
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
    const { call, requests } = fake([answer(60, ['a']), answer(70, ['b']), answer(80, ['c']), okCheck()])
    const result = await judgeSet(set, { call, criteriaMark: MARK, settings: {}, encode })
    expect(requests).toHaveLength(4)
    expect(requests[0].system).toBe(setJudgeSystemText(CRITERIA_MARKER))
    expect(requests[0].images.map(decodeBytes)).toEqual(['256x256:1', '128x64:2'])
    expect(requests[0].text).toContain('a.png: player-ship')
    expect(requests[0].text).toContain('b.png: enemy')
    expect(requests[0].text).toContain('"score"')
    expect(result).toMatchObject({ score: 70, spread: 8.2, notes: ['b'], held: false, refused: 0, tokens: 300 })
    expect(result.judge).toBe(judgeVersion({}, MARK))
  })

  it('has no score when a sample stays invalid', async () => {
    const bad = { text: '{}', tokens: 0 }
    const { call } = fake([bad, bad, answer(60), answer(70)])
    const result = await judgeSet(set, { call, criteriaMark: MARK, settings: {}, encode })
    expect(result.score).toBeUndefined()
    expect(result.problem).toBe('2 of 3 samples are valid.')
  })
})

describe('checkBundle', () => {
  const run = (notes: string[], limit: number, answers: (ModelAnswer | Error)[] = [okCheck()]) => {
    const { call, requests } = fake(answers)
    return checkBundle(notes, limit, { call, checkModel: 'check-model' }).then((result) => ({ result, requests }))
  }

  it.each([
    'stage',
    'stages',
    'pipeline',
    'pipelines',
    'reference',
    'references',
    'refine',
    'wish',
    'wishes',
    'Wishem',
    'workbench',
    'prompt',
    'generate',
    'asset',
    'assets',
  ])('replaces the word %s in a note, in any case, and still asks the check', async (word) => {
    for (const form of [word, word.toUpperCase(), word.toLowerCase()]) {
      const { result, requests } = await run([`Use a ${form}, please.`], 3)
      expect(result.ok).toBe(true)
      expect(result.notes).toEqual(['Use a [removed], please.'])
      expect(result.leaked).toBe(true)
      expect(requests).toHaveLength(1)
      expect(requests[0].text).toContain('[removed]')
      expect(requests[0].text).not.toContain(form)
    }
  })

  it('passes a longer word that holds a listed word', async () => {
    const { result, requests } = await run(['The backstage glow, the prompted pose, and assetless edges are good.'], 3)
    expect(result.ok).toBe(true)
    expect(requests).toHaveLength(1)
  })

  it('keeps the first notes up to the limit, and passes the limit unchanged', async () => {
    const over = await run(['a', 'b', 'c', 'd'], 3)
    expect(over.result).toMatchObject({ ok: true, notes: ['a', 'b', 'c'], leaked: true })
    expect(over.requests[0].text).not.toContain('"d"')
    expect((await run(['a', 'b', 'c'], 3)).result).toMatchObject({ ok: true, notes: ['a', 'b', 'c'], leaked: false })
  })

  it('cuts a note of more than 500 characters to 500, and passes 500 unchanged', async () => {
    const long = await run(['x'.repeat(501)], 3)
    expect(long.result).toMatchObject({ ok: true, notes: ['x'.repeat(500)], leaked: true })
    expect((await run(['x'.repeat(500)], 3)).result).toMatchObject({ ok: true, leaked: false })
  })

  it('passes a bundle of long notes that only describe the pictures', async () => {
    const note =
      'The ship is dark blue and the edge is soft. The wings are wide and the lights near the nose are small, so the shape is easy to read at a small size. The colours stay close to each other and the body has no sharp break.'
    expect(note.length).toBeGreaterThan(200)
    const { result, requests } = await run([note, note, note], 3)
    expect(result.ok).toBe(true)
    expect(requests).toHaveLength(1)
  })

  it('asks the check model with the check text, the notes, and no image', async () => {
    const { result, requests } = await run(['One.', 'Two.'], 3, [okCheck(42)])
    expect(result).toEqual({ ok: true, notes: ['One.', 'Two.'], leaked: false, reason: 'fine', tokens: 42 })
    expect(requests).toHaveLength(1)
    expect(requests[0]).toMatchObject({ model: 'check-model', system: checkSystemText(CRITERIA_MARKER), images: [] })
    expect(requests[0].text).toContain('One.')
    expect(requests[0].text).toContain('Two.')
  })

  it('passes the rewritten notes when the check answers leak true, with its reason and tokens', async () => {
    const { result } = await run(['Quotes the FAKE-PRIVATE line.'], 3, [
      leakCheck(['Quotes a line.'], 'quotes the criteria', 7),
    ])
    expect(result).toEqual({
      ok: true,
      notes: ['Quotes a line.'],
      leaked: true,
      reason: 'quotes the criteria',
      tokens: 7,
    })
    expect(JSON.stringify(result.notes)).not.toContain('FAKE-PRIVATE')
  })

  it('passes the notes unchanged when the check answers no leak, even with notes in the answer', async () => {
    const text = JSON.stringify({ leak: false, reason: 'fine', notes: ['other'] })
    const { result } = await run(['Fine.'], 3, [{ text, tokens: 1 }])
    expect(result).toMatchObject({ ok: true, notes: ['Fine.'], leaked: false })
  })

  it('cuts the rewritten notes to the limits, and replaces a feature word in them', async () => {
    const rewritten = ['a prompt', 'b', 'c', 'd']
    const { result } = await run(['x'], 3, [leakCheck(rewritten)])
    expect(result.notes).toEqual(['a [removed]', 'b', 'c'])
  })

  it('drops an empty rewritten note, and keeps no note when the rewrite has none', async () => {
    expect((await run(['x', 'y'], 3, [leakCheck(['', 'kept'])])).result.notes).toEqual(['kept'])
    expect((await run(['x'], 3, [leakCheck([])])).result).toMatchObject({ ok: true, notes: [], leaked: true })
  })

  it.each([
    ['text that is not JSON', 'nope'],
    ['a JSON array', '[]'],
    ['no leak', '{"reason":"x"}'],
    ['leak as text', '{"leak":"false","reason":"x"}'],
    ['no reason', '{"leak":false}'],
    ['a reason that is not text', '{"leak":false,"reason":1}'],
    ['a leak with no notes', '{"leak":true,"reason":"x"}'],
    ['a leak with notes that are not a list', '{"leak":true,"reason":"x","notes":"a"}'],
    ['a leak with a note that is not text', '{"leak":true,"reason":"x","notes":[1]}'],
  ])('refuses an invalid check answer: %s', async (_name, text) => {
    const { result } = await run(['Fine.'], 3, [{ text, tokens: 3 }])
    expect(result.ok).toBe(false)
    expect(result.tokens).toBe(3)
    expect(result.reason).toBe('The check answer is not of the form.')
  })

  it.each([
    ['json', '```json\n{"leak":true,"reason":"x","notes":["Ok."]}\n```'],
    ['no language', '```\n{"leak":true,"reason":"x","notes":["Ok."]}\n```'],
  ])('accepts one check answer in a fence with %s', async (_name, text) => {
    const { result } = await run(['Fine.'], 3, [{ text, tokens: 3 }])
    expect(result).toEqual({ ok: true, notes: ['Ok.'], leaked: true, reason: 'x', tokens: 3 })
  })

  it.each([
    ['text before the fence', 'Sure:\n```json\n{"leak":false,"reason":"x"}\n```'],
    ['text after the fence', '```json\n{"leak":false,"reason":"x"}\n```\nDone.'],
  ])('refuses a fenced check answer with %s', async (_name, text) => {
    const { result } = await run(['Fine.'], 3, [{ text, tokens: 3 }])
    expect(result.reason).toBe('The check answer is not of the form.')
  })

  it('needs no check ask for no notes', async () => {
    const { result, requests } = await run([], 3, [])
    expect(result).toEqual({ ok: true, notes: [], leaked: false, reason: '', tokens: 0 })
    expect(requests).toHaveLength(0)
  })

  it('is not ok when the check command fails', async () => {
    const { result } = await run(['Fine.'], 3, [new ModelCommandError('The command timed out.')])
    expect(result.ok).toBe(false)
    expect(result.reason).toContain('The command timed out.')
  })

  it('passes another error of the call', async () => {
    await expect(run(['Fine.'], 3, [new Error('no criteria')])).rejects.toThrow('no criteria')
  })
})

describe('the rewrite of a leaking bundle', () => {
  const opts = (call: ModelCall, settings = { samples: 1 }) => ({ call, criteriaMark: MARK, settings, encode })

  it('passes the rewritten notes on and makes no new sample when the check finds a leak', async () => {
    const { call, requests } = fake([
      answer(60, ['The FAKE-PRIVATE line is not met. The edge is soft.'], 100),
      leakCheck(['The edge is soft.'], 'quotes', 5),
    ])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(requests).toHaveLength(2)
    expect(result).toMatchObject({
      score: 60,
      spread: 0,
      notes: ['The edge is soft.'],
      held: false,
      refused: 1,
      tokens: 105,
    })
    expect(JSON.stringify(result.notes)).not.toContain('FAKE-PRIVATE')
    expect(result.rawRefused).toEqual([['The FAKE-PRIVATE line is not met. The edge is soft.']])
  })

  it('passes a clean note unchanged', async () => {
    const { call } = fake([answer(60, ['The edge is soft.']), okCheck(5)])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(result).toMatchObject({ notes: ['The edge is soft.'], held: false, refused: 0 })
    expect(result.rawRefused).toEqual([])
  })

  it('passes a note with a feature word on in place, with the word replaced, after one check ask', async () => {
    const { call, requests } = fake([answer(60, ['Use a reference with more contrast.'], 100), okCheck(5)])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(requests).toHaveLength(2)
    expect(result).toMatchObject({ notes: ['Use a [removed] with more contrast.'], held: false, refused: 1 })
  })

  it('does not put the score of a new sample in the mean when the check answer is not usable', async () => {
    const { call } = fake([answer(80, ['a']), { text: 'x', tokens: 0 }, answer(0, ['b']), okCheck()])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(result).toMatchObject({ score: 80, notes: ['b'], refused: 1 })
  })

  it('holds the notes after three check answers that are not usable', async () => {
    const bad = { text: 'x', tokens: 1 }
    const { call, requests } = fake([answer(70, ['one']), bad, answer(1, ['two']), bad, answer(2, ['three']), bad])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(requests).toHaveLength(6)
    expect(result).toMatchObject({ score: 70, notes: [], held: true, refused: 3 })
    expect(result.rawRefused).toEqual([['one'], ['two'], ['three']])
    expect(result.problem).toBeUndefined()
  })

  it('keeps the first 3 notes of a picture when the sample has more, with no new sample', async () => {
    const { call, requests } = fake([answer(50, ['a', 'b', 'c', 'd']), okCheck()])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(requests).toHaveLength(2)
    expect(result).toMatchObject({ notes: ['a', 'b', 'c'], refused: 1 })
  })

  it('allows 5 notes for a set', async () => {
    const { call } = fake([answer(50, ['a', 'b', 'c', 'd', 'e']), okCheck()])
    const result = await judgeSet([{ name: 'x', picture: picture(8, 8) }], opts(call))
    expect(result).toMatchObject({ notes: ['a', 'b', 'c', 'd', 'e'], refused: 0 })
  })

  it('checks each picture of a list, and keeps each rawRefused', async () => {
    const { call } = fake([answer(50, ['stage talk']), okCheck(), answer(60, ['fine two']), okCheck()])
    const results = await judgePictures([named(picture(8, 8)), named(picture(8, 8))], opts(call))
    expect(results.map((r) => r.refused)).toEqual([1, 0])
    expect(results[0].notes).toEqual(['[removed] talk'])
    expect(results[1].rawRefused).toEqual([])
  })

  it('passes the rewritten notes of a set on', async () => {
    const { call } = fake([answer(50, ['a: FAKE-PRIVATE']), leakCheck(['a: fine'])])
    const result = await judgeSet([{ name: 'x', picture: picture(8, 8) }], opts(call))
    expect(result).toMatchObject({ score: 50, notes: ['a: fine'], held: false, refused: 1 })
  })

  it('checks no bundle when a sample is missing', async () => {
    const bad = { text: 'x', tokens: 0 }
    const { call, requests } = fake([bad, bad])
    const [result] = await judgePictures([named(picture(8, 8))], opts(call))
    expect(requests).toHaveLength(2)
    expect(result.held).toBe(false)
    expect(result.problem).toBe('0 of 1 samples are valid.')
  })
})
