// The keys of the input map on the page of the extracted build of the fixture `input-map`, in a browser.
import AxeBuilder from '@axe-core/playwright'
import { cpSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  MOVE_X_FIELD,
  MOVE_Y_FIELD,
  PAD_FIELD,
  RUNNER_COMPONENT,
  SWINGS_FIELD,
  SWORD_FIELD,
  X_FIELD,
} from '@thrashplay/wishem-sample-product'
import {
  addresses,
  cleanup,
  extract,
  openClient,
  SAMPLE,
  start,
  tempFolder,
  waitFor,
  WISHEM,
  within,
} from './support.ts'
import type { Applied, Client, Proc } from './support.ts'

/**
 * Expected times: a build about 2 s, a start of run.mjs about 1 s, a page picture about 1 s, a key under 100 ms.
 * Each wait has its own limit, and the sum of the limits of a test is less than its timeout.
 */
const WAIT_MS = 10_000
const KEY_MS = 5_000
const SHOW_MS = 30_000
const BUILD_MS = 90_000

const FIXTURE = join(SAMPLE, 'fixtures', 'input-map')
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
const EXPECTED = JSON.parse(readFileSync(join(FIXTURE, 'expected-fields.json'), 'utf8')) as Record<string, unknown>

let root = ''

test.beforeAll(async () => {
  test.setTimeout(150_000)
  const copy = join(await tempFolder(), 'input-map')
  cpSync(FIXTURE, copy, { recursive: true })
  const out = join(await tempFolder(), 'runner')
  const build = start(process.execPath, [
    WISHEM,
    'build',
    '--product',
    join(copy, 'model'),
    '--product-scripts',
    join(copy, 'scripts'),
    '--product-views',
    join(copy, 'views'),
    '--name',
    'runner',
    '--out',
    out,
  ])
  try {
    expect(await within('the build', build.exit, BUILD_MS), build.stderr.join('\n')).toBe(0)
  } finally {
    build.kill('SIGKILL')
  }
  // The bundle holds the map: the page takes the keys with no map file.
  rmSync(join(copy, 'views', 'Runner.input.json'))
  const run = await tempFolder()
  extract(`${out}.tar.gz`, run)
  root = join(run, 'runner')
})

test.afterAll(cleanup)

interface Session {
  proc: Proc
  client: Client
}

const keyDown = (page: Page, key: string) => within(`the key down of ${key}`, page.keyboard.down(key), KEY_MS)
const keyUp = (page: Page, key: string) => within(`the key up of ${key}`, page.keyboard.up(key), KEY_MS)
const keyPress = (page: Page, key: string) => within(`the key press of ${key}`, page.keyboard.press(key), KEY_MS)

/**
 * Starts run.mjs, opens the page, presses Enter on Start, and runs `steps`. Stops the process also when a step fails.
 */
const withStartedPage = async (page: Page, steps: (session: Session) => Promise<void>) => {
  const proc = start(process.execPath, ['run.mjs', '--port', '0'], root)
  let client: Client | undefined
  try {
    const found = await waitFor('the link line', () => addresses(proc.lines), WAIT_MS)
    client = await within('the link client', openClient(found.link), WAIT_MS)
    await page.goto(found.page, { timeout: WAIT_MS })
    const button = page.getByRole('button', { name: 'Start' })
    await expect(button).toBeFocused({ timeout: SHOW_MS })
    await keyPress(page, 'Enter')
    await expect(button).toBeHidden({ timeout: WAIT_MS })
    await expect(page.locator('#root-views')).toBeFocused({ timeout: WAIT_MS })
    await steps({ proc, client })
  } finally {
    client?.close()
    proc.kill('SIGINT')
    try {
      await within('the stop', proc.exit, WAIT_MS)
    } finally {
      proc.kill('SIGKILL')
    }
  }
}

const valuesOf = (event: Applied) => (event.payload as { values: unknown }).values

const sends = (client: Client) =>
  client
    .inputs()
    .filter(({ type }) => type === 'update/send')
    .map(valuesOf)

const values = (moveX: number, moveY: number, sword = false) => ({ moveX, moveY, sword, gamepad: false })

/**
 * Waits until the hub applied `count` events of the input map.
 */
const expectSends = (client: Client, count: number) =>
  expect.poll(() => sends(client).length, { timeout: KEY_MS }).toBe(count)

const fieldsOf = (client: Client) => {
  const fields = client.fields(RUNNER_COMPONENT)
  return {
    moveX: fields[MOVE_X_FIELD],
    moveY: fields[MOVE_Y_FIELD],
    sword: fields[SWORD_FIELD],
    swings: fields[SWINGS_FIELD],
    pad: fields[PAD_FIELD],
  }
}

test('the keys after Start give the same fields as the stage', async ({ page }) => {
  test.setTimeout(180_000)
  await withStartedPage(page, async ({ client }) => {
    await keyDown(page, 'Space')
    await keyUp(page, 'Space')
    await keyDown(page, 'Space')
    await keyUp(page, 'Space')
    await keyDown(page, 'ArrowUp')
    await keyDown(page, 'ArrowRight')
    await keyUp(page, 'ArrowUp')

    await expectSends(client, 7)
    expect(sends(client)).toEqual([
      values(0, 0, true),
      values(0, 0),
      values(0, 0, true),
      values(0, 0),
      values(0, -1),
      values(Math.SQRT1_2, -Math.SQRT1_2),
      values(1, 0),
    ])
    expect(fieldsOf(client)).toEqual(EXPECTED)
    const x = Number(client.fields(RUNNER_COMPONENT)[X_FIELD])
    await expect.poll(() => Number(client.fields(RUNNER_COMPONENT)[X_FIELD]), { timeout: KEY_MS }).toBeGreaterThan(x)
    await keyUp(page, 'ArrowRight')
    await expectSends(client, 8)
  })
})

test('a key of the map does not scroll, Tab leaves the element of the views, and axe passes', async ({ page }) => {
  test.setTimeout(180_000)
  await withStartedPage(page, async ({ client }) => {
    const results = await within('axe', new AxeBuilder({ page }).withTags(AXE_TAGS).analyze(), SHOW_MS)
    expect(results.violations).toEqual([])

    await within(
      'the tall page',
      page.evaluate(() => {
        document.body.style.minHeight = '3000px'
        const w = window as unknown as { prevented: Record<string, boolean> }
        w.prevented = {}
        window.addEventListener('keydown', (event) => {
          w.prevented[event.code] = event.defaultPrevented
        })
      }),
      KEY_MS,
    )
    const scrollTop = () =>
      within(
        'the scroll position',
        page.evaluate(
          () =>
            new Promise<number>((resolve) => {
              requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                  resolve(window.scrollY)
                }),
              )
            }),
        ),
        KEY_MS,
      )
    const prevented = () =>
      within(
        'the prevented keys',
        page.evaluate(() => (window as unknown as { prevented: Record<string, boolean> }).prevented),
        KEY_MS,
      )

    await keyPress(page, 'ArrowDown')
    await keyPress(page, 'Space')

    await expectSends(client, 4)
    expect(await prevented()).toEqual({ ArrowDown: true, Space: true })
    expect(await scrollTop()).toBe(0)

    // The control of the check: a key of no map scrolls this page.
    await keyPress(page, 'PageDown')
    await expect.poll(scrollTop, { timeout: KEY_MS }).toBeGreaterThan(0)

    await keyPress(page, 'Tab')

    expect((await prevented()).Tab).toBe(false)
    expect(
      await within(
        'the focus',
        page.evaluate(() => document.querySelector('#root-views')?.contains(document.activeElement)),
        KEY_MS,
      ),
    ).toBe(false)
  })
})

test('a pause releases the held key, and the page takes no key while the cover shows', async ({ page }) => {
  test.setTimeout(180_000)
  await withStartedPage(page, async ({ client }) => {
    await keyDown(page, 'ArrowRight')
    await expectSends(client, 1)

    expect(await client.setRunning(false)).toBe(true)

    const resume = page.getByRole('button', { name: /Start|Resume/ })
    await expect(resume).toBeFocused({ timeout: WAIT_MS })
    await expectSends(client, 2)
    expect(sends(client)).toEqual([values(1, 0), values(0, 0)])

    await keyUp(page, 'ArrowRight')
    await keyPress(page, 'ArrowDown')
    const mark = client.mark()
    await keyPress(page, 'Enter')
    // The page sends on one link, so each send of a key under the cover would come before this input.
    await client.applied(({ type }) => type === 'time/set-running', mark, WAIT_MS)
    expect(sends(client)).toEqual([values(1, 0), values(0, 0)])
  })
})
