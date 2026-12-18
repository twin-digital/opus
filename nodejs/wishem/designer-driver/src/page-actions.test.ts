import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  clickProblem,
  countShownErrors,
  createActions,
  createWishClock,
  questionResult,
  replyResult,
  scopeProblem,
  scopeSelector,
} from './page-actions.js'

describe('replyResult', () => {
  const base = { text: 'Describe it', reply: 'One sentence.', now: new Date('2026-12-11T10:00:00.000Z') }

  it('prints the reply and the seconds, exit code 0, and gives the wish log line', () => {
    const { result, line } = replyResult({ ...base, seconds: 12, waitedSeconds: 0, limit: 900, timedOut: false })
    expect(result).toEqual({ exitCode: 0, out: 'One sentence.\nwait-reply: 12 s\n' })
    expect(line).toEqual({
      at: '2026-12-11T10:00:00.000Z',
      text: 'Describe it',
      seconds: 12,
      waitedSeconds: 0,
      timedOut: false,
      reply: 'One sentence.',
    })
  })

  it('gives the time of the wish in the log line so that one wish counts once', () => {
    const { line } = replyResult({
      ...base,
      sentAt: '2026-12-11T09:59:00.000Z',
      seconds: 1,
      waitedSeconds: 0,
      limit: 9,
      timedOut: false,
    })
    expect(line.wishAt).toBe('2026-12-11T09:59:00.000Z')
  })

  it('prints the limit, exit code 2, and timedOut: true at the limit', () => {
    const { result, line } = replyResult({ ...base, seconds: 5, waitedSeconds: 0, limit: 5, timedOut: true })
    expect(result).toEqual({ exitCode: 2, out: 'One sentence.\nwait-reply: limit 5 s\n' })
    expect(line.timedOut).toBe(true)
    expect(line.seconds).toBe(5)
  })

  it('gives an empty text when no wish was sent in the session', () => {
    expect(
      replyResult({ ...base, text: undefined, seconds: 1, waitedSeconds: 0, limit: 9, timedOut: false }).line.text,
    ).toBe('')
  })
})

describe('clickProblem', () => {
  it('says that no control has the name', () => {
    expect(clickProblem('Run', [])).toBe('click: no control has the name "Run"')
  })

  it('says how many controls have the name', () => {
    expect(clickProblem('Save', [{ enabled: true }, { enabled: true }, { enabled: false }])).toBe(
      'click: 3 controls have the name "Save"; use --in',
    )
    expect(clickProblem('Save', [{ enabled: true }, { enabled: true }])).toBe(
      'click: 2 controls have the name "Save"; use --in',
    )
  })

  it('says that the one control is not enabled', () => {
    expect(clickProblem('Run', [{ enabled: false }])).toBe('click: the control "Run" is not enabled')
  })

  it('gives no problem for one enabled control', () => {
    expect(clickProblem('Run', [{ enabled: true }])).toBeUndefined()
  })
})

describe('countShownErrors', () => {
  const root = (visible: boolean[]) => ({
    querySelectorAll: (selector: string) =>
      selector === 'aside [data-shown-error]' ? visible.map((v) => ({ checkVisibility: () => v })) : [],
  })

  it('counts only the visible elements', () => {
    expect(countShownErrors({ dockSelector: 'aside', root: root([false, true, true]) })).toBe(2)
  })

  it('counts 0 when each element is hidden', () => {
    expect(countShownErrors({ dockSelector: 'aside', root: root([false]) })).toBe(0)
  })
})

describe('scopeSelector', () => {
  it('escapes the double quote and the backslash', () => {
    expect(scopeSelector('a"b\\c')).toBe('[aria-label="a\\"b\\\\c"]')
  })
})

describe('scopeProblem', () => {
  it('says how many elements have the name', () => {
    expect(scopeProblem('Panel', 2)).toBe('click: 2 elements have the name "Panel"')
  })

  it('gives no problem for 0 or 1 element', () => {
    expect(scopeProblem('Panel', 0)).toBeUndefined()
    expect(scopeProblem('Panel', 1)).toBeUndefined()
  })
})

describe('createWishClock', () => {
  it('counts the time from a question to the next call as the wait', () => {
    const clock = createWishClock()
    clock.begin(0)
    clock.question(10_000, 10_000)
    clock.begin(70_000)
    expect(clock.finish(5000)).toEqual({ seconds: 15, waitedSeconds: 60 })
  })

  it('counts no wait when no question ended a call', () => {
    const clock = createWishClock()
    clock.begin(0)
    expect(clock.finish(3000)).toEqual({ seconds: 3, waitedSeconds: 0 })
  })

  it('starts again after a finish or a reset', () => {
    const clock = createWishClock()
    clock.question(1000, 1000)
    clock.reset()
    clock.begin(9000)
    expect(clock.finish(2000)).toEqual({ seconds: 2, waitedSeconds: 0 })
    expect(clock.finish(0)).toEqual({ seconds: 0, waitedSeconds: 0 })
  })
})

describe('questionResult', () => {
  it('prints the question and the buttons with exit code 3', () => {
    expect(questionResult({ question: 'Add widget to the product?', buttons: ['Allow', 'Deny'] })).toEqual({
      exitCode: 3,
      out: 'Add widget to the product?\nbuttons: Allow, Deny\nwait-reply: question\n',
    })
  })
})

describe('replyResult with a wait', () => {
  it('records the seconds of work and the seconds of the wait in separate fields', () => {
    const { result, line } = replyResult({
      text: 'add noise',
      reply: 'Done.',
      seconds: 20,
      waitedSeconds: 40,
      limit: 900,
      timedOut: false,
      now: new Date('2026-12-11T10:00:00.000Z'),
    })
    expect(line.seconds).toBe(20)
    expect(line.waitedSeconds).toBe(40)
    expect(result.out).toBe('Done.\nwait-reply: 20 s\n')
  })
})

const WAITING_TEXT = 'Wishem waits for your answer'

const fakePage = (waitingPolls: number): Page => {
  let polls = 0
  let seen = false
  const waiting = () => polls < waitingPolls
  const locator = {
    getByText: (text: string) => ({
      count: () => {
        if (text !== WAITING_TEXT) {
          return Promise.resolve(0)
        }
        seen = waiting()
        polls++
        return Promise.resolve(seen ? 1 : 0)
      },
    }),
    getByRole: () => ({ count: () => Promise.resolve(seen ? 1 : 0) }),
  }
  const buttons = ['Allow', 'Deny']
  const request = {
    first: () => request,
    count: () => Promise.resolve(1),
    innerText: () => Promise.resolve('Add widget to the product?'),
    getByRole: () => ({
      count: () => Promise.resolve(buttons.length),
      nth: (index: number) => ({ innerText: () => Promise.resolve(buttons[index] ?? '') }),
    }),
  }
  return {
    locator: (selector: string) =>
      selector.includes('data-package-request') ? request
      : selector.includes('Conversation') ?
        { count: () => Promise.resolve(1), nth: () => ({ innerText: () => Promise.resolve('Done.') }) }
      : locator,
  } as unknown as Page
}

/**
 * A page with no panel, no run area, and an idle agent.
 */
const statePage = (working: number): Page => {
  const reads: unknown[] = [{ panel: false }, undefined, []]
  const none = { count: () => Promise.resolve(0) }
  return {
    evaluate: () => Promise.resolve(reads.shift()),
    locator: (selector: string) =>
      selector === '[data-task-working]' ?
        { count: () => Promise.resolve(working) }
      : { getByRole: () => none, getByText: () => none },
  } as unknown as Page
}

describe('state', () => {
  it.each([
    [0, 'idle'],
    [2, 'working'],
  ])('prints tasks: %s working statuses as %s', async (working, tasks) => {
    const state = createActions('unused').state
    if (state === undefined) {
      throw new Error('no state action')
    }
    const result = await state(statePage(working), {})
    expect(result.out).toBe(`panel: none\ntasks: ${tasks}\nagent: idle\n`)
  })
})

describe('shot', () => {
  it('makes the missing folders of the path and saves the screenshot', async () => {
    const root = mkdtempSync(join(tmpdir(), 'driver-shot-'))
    try {
      const file = join(root, 'a', 'b', 'c.png')
      const screenshot = vi.fn((options: { path: string }) => {
        expect(statSync(join(root, 'a', 'b')).isDirectory()).toBe(true)
        return Promise.resolve(options.path)
      })
      const shot = createActions('unused').shot
      if (shot === undefined) {
        throw new Error('no shot action')
      }
      const result = await shot({ screenshot } as unknown as Page, { file })
      expect(result).toEqual({ exitCode: 0, out: `shot: ${file}\n` })
      expect(screenshot).toHaveBeenCalledWith({ path: file, fullPage: true })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

const readLog = (project: string): { seconds: number; waitedSeconds: number; timedOut: boolean }[] =>
  readFileSync(join(project, '.wishem', 'driver', 'wishes.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as { seconds: number; waitedSeconds: number; timedOut: boolean })

describe('wait-reply with a question that waits', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns at once with exit code 3, the question, and the buttons, and logs no line', async () => {
    const project = mkdtempSync(join(tmpdir(), 'driver-wait-'))
    try {
      const waitReply = createActions(project)['wait-reply']
      if (waitReply === undefined) {
        throw new Error('no wait-reply action')
      }
      const result = await waitReply(fakePage(99), { timeout: 900 })
      expect(result.exitCode).toBe(3)
      expect(result.out).toBe('Add widget to the product?\nbuttons: Allow, Deny\nwait-reply: question\n')
      expect(existsSync(join(project, '.wishem', 'driver', 'wishes.jsonl'))).toBe(false)
    } finally {
      rmSync(project, { recursive: true, force: true })
    }
  })

  it('logs one line for the wish, with the work time and the wait time, after the answer', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] })
    const project = mkdtempSync(join(tmpdir(), 'driver-wait-'))
    try {
      const waitReply = createActions(project)['wait-reply']
      if (waitReply === undefined) {
        throw new Error('no wait-reply action')
      }
      const page = fakePage(1)
      const first = waitReply(page, {})
      await vi.advanceTimersByTimeAsync(0)
      expect((await first).exitCode).toBe(3)
      await vi.advanceTimersByTimeAsync(60_000)
      const second = waitReply(page, {})
      await vi.advanceTimersByTimeAsync(20_000)
      expect((await second).exitCode).toBe(0)
      const lines = readLog(project)
      expect(lines).toHaveLength(1)
      expect(lines[0]?.waitedSeconds).toBe(60)
      expect(lines[0]?.seconds).toBe(3)
    } finally {
      rmSync(project, { recursive: true, force: true })
    }
  })

  it('gives the replies of one wish the same wishAt', async () => {
    const project = mkdtempSync(join(tmpdir(), 'driver-wish-'))
    try {
      const actions = createActions(project)
      const wish = actions.wish
      const waitReply = actions['wait-reply']
      if (wish === undefined || waitReply === undefined) {
        throw new Error('no wish or wait-reply action')
      }
      const box = {
        waitFor: () => Promise.resolve(),
        count: () => Promise.resolve(0),
        isDisabled: () => Promise.resolve(false),
        fill: () => Promise.resolve(),
        press: () => Promise.resolve(),
      }
      const page = {
        locator: (selector: string) =>
          selector.includes('Conversation') ?
            { count: () => Promise.resolve(1), nth: () => ({ innerText: () => Promise.resolve('Done.') }) }
          : {
              getByRole: () => box,
              getByText: () => ({ count: () => Promise.resolve(0) }),
            },
        evaluate: () => Promise.resolve(0),
        waitForFunction: () => Promise.resolve(),
      } as unknown as Page
      expect((await wish(page, { text: 'Add a hat' })).exitCode).toBe(0)
      await waitReply(page, {})
      await waitReply(page, {})
      const lines = readFileSync(join(project, '.wishem', 'driver', 'wishes.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as { wishAt?: string })
      expect(lines).toHaveLength(2)
      expect(typeof lines[0]?.wishAt).toBe('string')
      expect(lines[1]?.wishAt).toBe(lines[0]?.wishAt)
    } finally {
      rmSync(project, { recursive: true, force: true })
    }
  })

  it('looks for the text that the prompt box of the workbench shows', () => {
    const box = readFileSync(new URL('../../workbench-app/src/components/PromptBox.tsx', import.meta.url), 'utf8')
    expect(box).toContain(`'${WAITING_TEXT}'`)
    expect(readFileSync(new URL('./page-actions.ts', import.meta.url), 'utf8')).toContain(`'${WAITING_TEXT}'`)
  })
})
