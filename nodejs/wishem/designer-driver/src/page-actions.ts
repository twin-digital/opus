import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import type { CallResult, WishLogLine } from './index.js'
import type { PageActions } from './page-host.js'
import { fillControl, listControls } from './page-controls.js'
import { formatState, readState } from './page-state.js'
import { sessionFolder } from './session-file.js'

const LOCATOR_MS = 5000
const START_MS = 10_000
const POLL_MS = 1000
const QUIET_POLLS = 4
const ROLES = ['button', 'checkbox', 'radio', 'tab', 'link', 'menuitem', 'switch'] as const

const DOCK = 'aside[aria-label="Wishes"]'

const fail = (command: string, message: string): CallResult => ({
  exitCode: 1,
  out: '',
  err: `${command}: ${message}`,
})

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })

export interface ReplyInput {
  /**
   * The text of the last wish of the session, or `undefined`.
   */
  text: string | undefined
  /**
   * The time (ISO) at which the session sent that wish, or `undefined`.
   */
  sentAt?: string | undefined
  reply: string
  /**
   * The seconds of work: the time that a question waited for the person is not in it.
   */
  seconds: number
  /**
   * The seconds that a question waited for the person.
   */
  waitedSeconds: number
  limit: number
  timedOut: boolean
  now: Date
}

/**
 * The output of `wait-reply` and the line of the wish log.
 */
export const replyResult = (input: ReplyInput): { result: CallResult; line: WishLogLine } => ({
  result: {
    exitCode: input.timedOut ? 2 : 0,
    out: `${input.reply}\nwait-reply: ${input.timedOut ? `limit ${String(input.limit)}` : String(input.seconds)} s\n`,
  },
  line: {
    at: input.now.toISOString(),
    text: input.text ?? '',
    ...(input.sentAt === undefined ? {} : { wishAt: input.sentAt }),
    seconds: input.seconds,
    waitedSeconds: input.waitedSeconds,
    timedOut: input.timedOut,
    reply: input.reply,
  },
})

export interface QuestionInput {
  question: string
  buttons: string[]
}

/**
 * The output of `wait-reply` when a question waits for an answer. The exit code is 3. No line goes to the wish log.
 */
export const questionResult = (input: QuestionInput): CallResult => ({
  exitCode: 3,
  out: `${input.question}\nbuttons: ${input.buttons.join(', ')}\nwait-reply: question\n`,
})

/**
 * The seconds of one wish across its calls of `wait-reply`. A question that waits for the person ends a call. The
 * time from that end to the next call is the wait. `reset` starts a new wish.
 */
export const createWishClock = () => {
  let workMs = 0
  let waitedMs = 0
  let questionAt: number | undefined
  return {
    begin: (now: number) => {
      if (questionAt !== undefined) {
        waitedMs += now - questionAt
        questionAt = undefined
      }
    },
    question: (now: number, callMs: number) => {
      workMs += callMs
      questionAt = now
    },
    finish: (callMs: number) => {
      const done = { seconds: Math.round((workMs + callMs) / 1000), waitedSeconds: Math.round(waitedMs / 1000) }
      workMs = 0
      waitedMs = 0
      return done
    },
    reset: () => {
      workMs = 0
      waitedMs = 0
      questionAt = undefined
    },
  }
}

/**
 * The reason that `click` does not press, or `undefined` when the one control is enabled.
 */
export const clickProblem = (label: string, matches: { enabled: boolean }[]): string | undefined => {
  if (matches.length === 0) {
    return `click: no control has the name "${label}"`
  }
  if (matches.length > 1) {
    return `click: ${String(matches.length)} controls have the name "${label}"; use --in`
  }
  return matches[0]?.enabled ? undefined : `click: the control "${label}" is not enabled`
}

const text = (body: object, key: string): string => {
  const value = (body as Record<string, unknown>)[key]
  return typeof value === 'string' ? value : ''
}
const number = (body: object, key: string): number | undefined => {
  const value = (body as Record<string, unknown>)[key]
  return typeof value === 'number' ? value : undefined
}

const turnCount = (page: Page) => page.locator(`${DOCK} [aria-label="Conversation"] > *`).count()

interface ErrorRoot {
  querySelectorAll: (selector: string) => ArrayLike<{ checkVisibility: () => boolean }>
}

/**
 * The count of visible refusal elements under the dock. The baseline and the wait of `wish` both run it in the page.
 * The function holds no closure: Playwright serializes it. `root` is for tests.
 */
export const countShownErrors = (arg: { dockSelector: string; root?: ErrorRoot }): number => {
  const root: ErrorRoot = arg.root ?? document
  return Array.from(root.querySelectorAll(`${arg.dockSelector} [data-shown-error]`)).filter((el) =>
    el.checkVisibility(),
  ).length
}

/**
 * The CSS selector of the element with the aria-label, with the backslash and the double quote escaped.
 */
export const scopeSelector = (name: string): string =>
  `[aria-label="${name.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"]`

/**
 * The reason that `--in` does not give one scope, or `undefined` when the count is 0 or 1.
 */
export const scopeProblem = (name: string, count: number): string | undefined =>
  count > 1 ? `click: ${String(count)} elements have the name "${name}"` : undefined

const errorCount = (page: Page) => page.evaluate(countShownErrors, { dockSelector: DOCK })

const isWaiting = async (page: Page): Promise<boolean> =>
  (await page.locator(DOCK).getByText('Wishem waits for your answer').count()) > 0

const isBusy = async (page: Page): Promise<boolean> =>
  (await page.locator(DOCK).getByRole('button', { name: 'Stop', exact: true }).count()) > 0 ||
  (await page.locator(DOCK).getByText('Wishem is working').count()) > 0

const readTasks = async (page: Page): Promise<'working' | 'idle'> =>
  (await page.locator('[data-task-working]').count()) > 0 ? 'working' : 'idle'

const readQuestion = async (page: Page): Promise<{ question: string; buttons: string[] }> => {
  const request = page.locator(`${DOCK} [data-package-request]`).first()
  if ((await request.count()) === 0) {
    return { question: await readReply(page), buttons: [] }
  }
  const buttons = request.getByRole('button')
  const names: string[] = []
  for (let index = 0; index < (await buttons.count()); index++) {
    names.push((await buttons.nth(index).innerText({ timeout: LOCATOR_MS })).trim())
  }
  return { question: (await request.innerText({ timeout: LOCATOR_MS })).trim(), buttons: names }
}

const readReply = async (page: Page): Promise<string> => {
  const turns = page.locator(`${DOCK} [aria-label="Conversation"] > *`)
  const count = await turns.count()
  return count === 0 ? 'No wishes yet.' : await turns.nth(count - 1).innerText({ timeout: LOCATOR_MS })
}

/**
 * The actions of the page host for one project.
 */
export const createActions = (project: string): PageActions => {
  let lastWish: string | undefined
  const wishClock = createWishClock()
  let lastWishAt: string | undefined

  const wish = async (page: Page, body: object): Promise<CallResult> => {
    const wishText = text(body, 'text')
    const dock = page.locator(DOCK)
    const box = dock.getByRole('textbox', { name: 'Wish', exact: true })
    await box.waitFor({ state: 'visible', timeout: LOCATOR_MS })
    if (await box.isDisabled()) {
      const id = await box.getAttribute('aria-describedby')
      const reason = id === null ? '' : ((await page.locator(`[id="${id}"]`).first().textContent()) ?? '').trim()
      return fail('wish', reason === '' ? 'the wish box is not enabled' : reason)
    }
    const turns = await turnCount(page)
    const errors = await errorCount(page)
    await box.fill(wishText, { timeout: LOCATOR_MS })
    await box.press('Enter', { timeout: LOCATOR_MS })
    lastWish = wishText
    wishClock.reset()
    lastWishAt = new Date().toISOString()
    const started = page
      .waitForFunction(
        ({ dockSelector, turnsBefore }) => {
          const root = document.querySelector(dockSelector)
          if (root === null) {
            return false
          }
          const stop = [...root.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Stop')
          const now = root.querySelectorAll('[aria-label="Conversation"] > *').length
          return stop || now > turnsBefore
        },
        { dockSelector: DOCK, turnsBefore: turns },
        { timeout: START_MS },
      )
      .then(() => 'started' as const)
    const refused = page
      .waitForFunction(
        `(${countShownErrors.toString()})(${JSON.stringify({ dockSelector: DOCK })}) > ${String(errors)}`,
        undefined,
        { timeout: START_MS },
      )
      .then(() => 'refused' as const)
    const outcome = await Promise.any([started, refused]).catch(() => 'none' as const)
    if (outcome === 'started') {
      return { exitCode: 0, out: 'wish: sent\n' }
    }
    if (outcome === 'refused') {
      const shown = await dock.locator('[data-shown-error]:visible').last().innerText({ timeout: LOCATOR_MS })
      return fail('wish', shown.trim())
    }
    return fail('wish', 'the page did not start the wish')
  }

  const waitReply = async (page: Page, body: object): Promise<CallResult> => {
    const limit = number(body, 'timeout') ?? 900
    const begin = Date.now()
    wishClock.begin(begin)
    let quiet = 0
    let timedOut = false
    for (;;) {
      if (await isWaiting(page)) {
        wishClock.question(Date.now(), Date.now() - begin)
        return questionResult(await readQuestion(page))
      }
      if (await isBusy(page)) {
        quiet = 0
      } else {
        quiet++
      }
      if (quiet >= QUIET_POLLS) {
        break
      }
      if (Date.now() - begin >= limit * 1000) {
        timedOut = true
        break
      }
      await sleep(POLL_MS)
    }
    const reply = await readReply(page)
    const { seconds, waitedSeconds } = wishClock.finish(Date.now() - begin)
    const { result, line } = replyResult({
      text: lastWish,
      sentAt: lastWishAt,
      reply,
      seconds,
      waitedSeconds,
      limit,
      timedOut,
      now: new Date(),
    })
    mkdirSync(sessionFolder(project), { recursive: true, mode: 0o700 })
    appendFileSync(join(sessionFolder(project), 'wishes.jsonl'), `${JSON.stringify(line)}\n`)
    return result
  }

  const click = async (page: Page, body: object): Promise<CallResult> => {
    const label = text(body, 'label')
    const scopeName = (body as { in?: unknown }).in
    let scope: Locator | Page = page
    if (typeof scopeName === 'string') {
      const scopes = page.locator(scopeSelector(scopeName))
      const problem = scopeProblem(scopeName, await scopes.count())
      if (problem !== undefined) {
        return { exitCode: 1, out: '', err: problem }
      }
      scope = scopes.first()
    }
    const found: { locator: Locator; enabled: boolean }[] = []
    for (const role of ROLES) {
      const all = scope.getByRole(role, { name: label, exact: true })
      const count = await all.count()
      for (let index = 0; index < count; index++) {
        const locator = all.nth(index)
        if (await locator.isVisible()) {
          const disabled = (await locator.getAttribute('aria-disabled')) === 'true' || (await locator.isDisabled())
          found.push({ locator, enabled: !disabled })
        }
      }
    }
    const problem = clickProblem(label, found)
    if (problem !== undefined) {
      return { exitCode: 1, out: '', err: problem }
    }
    await found[0]?.locator.click({ timeout: LOCATOR_MS })
    await page
      .waitForFunction(() => document.querySelector('[aria-busy="true"]') === null, undefined, {
        timeout: LOCATOR_MS,
      })
      .catch(() => undefined)
    return { exitCode: 0, out: `click: ${label}\n` }
  }

  const key = async (page: Page, body: object): Promise<CallResult> => {
    const name = text(body, 'key')
    const hold = number(body, 'hold')
    const stage = page.locator('section[aria-label="Stage"]').first()
    if ((await stage.count()) === 0) {
      return fail('key', 'the page has no stage')
    }
    await stage.click({ timeout: LOCATOR_MS })
    if (hold === undefined) {
      await page.keyboard.press(name)
    } else {
      await page.keyboard.down(name)
      await sleep(hold)
      await page.keyboard.up(name)
    }
    return { exitCode: 0, out: `key: ${name}\n` }
  }

  const shot = async (page: Page, body: object): Promise<CallResult> => {
    const file = text(body, 'file')
    mkdirSync(dirname(file), { recursive: true })
    await page.screenshot({ path: file, fullPage: true })
    return { exitCode: 0, out: `shot: ${file}\n` }
  }

  const state = async (page: Page): Promise<CallResult> => ({
    exitCode: 0,
    out: `${formatState({
      ...(await readState(page)),
      tasks: await readTasks(page),
      agent: (await isBusy(page)) ? 'busy' : 'idle',
    })}\n`,
  })

  return { wish, 'wait-reply': waitReply, click, fill: fillControl, controls: listControls, key, shot, state }
}
