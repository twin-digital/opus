import AxeBuilder from '@axe-core/playwright'
import { expect as baseExpect, test, type Locator, type Page } from '@playwright/test'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import type { Model } from '@thrashplay/wishem-core'
import { webSocketChannel, type Input, type Port, type RecordedInput } from '@thrashplay/wishem-hub'
import { MOVE_X_FIELD, RUNNER_COMPONENT, X_FIELD } from '@thrashplay/wishem-sample-product'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { within } from './bytes-support.js'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

/**
 * Steps 2 to 11 of "The test guide", and the cases of the overflow and of a product with no input map. The server
 * `--input-map` runs a scripted adapter. Each wait is expected under 2 seconds and has its own limit of 10 seconds.
 * The guide test has about 55 waits, so the timeout is 600 seconds.
 */
test.describe.configure({ mode: 'serial' })
const WAIT_MS = 10_000
test.setTimeout(600_000)
test.use({ actionTimeout: WAIT_MS, navigationTimeout: WAIT_MS })
const expect = baseExpect.configure({ timeout: WAIT_MS })

const BASE = e2eUrl('input-map')
const STEP_MS = 50
const TAB_LIMIT = 8
const WISH = 'add the keys of the runner'
const REPLY = 'The runner takes the arrow keys and Space.'
const NOTE = 'The input map Runner is not correct: The key "Tab" is not a valid key name.'

const run = (page: Page) => page.getByRole('complementary', { name: 'Run' })
const stage = (page: Page) => run(page).getByRole('region', { name: 'Stage' })
const status = (page: Page) => run(page).getByRole('status', { name: 'Run state' })
const control = (page: Page, name: string) =>
  run(page).getByRole('toolbar', { name: 'Product controls' }).getByRole('button', { name, exact: true })
const dock = (page: Page) => page.getByRole('complementary', { name: 'Wishes' })
const wishBox = (page: Page) => dock(page).getByRole('textbox', { name: 'Wish' })

const line = (x: string, move: string, sword: boolean, swings: number) =>
  `x ${x} · move ${move} · sword ${String(sword)} · swings ${String(swings)}`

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

const fieldsOf = (port: Port): Record<string, unknown> =>
  (port.read().store as Model | undefined)?.entities
    .flatMap((entity) => entity.components)
    .find((component) => component.id === RUNNER_COMPONENT)?.fields ?? {}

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
  const id = 'input-map-guide'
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

const keyDown = (page: Page, key: string) => within(`the key down of ${key}`, page.keyboard.down(key), WAIT_MS)
const keyUp = (page: Page, key: string) => within(`the key up of ${key}`, page.keyboard.up(key), WAIT_MS)
const keyPress = (page: Page, key: string) => within(`the key press of ${key}`, page.keyboard.press(key), WAIT_MS)

const scrollTopOf = (area: Locator) =>
  within(
    'the scroll position of the stage',
    area.evaluate((node) => node.scrollTop),
    WAIT_MS,
  )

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

const values = (moveX: number, moveY: number, sword = false) => ({ moveX, moveY, sword })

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

/**
 * Presses and releases a key, and waits for its two sends.
 */
const tap = async (page: Page, play: Play, key: string) => {
  const count = play.sends().length
  await keyDown(page, key)
  await until(play.port, `the press of ${key}`, () => play.sends().length === count + 1)
  await keyUp(page, key)
  await until(play.port, `the release of ${key}`, () => play.sends().length === count + 2)
}

const withRunnerView = async (change: (view: string) => string, body: () => Promise<void>) => {
  const path = join(await viewsFolder(), 'Runner.tsx')
  const original = await readFile(path, 'utf8')
  const changed = change(original)
  expect(changed).not.toBe(original)
  await writeFile(path, changed)
  try {
    await body()
  } finally {
    await writeFile(path, original)
  }
}

const KEY_VIEW =
  '<p tabIndex={0} onKeyDown={(event) => { event.currentTarget.dataset.keys = `${event.currentTarget.dataset.keys ?? ""}${event.code};` }}>'

test('a product with no input map works as before, and a view that reads the keys gets them', async ({ page }) => {
  await withRunnerView(
    (view) => view.replace('<p>', () => KEY_VIEW),
    async () => {
      const session = await openSession()
      try {
        await page.goto('/')
        await control(page, 'Run').click()
        const play = await session.play()
        await pause(page)
        const picture = stage(page).locator('p[tabindex]')
        await expect(picture).toHaveText(line('0.0', '0,0', false, 0))
        await expect(stage(page)).not.toHaveAttribute('tabindex')

        await picture.click()
        await keyPress(page, 'Space')
        await keyPress(page, 'ArrowRight')
        await expect(picture).toHaveAttribute('data-keys', 'Space;ArrowRight;')

        // The tick comes after each send that a key made.
        const ticks = (play.port.read().time as { ticks: number }).ticks
        await control(page, 'Step').click()
        await until(play.port, 'one tick', () => (play.port.read().time as { ticks: number }).ticks === ticks + 1)
        expect(play.sends()).toEqual([])
      } finally {
        await session.end()
      }
    },
  )
})

test('steps 2 to 11: the stage takes the keys of the input map', async ({ page }) => {
  const errors = errorsOf(page)
  const session = await openSession()
  try {
    await page.goto('/')
    const area = stage(page)
    const shown = area.locator('p', { hasText: /^x / })

    // Step 2: no input map and no control in the picture, so a click focuses the frame and shows the note.
    await control(page, 'Run').click()
    let play = await session.play()
    await pause(page)
    await expect(shown).toHaveText(line('0.0', '0,0', false, 0))
    await area.click()
    await expect(area).toHaveAttribute('tabindex', '-1')
    await expect(area).toBeFocused()
    await expect(area).toContainText('No part of the game takes the keys.')

    // Step 3: the wish writes the map, and the stage takes the keys with no reload.
    const marked = page.evaluate(() => {
      document.body.dataset.sameLoad = 'true'
    })
    await within('the mark of the page load', marked, WAIT_MS)
    await wishBox(page).fill(WISH)
    await wishBox(page).press('Enter')
    await expect(dock(page)).toContainText(REPLY)
    await expect(area).toHaveAttribute('tabindex', '0')
    await expect(area).not.toContainText('No part of the game takes the keys.')
    await expect(page.locator('body')).toHaveAttribute('data-same-load', 'true')

    // Step 4: the focus look, with the same size.
    // The Run area can scroll at 720 px; the step checks the focus look, not the scroll.
    await area.scrollIntoViewIfNeeded()
    const before = await area.boundingBox()
    await area.click()
    await expect(area).toBeFocused()
    expect(await area.boundingBox()).toEqual(before)
    const looked = area.evaluate((node) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--maker-text)'
      node.parentElement?.append(probe)
      const maker = getComputedStyle(probe).color
      probe.remove()
      const { borderTopColor, boxShadow } = getComputedStyle(node)
      return { maker, borderTopColor, boxShadow }
    })
    const look = await within('the look of the stage', looked, WAIT_MS)
    expect(look.borderTopColor).toBe(look.maker)
    expect(look.boxShadow).toContain(`${look.maker} 0px 0px 0px 1px inset`)
    const builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    const axe = await within('the axe scan', builder.analyze(), WAIT_MS)
    expect(axe.violations).toEqual([])

    // Step 5: 18 ticks of 50 ms with the right key held give x 63.
    const first = play.applied.length
    const { ticks } = play.port.read().time as { ticks: number }
    await keyDown(page, 'ArrowRight')
    await until(play.port, 'the right key in the fields', () => fieldsOf(play.port)[MOVE_X_FIELD] === 1)
    for (let tick = 0; tick < 18; tick += 1) {
      await session.send({ type: 'time/advance', payload: { ms: STEP_MS } })
    }
    await until(play.port, '18 ticks', () => (play.port.read().time as { ticks: number }).ticks === ticks + 18)
    await expect(shown).toHaveText(line('63.0', '1,0', false, 0))
    await keyUp(page, 'ArrowRight')
    await expect(shown).toHaveText(line('63.0', '0,0', false, 0))
    await until(play.port, 'the release', () => play.sends().length === 2)
    expect(play.applied.slice(first).map(({ type, payload }) => [type, payload])).toEqual([
      ['update/send', { component: RUNNER_COMPONENT, name: 'player-input', values: values(1, 0) }],
      ...Array.from({ length: 18 }, () => ['time/advance', { ms: STEP_MS }]),
      ['update/send', { component: RUNNER_COMPONENT, name: 'player-input', values: values(0, 0) }],
    ])
    const scrollY = page.evaluate(() => window.scrollY)
    expect(await within('the scroll position of the page', scrollY, WAIT_MS)).toBe(0)

    // Step 6: a diagonal has the length 1, and two opposite keys give 0.
    await keyDown(page, 'ArrowUp')
    await keyDown(page, 'ArrowRight')
    await expect(shown).toHaveText(line('63.0', '0.71,-0.71', false, 0))
    await keyUp(page, 'ArrowUp')
    await expect(shown).toHaveText(line('63.0', '1,0', false, 0))
    await keyDown(page, 'ArrowLeft')
    await expect(shown).toHaveText(line('63.0', '0,0', false, 0))
    await keyUp(page, 'ArrowRight')
    await expect(shown).toHaveText(line('63.0', '-1,0', false, 0))
    await keyUp(page, 'ArrowLeft')
    await expect(shown).toHaveText(line('63.0', '0,0', false, 0))

    // Step 7: two presses of Space give two swings.
    await tap(page, play, 'Space')
    await expect(shown).toHaveText(line('63.0', '0,0', false, 1))
    await tap(page, play, 'Space')
    await expect(shown).toHaveText(line('63.0', '0,0', false, 2))

    // A key that is held for 2 seconds of the game, with repeats, gives one send.
    const held = play.sends().length
    await keyDown(page, 'ArrowRight')
    await until(play.port, 'the held key', () => play.sends().length === held + 1)
    const start = (play.port.read().time as { ticks: number }).ticks
    for (let tick = 0; tick < 40; tick += 1) {
      await keyDown(page, 'ArrowRight')
      await session.send({ type: 'time/advance', payload: { ms: STEP_MS } })
    }
    await until(play.port, '40 ticks', () => (play.port.read().time as { ticks: number }).ticks === start + 40)
    await expect(shown).toHaveText(line('203.0', '1,0', false, 2))
    expect(play.sends().slice(held)).toEqual([values(1, 0)])

    // Step 8: the focus leaves a held key, and the wish box sends nothing.
    await wishBox(page).click()
    await expect(shown).toHaveText(line('203.0', '0,0', false, 2))
    await until(play.port, 'the released values', () => play.sends().length === held + 2)
    await keyUp(page, 'ArrowRight')
    await wishBox(page).press('ArrowRight')
    await wishBox(page).press('Space')
    await wishBox(page).pressSequentially('Space and arrows')
    await expect(wishBox(page)).toHaveValue(' Space and arrows')
    await wishBox(page).fill('')
    // The sends of the page keep their order, so a send of the wish box comes before the sends of this tap.
    await area.click()
    await tap(page, play, 'ArrowDown')
    expect(play.sends().slice(held)).toEqual([values(1, 0), values(0, 0), values(0, 1), values(0, 0)])
    await expect(shown).toHaveText(line('203.0', '0,0', false, 2))

    // Step 9: Tab reaches the stage and leaves it, and a held key is released.
    await control(page, 'Stop').focus()
    const focused = () =>
      within(
        'the focus of the stage',
        area.evaluate((node) => node === document.activeElement),
        WAIT_MS,
      )
    for (let press = 0; press < TAB_LIMIT && !(await focused()); press += 1) {
      await keyPress(page, 'Tab')
    }
    await expect(area).toBeFocused()
    await keyDown(page, 'ArrowRight')
    await expect(shown).toHaveText(line('203.0', '1,0', false, 2))
    await keyPress(page, 'Tab')
    await expect(area).not.toBeFocused()
    await expect(shown).toHaveText(line('203.0', '0,0', false, 2))
    await keyUp(page, 'ArrowRight')

    // Step 10: a hand edit of the file that the wish wrote.
    const file = join(await viewsFolder(), 'Runner.input.json')
    const written = await readFile(file, 'utf8')
    expect(written).toContain('"Space"')
    await writeFile(file, written.replace('"Space"', '"Tab"'))
    await expect(area).toContainText(NOTE)
    await expect(area).toHaveAttribute('tabindex', '-1')
    const unused = play.sends().length
    await area.click()
    await expect(area).toBeFocused()
    await expect(area).toContainText('No part of the game takes the keys.')
    await keyPress(page, 'Space')
    await writeFile(file, written.replace('"Space"', '"KeyJ"'))
    await expect(area).not.toContainText('The input map')
    await expect(area).toHaveAttribute('tabindex', '0')
    await expect(area).not.toContainText('No part of the game takes the keys.')
    await area.click()
    await tap(page, play, 'KeyJ')
    expect(play.sends().slice(unused)).toEqual([values(0, 0, true), values(0, 0)])
    await expect(shown).toHaveText(line('203.0', '0,0', false, 3))
    await expect(page.locator('body')).toHaveAttribute('data-same-load', 'true')

    // Step 11: Stop, then Run, and the edited map works.
    await control(page, 'Stop').click()
    await expect(area).toContainText('Stopped.')
    await control(page, 'Run').click()
    play = await session.play()
    await pause(page)
    await expect(shown).toHaveText(line('0.0', '0,0', false, 0))
    await area.click()
    await tap(page, play, 'KeyJ')
    await expect(shown).toHaveText(line('0.0', '0,0', false, 1))
    expect(errors).toEqual([])
  } finally {
    await session.end()
  }
})

test('a key of the input map does not scroll a stage that overflows, and PageDown scrolls it', async ({ page }) => {
  await withRunnerView(
    (view) => view.replace('<p>', '<p style={{ height: 1200 }}>'),
    async () => {
      const session = await openSession()
      try {
        await page.goto('/')
        await control(page, 'Run').click()
        const play = await session.play()
        await pause(page)
        const area = stage(page)
        await expect(area).toHaveAttribute('tabindex', '0')
        await expect.poll(() => area.evaluate((node) => node.scrollHeight - node.clientHeight)).toBeGreaterThan(0)
        await area.click()
        await expect(area).toBeFocused()
        expect(await scrollTopOf(area)).toBe(0)

        await keyDown(page, 'ArrowDown')
        await until(play.port, 'the down key', () => play.sends().length === 1)
        await keyUp(page, 'ArrowDown')
        await until(play.port, 'the release of the down key', () => play.sends().length === 2)
        expect(play.sends()).toEqual([values(0, 1), values(0, 0)])
        expect(await scrollTopOf(area)).toBe(0)

        await keyPress(page, 'PageDown')
        await expect.poll(() => area.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
        expect(play.sends()).toHaveLength(2)
      } finally {
        await session.end()
      }
    },
  )
})
