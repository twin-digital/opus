import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { GUIDE_FOLDER } from './guide.js'

let pixellab = ''

beforeAll(async () => {
  pixellab = await readFile(join(GUIDE_FOLDER, 'pixellab.md'), 'utf8')
})

const sectionOf = (text: string, title: string): string => {
  const start = text.indexOf(`\n## ${title}\n`)
  expect(start, `section ${title}`).toBeGreaterThanOrEqual(0)
  const rest = text.slice(start + 1)
  const next = rest.indexOf('\n## ', 1)
  return next < 0 ? rest : rest.slice(0, next)
}

describe('the section Small sprites of the topic pixellab', () => {
  it('names the limit of the service and the limit that is a choice of Wishem', () => {
    const body = sectionOf(pixellab, 'Small sprites')
    expect(body).toContain('The lower limit of the service is 16 pixels, and only for a square image.')
    expect(body).toContain('The limit of 32 pixels is a choice of Wishem.')
  })

  it('gives one method for a narrow slot and one for a small square slot', () => {
    const body = sectionOf(pixellab, 'Small sprites')
    expect(body).toContain('### A narrow slot')
    expect(body).toContain('### A small square slot')
    expect(body).toMatch(/Do not crop or stretch/)
  })

  it('says when the outline step must not run and that it keeps the inner colors', () => {
    const body = sectionOf(pixellab, 'Small sprites')
    expect(body).toContain('### The outline')
    expect(body).toMatch(/Do not run an outline step on a slot that is narrower than 8 pixels/)
    expect(body).toMatch(/changes no visible pixel/)
  })
})
