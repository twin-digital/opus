import { expect as baseExpect, test, type Page } from '@playwright/test'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import type { Model } from '@thrashplay/wishem-core'
import { webSocketChannel, type Input, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import {
  MOVE_X_FIELD,
  MOVE_Y_FIELD,
  PAD_FIELD,
  RUNNER_COMPONENT,
  SWINGS_FIELD,
  SWORD_FIELD,
  X_FIELD,
} from '@thrashplay/wishem-sample-product'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { within } from './bytes-support.js'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

/**
 * Steps 2 to 11 of "The test guide" of the change `1573-gamepad-input-map` with the fake gamepad, and the steps of
 * the scenario "The same gamepad steps". The server `--input-map` runs a scripted adapter. Each wait is expected
 * under 2 seconds and has its own limit of 10 seconds. The test has about 80 waits, so the timeout is 900 seconds.
 */
test.describe.configure({ mode: 'serial' })
const WAIT_MS = 10_000
test.setTimeout(900_000)
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS })
const expect = baseExpect.configure({ timeout: WAIT_MS })

const BASE = e2eUrl('input-map')
const STEP_MS = 50
const WISH = 'add the gamepad to the runner'
const REPLY = 'The runner takes the gamepad.'
const NOTE = 'The input map Runner is not correct: The dead zone 2 is not from 0 to less than 1.'
const FAKE = fileURLToPath(new URL('../../renderer-react/test-support/fake-gamepad.js', import.meta.url))
const EXPECTED = fileURLToPath(
  new URL('../../sample-product/fixtures/input-map/expected-fields-gamepad.json', import.meta.url),
)

const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const stage = (page: Page) => run(page).getByRole('region', { name: 'Stage' })
const status = (page: Page) => run(page).getByRole('status', { name: 'Run state' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const dock = (page: Page) => page.getByRole('complementary', { name: 'Wishes' })
const wishBox = (page: Page) => dock(page).getByRole('textbox', { name: 'Wish' })

/**
 * The text of the fixture view. `x` is a pattern.
 */
const line = (move: string, sword: boolean, swings: number, ready: boolean, x = '[0-9.]+') =>
  new RegExp(
    `^x ${x} · move ${move.replaceAll('.', '\\.')} · sword ${String(sword)} · swings ${String(swings)}${ready ? ' · Controller ready' : ''}$`,
  )

const viewsFolder = async (): Promise<string> =>
  (
    (await (await fetch(`${BASE}/__wish-requests`, { signal: AbortSignal.timeout(WAIT_MS) })).json()) as {
      folders: { views: string }
    }
  ).folders.views

/**
 * Waits until `check` holds after an event of the link.
 */
const until = (port: Port, name: string, check: () => boolean): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      unsubscribe()
      reject(new Error(`Timeout of ${String(WAIT_MS)} ms while waiting for: ${name}`))
    }, WAIT_MS)
    const done = () => {
      if (check()) {
        clearTimeout(timer)
        unsubscribe()
        resolve()
      }
    }
    const unsubscribe = port.subscribe(done)
    done()
  })

const fieldsOf = (port: Port): Record<string, unknown> => {
  const fields =
    (port.read().store as Model | undefined)?.entities
      .flatMap((entity) => entity.components)
      .find((component) => component.id === RUNNER_COMPONENT)?.fields ?? {}
  return {
    ...fields,
    moveX: fields[MOVE_X_FIELD],
    moveY: fields[MOVE_Y_FIELD],
    sword: fields[SWORD_FIELD],
    swings: fields[SWINGS_FIELD],
    pad: fields[PAD_FIELD],
  }
}

/**
 * Waits until the model of play holds the stick and the gamepad flag, so that each send before is applied.
 */
const settled = (play: Play, moveX: number, pad: boolean): Promise<void> =>
  until(
    play.port,
    `moveX ${String(moveX)} and pad ${String(pad)}`,
    () => fieldsOf(play.port).moveX === moveX && fieldsOf(play.port).pad === pad,
  )

const ticksOf = (port: Port) => (port.read().time as { ticks: number }).ticks

interface Play {
  port: Port
  /**
   * The inputs that `play` applied after the link opened.
   */
  applied: RecordedInput[]
  /**
   * The values of each applied `update/send`.
   */
  sends: () => unknown[]
  close: () => void
}

/**
 * Opens a link with one port in `WAIT_MS`. A link that opens after the limit is closed.
 */
const openWithin = async (name: string, url: string, kind: 'input' | 'output') => {
  const id = 'gamepad-guide'
  const socket = new WebSocket(url)
  const opening = webSocketChannel(socket).then((channel) => openTestLink(channel, [{ id, kind }]))
  try {
    const link = await within(name, opening, WAIT_MS)
    const port: Port = link.ports[id]
    return { link, port }
  } catch (error) {
    socket.close()
    void opening.then(
      (late) => {
        late.close()
      },
      () => undefined,
    )
    throw error
  }
}

const openPlay = async (url: string): Promise<Play> => {
  const { link, port } = await openWithin('the link of play', url, 'output')
  const applied: RecordedInput[] = []
  port.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input)
    }
  })
  return {
    port,
    applied,
    sends: () =>
      applied
        .filter(({ type }) => type === 'update/send')
        .map(({ payload }) => (payload as { values: unknown }).values),
    close: () => {
      link.close()
    },
  }
}

const values = (moveX: number, moveY: number, sword: boolean, gamepad: boolean) => ({ moveX, moveY, sword, gamepad })

interface Session {
  /**
   * Waits for `play` to run, and opens its link.
   */
  play: () => Promise<Play>
  /**
   * Sends an input to `play` through the workbench link.
   */
  send: (input: Input) => Promise<void>
  /**
   * Stops `play` and closes each link.
   */
  end: () => Promise<void>
}

const openSession = async (): Promise<Session> => {
  const { link: workbench, port: manager } = await openWithin(
    'the link of the workbench',
    e2eLink('input-map'),
    'input',
  )
  const entry = (): ConstructEntry | undefined =>
    (manager.read().constructs as ConstructList | undefined)?.constructs.play
  const links: Play[] = []
  return {
    play: async () => {
      await until(manager, 'play runs with a link', () => entry()?.status === 'running' && entry()?.link !== undefined)
      const play = await openPlay(entry()?.link ?? '')
      links.push(play)
      await until(play.port, 'the model of play', () => X_FIELD in fieldsOf(play.port))
      return play
    },
    send: async (input) => {
      await within(`the send of ${input.type}`, manager.submit(constructInputs.send('play', input)), WAIT_MS)
    },
    end: async () => {
      links.forEach((play) => {
        play.close()
      })
      try {
        if (entry() !== undefined && entry()?.status !== 'stopped') {
          await within('the stop of play', manager.submit(constructInputs.stop('play')), WAIT_MS)
          await until(manager, 'play stopped', () => entry()?.status === 'stopped')
        }
      } catch (error) {
        // A throw here replaces the error of the test.
        console.warn(error)
      } finally {
        workbench.close()
      }
    },
  }
}

/**
 * Sends `count` times `time/advance` and waits for the ticks.
 */
const advance = async (session: Session, play: Play, count: number) => {
  const start = ticksOf(play.port)
  for (let tick = 0; tick < count; tick += 1) {
    await session.send({ type: 'time/advance', payload: { ms: STEP_MS } })
  }
  await until(play.port, `${String(count)} ticks`, () => ticksOf(play.port) === start + count)
}

interface FakeMethods {
  connect: () => void
  set: (state: { axes?: number[]; pressed?: string[] }) => void
  disconnect: () => void
}

const fake = async (
  page: Page,
  method: keyof FakeMethods,
  state?: { axes?: number[]; pressed?: string[] },
): Promise<void> => {
  await within(
    `the call ${method} of the fake gamepad`,
    page.evaluate(
      ({ name, argument }) => {
        const pad = (globalThis as unknown as { wishemFakeGamepad: Record<string, (value?: unknown) => void> })
          .wishemFakeGamepad
        pad[name](argument)
      },
      { name: method, argument: state },
    ),
    WAIT_MS,
  )
}

/**
 * Waits for `count` animation frames of the page.
 */
const frames = (page: Page, count: number) =>
  within(
    `${String(count)} frames`,
    page.evaluate(
      (left) =>
        new Promise<void>((resolve) => {
          const next = (remaining: number) => {
            if (remaining <= 0) {
              resolve()
            } else {
              requestAnimationFrame(() => {
                next(remaining - 1)
              })
            }
          }
          next(left)
        }),
      count,
    ),
    WAIT_MS,
  )

const errorsOf = (page: Page): string[] => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text())
    }
  })
  return errors
}

const pause = async (page: Page) => {
  await control(page, 'Pause').click()
  await expect(status(page)).toHaveText('Paused')
}

test('steps 2 to 11: the stage reads the gamepad of the input map, and the same gamepad steps', async ({ page }) => {
  const errors = errorsOf(page)
  await page.addInitScript({ path: FAKE })
  const session = await openSession()
  let file = ''
  try {
    file = join(await viewsFolder(), 'Runner.input.json')
    await page.goto('/')
    const area = stage(page)
    const shown = area.locator('p', { hasText: /^x / })

    // Step 2: a run with the time paused.
    await control(page, 'Run').click()
    let play = await session.play()
    await pause(page)
    await expect(shown).toHaveText(line('0,0', false, 0, false, '0\\.0'))

    // Step 3: the wish writes the map, and the stage takes it with no reload.
    const marked = page.evaluate(() => {
      document.body.dataset.sameLoad = 'true'
    })
    await within('the mark of the page load', marked, WAIT_MS)
    await wishBox(page).fill(WISH)
    await wishBox(page).press('Enter')
    await expect(dock(page)).toContainText(REPLY)
    await expect(area).toHaveAttribute('tabindex', '0')
    await expect(page.locator('body')).toHaveAttribute('data-same-load', 'true')

    // Step 4: a connected gamepad shows `Controller ready`.
    await area.click()
    await expect(area).toBeFocused()
    await fake(page, 'connect')
    await expect(shown).toHaveText(line('0,0', false, 0, true, '0\\.0'))

    // Step 5: a stick under the dead zone gives 0, 0.6 gives 0.5, and 1 gives 1.
    await fake(page, 'set', { axes: [0.2, 0, 0, 0] })
    await frames(page, 3)
    await expect(shown).toHaveText(line('0,0', false, 0, true, '0\\.0'))
    await fake(page, 'set', { axes: [0.6, 0, 0, 0] })
    await expect(shown).toHaveText(line('0.5,0', false, 0, true, '0\\.0'))
    await advance(session, play, 18)
    await expect(shown).toHaveText(line('0.5,0', false, 0, true, '31\\.5'))
    await fake(page, 'set', { axes: [1, 0, 0, 0] })
    await expect(shown).toHaveText(line('1,0', false, 0, true, '31\\.5'))

    // Step 6: a button wins over the stick, and the stick comes back after the release.
    await fake(page, 'set', { pressed: ['DpadLeft'] })
    await expect(shown).toHaveText(line('-1,0', false, 0, true, '31\\.5'))
    await fake(page, 'set', { pressed: [] })
    await expect(shown).toHaveText(line('1,0', false, 0, true, '31\\.5'))

    // Step 7: two buttons of one action give one swing for the whole hold.
    for (const pressed of [['FaceDown'], ['FaceDown', 'FaceLeft'], ['FaceLeft']]) {
      await fake(page, 'set', { pressed })
      await expect(shown).toHaveText(line('1,0', true, 1, true, '31\\.5'))
    }
    await fake(page, 'set', { pressed: [] })
    await expect(shown).toHaveText(line('1,0', false, 1, true, '31\\.5'))

    // A slow move of 40 frames from 0 to 1 gives at most 8 sends.
    await fake(page, 'set', { axes: [0, 0, 0, 0] })
    await expect(shown).toHaveText(line('0,0', false, 1, true, '31\\.5'))
    await settled(play, 0, true)
    const slow = play.sends().length
    for (let step = 1; step <= 40; step += 1) {
      await fake(page, 'set', { axes: [step / 40, 0, 0, 0] })
      await frames(page, 2)
    }
    await expect(shown).toHaveText(line('1,0', false, 1, true, '31\\.5'))
    await settled(play, 1, true)
    const slowSends = play.sends().length - slow
    expect(slowSends).toBeGreaterThan(0)
    expect(slowSends).toBeLessThanOrEqual(8)

    // A stick that is held for 2 seconds of the game gives one send.
    await fake(page, 'set', { axes: [0, 0, 0, 0] })
    await expect(shown).toHaveText(line('0,0', false, 1, true, '31\\.5'))
    await settled(play, 0, true)
    const held = play.sends().length
    await fake(page, 'set', { axes: [0.6, 0, 0, 0] })
    await expect(shown).toHaveText(line('0.5,0', false, 1, true, '31\\.5'))
    await settled(play, 0.5, true)
    await advance(session, play, 40)
    await expect(shown).toHaveText(line('0.5,0', false, 1, true, '101\\.5'))
    expect(play.sends().slice(held)).toEqual([values(0.5, 0, false, true)])

    // Step 8: the gamepad goes away while the stick is at 1.
    await fake(page, 'set', { axes: [1, 0, 0, 0] })
    await expect(shown).toHaveText(line('1,0', false, 1, true, '101\\.5'))
    await fake(page, 'disconnect')
    await expect(shown).toHaveText(line('0,0', false, 1, false, '101\\.5'))
    await advance(session, play, 2)
    await expect(shown).toHaveText(line('0,0', false, 1, false, '101\\.5'))

    // Step 9: a gamepad that comes back is read only while the stage has the focus.
    await fake(page, 'connect')
    await fake(page, 'set', { axes: [0.6, 0, 0, 0] })
    await expect(shown).toHaveText(line('0.5,0', false, 1, true, '101\\.5'))
    await wishBox(page).click()
    await expect(shown).toHaveText(line('0,0', false, 1, false, '101\\.5'))
    await settled(play, 0, false)
    const outside = play.sends().length
    await fake(page, 'set', { axes: [1, 0, 0, 0] })
    await frames(page, 5)
    expect(play.sends()).toHaveLength(outside)
    await fake(page, 'set', { axes: [0.6, 0, 0, 0] })
    await area.click()
    await expect(shown).toHaveText(line('0.5,0', false, 1, true, '101\\.5'))

    // Step 10: a hand edit of the dead zone, with no reload.
    const written = JSON.parse(await readFile(file, 'utf8')) as { actions: { move: { gamepad: { deadZone: number } } } }
    expect(written.actions.move.gamepad.deadZone).toBe(0.25)
    const withZone = (deadZone: number) => {
      written.actions.move.gamepad.deadZone = deadZone
      return writeFile(file, `${JSON.stringify(written, null, 2)}\n`)
    }
    await withZone(0.7)
    await expect(shown).toHaveText(line('0,0', false, 1, true, '101\\.5'))
    await withZone(2)
    await expect(area).toContainText(NOTE)
    await withZone(0.25)
    await expect(area).not.toContainText('The input map')
    await area.click()
    await expect(shown).toHaveText(line('0.5,0', false, 1, true, '101\\.5'))
    await expect(page.locator('body')).toHaveAttribute('data-same-load', 'true')

    // The focus leaves the stage with the stick at 1: one send, and no send for a later move.
    await fake(page, 'set', { axes: [1, 0, 0, 0] })
    await expect(shown).toHaveText(line('1,0', false, 1, true, '101\\.5'))
    await settled(play, 1, true)
    const leaving = play.sends().length
    await wishBox(page).click()
    await expect(shown).toHaveText(line('0,0', false, 1, false, '101\\.5'))
    await until(play.port, 'the released values', () => play.sends().length === leaving + 1)
    expect(play.sends().at(-1)).toEqual(values(0, 0, false, false))
    await fake(page, 'set', { axes: [0.6, 0, 0, 0] })
    await frames(page, 5)
    expect(play.sends()).toHaveLength(leaving + 1)

    // Step 11: Stop, then Run, and the map works at once.
    await control(page, 'Stop').click()
    await expect(area).toContainText('Stopped.')
    await control(page, 'Run').click()
    play = await session.play()
    await pause(page)
    await area.click()
    await fake(page, 'set', { axes: [1, 0, 0, 0] })
    await expect(shown).toHaveText(line('1,0', false, 0, true, '0\\.0'))

    // The same gamepad steps, from a new gamepad.
    await fake(page, 'disconnect')
    await expect(shown).toHaveText(line('0,0', false, 0, false, '0\\.0'))
    await fake(page, 'connect')
    await expect(shown).toHaveText(line('0,0', false, 0, true, '0\\.0'))
    await fake(page, 'set', { axes: [0.6, 0, 0, 0] })
    await expect(shown).toHaveText(line('0.5,0', false, 0, true, '0\\.0'))
    await fake(page, 'set', { pressed: ['DpadLeft'] })
    await expect(shown).toHaveText(line('-1,0', false, 0, true, '0\\.0'))
    await fake(page, 'set', { pressed: [] })
    await expect(shown).toHaveText(line('0.5,0', false, 0, true, '0\\.0'))
    for (const [swings, button] of [
      [1, 'FaceDown'],
      [2, 'FaceLeft'],
    ] as const) {
      await fake(page, 'set', { pressed: [button] })
      await expect(shown).toHaveText(line('0.5,0', true, swings, true, '0\\.0'))
      await fake(page, 'set', { pressed: [] })
      await expect(shown).toHaveText(line('0.5,0', false, swings, true, '0\\.0'))
    }
    await fake(page, 'set', { axes: [0, 0, 0, 0] })
    await expect(shown).toHaveText(line('0,0', false, 2, true, '0\\.0'))
    const expected = JSON.parse(await readFile(EXPECTED, 'utf8')) as Record<string, unknown>
    const pick = () => Object.fromEntries(Object.keys(expected).map((name) => [name, fieldsOf(play.port)[name]]))
    await until(play.port, 'the expected fields', () => JSON.stringify(pick()) === JSON.stringify(expected))
    expect(pick()).toEqual(expected)

    // The gamepad goes away with the stick at 1.
    await fake(page, 'set', { axes: [1, 0, 0, 0] })
    await until(play.port, 'the stick at 1', () => fieldsOf(play.port).moveX === 1)
    await fake(page, 'disconnect')
    await until(play.port, 'no gamepad', () => fieldsOf(play.port).pad === false && fieldsOf(play.port).moveX === 0)
    expect(errors).toEqual([])
  } finally {
    await session.end()
    if (file !== '') {
      await rm(file, { force: true })
    }
  }
})
