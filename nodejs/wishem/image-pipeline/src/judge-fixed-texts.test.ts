// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  animationJudgeSystemText,
  judgeSystemText,
  screenshotJudgeSystemText,
  setJudgeSystemText,
} from '../stages/judge-core.js'
import { judgeFixedTexts } from './node.js'

const MARKER = '{{criteria}}'

describe('judgeFixedTexts', () => {
  it('gives the four system texts of the judge, in the order picture, set, animation, screenshot in the marker form', async () => {
    const texts = await judgeFixedTexts()
    expect(texts).toEqual([
      judgeSystemText(MARKER),
      setJudgeSystemText(MARKER),
      animationJudgeSystemText(MARKER),
      screenshotJudgeSystemText(MARKER),
    ])
    for (const text of texts) {
      expect(text).toContain(MARKER)
    }
  })
})
