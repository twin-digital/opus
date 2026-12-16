// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { checkSystemText, judgeSystemText, setJudgeSystemText } from '../stages/judge-core.js'
import { judgeFixedTexts } from './node.js'

const MARKER = '{{criteria}}'

describe('judgeFixedTexts', () => {
  it('gives the three system texts of the judge in the marker form', async () => {
    const texts = await judgeFixedTexts()
    expect(texts).toEqual([judgeSystemText(MARKER), setJudgeSystemText(MARKER), checkSystemText(MARKER)])
    for (const text of texts) {
      expect(text).toContain(MARKER)
    }
  })
})
